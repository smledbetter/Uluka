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
  // 1. Template literal sink — now detected after implementing TemplateExpression span traversal.
  it("template literal sink with intermediate tainted variable – detects flow", () => {
    const source = `
      function handler(req, res) {
        const id = req.body.id;
        db.query(\`SELECT * FROM users WHERE id = \${id}\`);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBeGreaterThanOrEqual(1);
    expect(hasFlow(flows, "req.body", "db.query")).toBe(true);
  });

  // 1b. Multiple tainted interpolations in one template literal.
  it("template literal with multiple tainted interpolations – detects at least 1 flow", () => {
    const source = `
      function handler(req, res) {
        db.query(\`SELECT \${req.body.col} FROM \${req.body.table}\`);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBeGreaterThanOrEqual(1);
    expect(hasFlow(flows, "req.body", "db.query")).toBe(true);
  });

  // 1c. Mixed safe and tainted interpolations — only the tainted one triggers a flow.
  it("template literal with mixed safe and tainted interpolations – detects flow for tainted part", () => {
    const source = `
      function handler(req, res) {
        db.query(\`SELECT * FROM users WHERE name = '\${req.body.name}' AND active = \${true}\`);
      }
    `;
    const flows = analyzeTaint(source, "handler.ts");
    expect(flows.length).toBeGreaterThanOrEqual(1);
    expect(hasFlow(flows, "req.body.name", "db.query")).toBe(true);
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
