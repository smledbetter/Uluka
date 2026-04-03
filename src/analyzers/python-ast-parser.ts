import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const Parser = require('tree-sitter');
const Python = require('tree-sitter-python');

export interface PythonImport {
  module: string;
  names: string[];
  line: number;
}

export interface PythonDecorator {
  name: string;
  line: number;
}

export interface PythonCall {
  name: string;
  line: number;
}

export interface PythonClass {
  name: string;
  bases: string[];
  line: number;
}

type TreeSitterNode = {
  type: string;
  text: string;
  childCount: number;
  namedChildCount: number;
  startPosition: { row: number; column: number };
  child(index: number): TreeSitterNode;
  namedChild(index: number): TreeSitterNode;
  namedChildren: TreeSitterNode[];
};

type PythonAST = TreeSitterNode;

/**
 * Wraps tree-sitter for Python AST parsing.
 * Extracts imports, decorators, calls, and classes with position info.
 */
export class PythonASTParser {
  private parser: any;

  constructor() {
    this.parser = new Parser();
    this.parser.setLanguage(Python);
  }

  parse(source: string): PythonAST | null {
    try {
      const tree = this.parser.parse(source);
      return tree.rootNode as PythonAST;
    } catch {
      return null;
    }
  }

  findImports(ast: PythonAST): PythonImport[] {
    const imports: PythonImport[] = [];

    this.walk(ast, (node) => {
      if (node.type === 'import_from_statement') {
        const names = node.namedChildren.filter(c => c.type === 'dotted_name');
        if (names.length >= 1) {
          const module = names[0].text;
          const importedNames = names.slice(1).map(n => n.text);
          // Handle wildcard imports
          const hasWildcard = node.text.includes('import *');
          imports.push({
            module,
            names: hasWildcard ? ['*'] : importedNames,
            line: node.startPosition.row + 1,
          });
        }
      } else if (node.type === 'import_statement') {
        const names = node.namedChildren.filter(c => c.type === 'dotted_name');
        for (const name of names) {
          imports.push({
            module: name.text,
            names: [],
            line: node.startPosition.row + 1,
          });
        }
      }
    });

    return imports;
  }

  findDecorators(ast: PythonAST): PythonDecorator[] {
    const decorators: PythonDecorator[] = [];

    this.walk(ast, (node) => {
      if (node.type === 'decorator') {
        // Decorator text starts with @, strip it
        const name = node.text.replace(/^@/, '').split('(')[0].trim();
        decorators.push({
          name,
          line: node.startPosition.row + 1,
        });
      }
    });

    return decorators;
  }

  findCalls(ast: PythonAST): PythonCall[] {
    const calls: PythonCall[] = [];

    this.walk(ast, (node) => {
      if (node.type === 'call') {
        // First named child that isn't argument_list is the function
        const fn = node.namedChildren.find(c => c.type !== 'argument_list' && c.type !== 'generator_expression');
        if (fn) {
          calls.push({
            name: fn.text,
            line: node.startPosition.row + 1,
          });
        }
      }
    });

    return calls;
  }

  findClasses(ast: PythonAST): PythonClass[] {
    const classes: PythonClass[] = [];

    this.walk(ast, (node) => {
      if (node.type === 'class_definition') {
        const nameNode = node.namedChildren.find(c => c.type === 'identifier');
        const argList = node.namedChildren.find(c => c.type === 'argument_list');
        const bases = argList
          ? argList.namedChildren.map(c => c.text)
          : [];
        classes.push({
          name: nameNode?.text ?? '',
          bases,
          line: node.startPosition.row + 1,
        });
      }
    });

    return classes;
  }

  private walk(node: TreeSitterNode, callback: (node: TreeSitterNode) => void): void {
    callback(node);
    for (let i = 0; i < node.childCount; i++) {
      this.walk(node.child(i), callback);
    }
  }
}
