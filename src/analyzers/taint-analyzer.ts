/**
 * Taint Analyzer (T2)
 *
 * Tracks tainted data sources through assignments and function call arguments
 * within a single function body (intra-procedural only).
 *
 * Does NOT check sanitization — that is T3's job, composed in T4.
 * Does NOT follow function calls to their definitions — intra-procedural only.
 */

import {
  Project,
  Node,
  SyntaxKind,
  FunctionDeclaration,
  MethodDeclaration,
  ArrowFunction,
  FunctionExpression,
  VariableDeclaration,
  CallExpression,
  TemplateExpression,
  SourceFile,
} from "ts-morph";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface TaintPoint {
  file: string;
  line: number;
  column: number;
  expression: string;
}

export interface TaintFlow {
  source: TaintPoint;
  sink: TaintPoint;
  path: TaintPoint[];
}

// ---------------------------------------------------------------------------
// Taint source patterns
// ---------------------------------------------------------------------------

/** Prefixes that mark an expression as a taint source */
const TAINT_SOURCE_PREFIXES: string[] = [
  "req.body",
  "req.params",
  "req.query",
  "req.headers",
  "request.body",
  "request.params",
  "request.query",
  "request.headers",
];

/** Names of parameters that are tainted when the function is a route handler */
const TAINTED_PARAM_NAMES: string[] = ["input", "data", "payload"];

/** First-parameter names that identify a function as a route handler */
const ROUTE_HANDLER_PARAM_NAMES: Set<string> = new Set(["req", "request"]);

// ---------------------------------------------------------------------------
// Taint sink patterns
// ---------------------------------------------------------------------------

/**
 * Each entry is a prefix of the callee text that identifies a sink.
 * We match `calleeText.startsWith(prefix)` for member-expression sinks
 * and exact-name matches for identifier sinks.
 */
const TAINT_SINK_PREFIXES: string[] = [
  "db.query",
  "db.raw",
  "pool.query",
  "eval",
  "Function(",
  "exec",
  "execSync",
  "child_process.exec",
  "child_process.execSync",
  "fs.readFile",
  "fs.writeFile",
  "fs.readFileSync",
  "fs.writeFileSync",
  "res.send",
  "res.write",
  "innerHTML",
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makePoint(file: string, node: Node, expression: string): TaintPoint {
  const start = node.getStart();
  const sf = node.getSourceFile();
  const { line, column } = sf.getLineAndColumnAtPos(start);
  return { file, line, column, expression };
}

/**
 * Returns true if `text` starts with any known taint source prefix.
 * E.g. "req.body.name" starts with "req.body".
 */
function isTaintSourceExpression(text: string): boolean {
  return TAINT_SOURCE_PREFIXES.some(
    (prefix) =>
      text === prefix ||
      text.startsWith(prefix + ".") ||
      text.startsWith(prefix + "["),
  );
}

/**
 * Returns true if the callee expression matches a known taint sink.
 */
function isSinkCallee(calleeText: string): boolean {
  return TAINT_SINK_PREFIXES.some((prefix) => {
    if (calleeText === prefix) return true;
    if (calleeText.startsWith(prefix + ".")) return true;
    if (calleeText.startsWith(prefix + "(")) return true;
    // For bare identifiers like eval, exec, execSync
    if (["eval", "exec", "execSync"].includes(prefix) && calleeText === prefix)
      return true;
    return false;
  });
}

/**
 * Returns true if `text` matches any sink prefix (as a property assignment target, e.g., innerHTML).
 */
function isSinkAssignment(text: string): boolean {
  return text === "innerHTML" || text.endsWith(".innerHTML");
}

// ---------------------------------------------------------------------------
// Intra-procedural taint analysis
// ---------------------------------------------------------------------------

type FunctionLike =
  | FunctionDeclaration
  | MethodDeclaration
  | ArrowFunction
  | FunctionExpression;

/**
 * Determines whether the function is a route handler by checking if its
 * first parameter is named 'req' or 'request'.
 */
function isRouteHandler(fn: FunctionLike): boolean {
  const params = fn.getParameters();
  if (params.length === 0) return false;
  const firstName = params[0].getName();
  return ROUTE_HANDLER_PARAM_NAMES.has(firstName);
}

/**
 * Collects initial tainted variable names from function parameters
 * (only for route handlers).
 */
function getTaintedParams(fn: FunctionLike): Set<string> {
  const tainted = new Set<string>();
  if (!isRouteHandler(fn)) return tainted;
  for (const param of fn.getParameters()) {
    const name = param.getName();
    if (TAINTED_PARAM_NAMES.includes(name)) {
      tainted.add(name);
    }
  }
  return tainted;
}

/**
 * Analyse one function body for taint flows.
 */
function analyseFunctionBody(
  fn: FunctionLike,
  file: string,
  existingTainted: Set<string>,
): TaintFlow[] {
  const flows: TaintFlow[] = [];

  // taintedVars maps variable name → TaintPoint where it was first tainted
  const taintedVars = new Map<string, TaintPoint>(
    [...existingTainted].map((name) => [
      name,
      { file, line: 0, column: 0, expression: name },
    ]),
  );

  // Seed tainted params
  const paramTaint = getTaintedParams(fn);
  for (const name of paramTaint) {
    // Find the actual param node for a proper TaintPoint
    for (const param of fn.getParameters()) {
      if (param.getName() === name) {
        taintedVars.set(name, makePoint(file, param, name));
      }
    }
  }

  // We need to walk statements in order to handle sequential assignments.
  // ts-morph doesn't guarantee ordering via forEachDescendant, so we use
  // getBody() and walk descendants in document order (which forEachDescendant does).

  const body = (fn as any).getBody?.();
  if (!body) return flows;

  // Pass 1: collect variable declarations that assign from tainted sources,
  // and destructuring bindings.
  // Pass 2: detect sink calls with tainted arguments.
  // We do a single ordered walk and maintain the taintedVars map.

  // Collect all variable declarations in order
  body.forEachDescendant((node: Node) => {
    // -----------------------------------------------------------------------
    // Variable declarations: const x = req.body.name
    // -----------------------------------------------------------------------
    if (node.getKind() === SyntaxKind.VariableDeclaration) {
      const varDecl = node as VariableDeclaration;
      const nameNode = varDecl.getNameNode();
      const initializer = varDecl.getInitializer();

      if (!initializer) return;

      const initText = initializer.getText().trim();

      // Direct assignment: const x = req.body.name
      if (isTaintSourceExpression(initText)) {
        const sourcePoint = makePoint(file, initializer, initText);
        // The variable itself becomes tainted
        if (nameNode.getKind() === SyntaxKind.Identifier) {
          const varName = nameNode.getText().trim();
          if (!taintedVars.has(varName)) {
            taintedVars.set(varName, sourcePoint);
          }
        }
        // Destructuring: const { name } = req.body
        if (nameNode.getKind() === SyntaxKind.ObjectBindingPattern) {
          for (const element of (nameNode as any).getElements()) {
            const boundName = element.getName
              ? element.getName()
              : element.getText();
            if (boundName && !taintedVars.has(boundName)) {
              taintedVars.set(boundName, sourcePoint);
            }
          }
        }
        if (nameNode.getKind() === SyntaxKind.ArrayBindingPattern) {
          for (const element of (nameNode as any).getElements()) {
            if (element.getKind() === SyntaxKind.BindingElement) {
              const boundName = (element as any).getName?.();
              if (boundName && !taintedVars.has(boundName)) {
                taintedVars.set(boundName, sourcePoint);
              }
            }
          }
        }
        return;
      }

      // Propagation: const y = x where x is tainted
      // Simple identifier reference
      if (nameNode.getKind() === SyntaxKind.Identifier) {
        const varName = nameNode.getText().trim();
        const initIdent = initText;
        // Check if initText is a tainted variable (possibly with property access)
        const taintSource = findTaintedRoot(initIdent, taintedVars);
        if (taintSource) {
          if (!taintedVars.has(varName)) {
            taintedVars.set(varName, taintSource);
          }
        }
      }

      // Destructuring from a tainted variable: const { name } = taintedVar
      if (nameNode.getKind() === SyntaxKind.ObjectBindingPattern) {
        const rootIdent = initText.split(".")[0].trim();
        if (taintedVars.has(rootIdent)) {
          const sourcePoint = taintedVars.get(rootIdent)!;
          for (const element of (nameNode as any).getElements()) {
            const boundName = element.getName
              ? element.getName()
              : element.getText();
            if (boundName && !taintedVars.has(boundName)) {
              taintedVars.set(boundName, sourcePoint);
            }
          }
        }
      }

      return;
    }

    // -----------------------------------------------------------------------
    // Call expressions: db.query(x), eval(x), etc.
    // -----------------------------------------------------------------------
    if (node.getKind() === SyntaxKind.CallExpression) {
      const call = node as CallExpression;
      const calleeText = call.getExpression().getText().trim();

      if (isSinkCallee(calleeText)) {
        // Check if any argument is tainted
        for (const arg of call.getArguments()) {
          const argText = arg.getText().trim();
          const taintSource = findTaintedRoot(argText, taintedVars);

          if (taintSource) {
            const sinkPoint = makePoint(file, call, calleeText);
            const argPoint = makePoint(file, arg, argText);
            flows.push({
              source: taintSource,
              sink: sinkPoint,
              path:
                taintSource.line !== argPoint.line ||
                taintSource.expression !== argPoint.expression
                  ? [taintSource, argPoint]
                  : [taintSource],
            });
          }

          // Handle template literal arguments: `SELECT ... ${taintedExpr} ...`
          if (arg.getKind() === SyntaxKind.TemplateExpression) {
            const tmpl = arg as TemplateExpression;
            for (const span of tmpl.getTemplateSpans()) {
              const spanExpr = span.getExpression();
              const spanText = spanExpr.getText().trim();
              // Check direct taint source in span (e.g. req.body.id inline in template)
              if (isTaintSourceExpression(spanText)) {
                const sourcePoint = makePoint(file, spanExpr, spanText);
                const sinkPoint = makePoint(file, call, calleeText);
                const alreadyAdded = flows.some(
                  (f) =>
                    f.source.expression === spanText &&
                    f.sink.line === sinkPoint.line,
                );
                if (!alreadyAdded) {
                  flows.push({
                    source: sourcePoint,
                    sink: sinkPoint,
                    path: [sourcePoint],
                  });
                }
              }
              // Check tainted variable reference in span (e.g. id where id = req.body.id)
              const spanTaintSource = findTaintedRoot(spanText, taintedVars);
              if (spanTaintSource) {
                const sinkPoint = makePoint(file, call, calleeText);
                const spanPoint = makePoint(file, spanExpr, spanText);
                const alreadyAdded = flows.some(
                  (f) =>
                    f.source.expression === spanTaintSource.expression &&
                    f.sink.line === sinkPoint.line,
                );
                if (!alreadyAdded) {
                  flows.push({
                    source: spanTaintSource,
                    sink: sinkPoint,
                    path:
                      spanTaintSource.line !== spanPoint.line ||
                      spanTaintSource.expression !== spanPoint.expression
                        ? [spanTaintSource, spanPoint]
                        : [spanTaintSource],
                  });
                }
              }
            }
          }
        }
      }

      // Check if callee itself contains tainted expression (e.g., res.send(req.body))
      // Also handle direct tainted source in args
      for (const arg of call.getArguments()) {
        const argText = arg.getText().trim();
        if (isTaintSourceExpression(argText) && isSinkCallee(calleeText)) {
          // already handled above if in taintedVars, but direct source might not be in map yet
          const sourcePoint = makePoint(file, arg, argText);
          const sinkPoint = makePoint(file, call, calleeText);
          // Avoid duplicate if already added
          const alreadyAdded = flows.some(
            (f) =>
              f.source.expression === argText && f.sink.line === sinkPoint.line,
          );
          if (!alreadyAdded) {
            flows.push({
              source: sourcePoint,
              sink: sinkPoint,
              path: [sourcePoint],
            });
          }
        }
      }

      return;
    }

    // -----------------------------------------------------------------------
    // Assignment expressions: innerHTML = taintedVar
    // -----------------------------------------------------------------------
    if (node.getKind() === SyntaxKind.BinaryExpression) {
      const bin = node as any;
      const left = bin.getLeft?.()?.getText?.()?.trim() ?? "";
      const right = bin.getRight?.()?.getText?.()?.trim() ?? "";
      const op = bin.getOperatorToken?.()?.getText?.()?.trim() ?? "";

      if (op === "=" && isSinkAssignment(left)) {
        const taintSource = findTaintedRoot(right, taintedVars);
        if (taintSource) {
          const sinkPoint = makePoint(file, node, left);
          flows.push({
            source: taintSource,
            sink: sinkPoint,
            path: [taintSource],
          });
        }
        if (isTaintSourceExpression(right)) {
          const sourcePoint = makePoint(file, (node as any).getRight(), right);
          const sinkPoint = makePoint(file, node, left);
          const alreadyAdded = flows.some(
            (f) =>
              f.source.expression === right && f.sink.line === sinkPoint.line,
          );
          if (!alreadyAdded) {
            flows.push({
              source: sourcePoint,
              sink: sinkPoint,
              path: [sourcePoint],
            });
          }
        }
      }

      // Also track: const x = req.body via assignment (let x; x = req.body)
      if (op === "=" && !isSinkAssignment(left)) {
        const taintSource = isTaintSourceExpression(right)
          ? ({ file, line: 0, column: 0, expression: right } as TaintPoint)
          : null;
        const varName = left.split(".")[0].trim();
        if (taintSource && varName && !taintedVars.has(varName)) {
          // Use the actual node for position
          const rightNode = (node as any).getRight?.();
          if (rightNode) {
            taintedVars.set(varName, makePoint(file, rightNode, right));
          }
        }
        // Propagation
        if (!taintSource) {
          const sourceTaint = findTaintedRoot(right, taintedVars);
          if (sourceTaint && varName && !taintedVars.has(varName)) {
            taintedVars.set(varName, sourceTaint);
          }
        }
      }

      return;
    }
  });

  return flows;
}

/**
 * Given an expression text like "x.foo.bar" or "x", checks if the root
 * identifier is in the taintedVars map. Returns the TaintPoint or null.
 */
function findTaintedRoot(
  expressionText: string,
  taintedVars: Map<string, TaintPoint>,
): TaintPoint | null {
  // Direct match
  if (taintedVars.has(expressionText)) {
    return taintedVars.get(expressionText)!;
  }
  // Member access: x.foo → root is x
  const root = expressionText.split(/[.[]/)[0].trim();
  if (root && taintedVars.has(root)) {
    return taintedVars.get(root)!;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Analyses `source` for taint flows (intra-procedural).
 *
 * @param source   TypeScript/JavaScript source code as a string
 * @param filePath Logical file path used in TaintPoint records
 * @returns        All taint flows detected within individual function bodies
 */
export function analyzeTaint(source: string, filePath: string): TaintFlow[] {
  const project = new Project({
    compilerOptions: { allowJs: true, strict: false },
    useInMemoryFileSystem: true,
  });

  const sf: SourceFile = project.createSourceFile(filePath, source);

  const flows: TaintFlow[] = [];

  // Collect all function-like nodes
  const functionLikes: FunctionLike[] = [
    ...sf.getFunctions(),
    ...sf.getClasses().flatMap((cls) => cls.getMethods()),
    ...(sf.getDescendantsOfKind(SyntaxKind.ArrowFunction) as ArrowFunction[]),
    ...(sf.getDescendantsOfKind(
      SyntaxKind.FunctionExpression,
    ) as FunctionExpression[]),
  ];

  for (const fn of functionLikes) {
    const fnFlows = analyseFunctionBody(fn, filePath, new Set());
    flows.push(...fnFlows);
  }

  return flows;
}
