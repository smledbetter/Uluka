/**
 * Taint Analyzer — edge case tests (v2.1 hardening)
 *
 * Covers scenarios not exercised by the primary taint-analyzer.test.ts suite.
 */

import { describe, it, expect } from "vitest";
import { analyzeTaint, TaintFlow } from "../taint-analyzer.js";

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function hasFlow(
  flows: TaintFlow[],
  srcSubstr: string,
  sinkSubstr: string,
): boolean {
  return flows.some(
    (f) =>
      f.source.expression.includes(srcSubstr) &&
      f.sink.expression.includes(sinkSubstr),
  );
}

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------

describe("analyzeTaint – edge cases", () => {
  // 1. Template literal sink (known limitation: intra-procedural analyzer does not descend into
  //    template literal spans; the direct-injection variant returns 0 flows, while the
  //    intermediate-variable variant also returns 0 because the TemplateExpression arg is not
  //    matched by findTaintedRoot). The test documents this gap so future work can close it.
  it("template literal sink with intermediate tainted variable – current behavior: 0 flows (known gap)", () => {
    const source = `
      function handler(req, res) {
        const id = req.body.id;
        db.query(\`SELECT * FROM users WHERE id = \${id}\`);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    // NOTE: The analyzer does not traverse TemplateExpression arguments, so no flows are found.
    // This assertion documents the current (limited) behavior; it should be updated once
    // template-literal taint propagation is implemented.
    expect(flows.length).toBe(0);
  });

  // 2. Chained property access
  it("detects taint through deeply-chained property access: req.body.user.profile.id → db.query", () => {
    const source = `
      function handler(req, res) {
        const id = req.body.user.profile.id;
        db.query(id);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, "req.body", "db.query")).toBe(true);
  });

  // 3. Multiple sinks from same source
  it("detects 2 separate flows when the same tainted variable reaches both db.query and eval", () => {
    const source = `
      function handler(req, res) {
        const x = req.body.data;
        db.query(x);
        eval(x);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBeGreaterThanOrEqual(2);
    expect(hasFlow(flows, "req.body", "db.query")).toBe(true);
    expect(hasFlow(flows, "req.body", "eval")).toBe(true);
  });

  // 4. No false positive on non-tainted literal
  it("produces 0 flows when a hardcoded string literal is passed to db.query", () => {
    const source = `
      function handler(req, res) {
        const x = "safe";
        db.query(x);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBe(0);
  });

  // 5. Destructured taint
  it("detects taint on a destructured property: const { id } = req.body; db.query(id)", () => {
    const source = `
      function handler(req, res) {
        const { id, name } = req.body;
        db.query(id);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, "req.body", "db.query")).toBe(true);
  });

  // 6. Arrow function handler
  it("detects taint inside an arrow function route handler: (req, res) => { db.query(req.body.id) }", () => {
    const source = `
      const handler = (req, res) => {
        db.query(req.body.id);
      };
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, "req.body", "db.query")).toBe(true);
  });

  // 7. Reassignment propagation
  it("tracks taint through reassignment: let x = req.body.id; let y = x; db.query(y)", () => {
    const source = `
      function handler(req, res) {
        let x = req.body.id;
        let y = x;
        db.query(y);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, "req.body", "db.query")).toBe(true);
  });
});
