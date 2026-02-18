import { describe, it, expect } from 'vitest';
import { analyzeTaint, TaintFlow } from '../taint-analyzer.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function hasFlow(flows: TaintFlow[], srcExprSubstr: string, sinkExprSubstr: string): boolean {
  return flows.some(
    f =>
      f.source.expression.includes(srcExprSubstr) &&
      f.sink.expression.includes(sinkExprSubstr)
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('analyzeTaint', () => {
  // 1. Direct flow: req.body → db.query()
  it('detects direct flow from req.body to db.query', () => {
    const source = `
      function handler(req, res) {
        db.query(req.body.name);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'req.body', 'db.query')).toBe(true);
  });

  // 2. Intermediate variable: const x = req.body.name; db.query(x)
  it('tracks taint through an intermediate variable', () => {
    const source = `
      function handler(req, res) {
        const x = req.body.name;
        db.query(x);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    const flow = flows.find(f => f.sink.expression.includes('db.query'));
    expect(flow).toBeDefined();
    expect(flow!.source.expression).toContain('req.body');
    // Path should include the intermediate variable
    const pathExprs = flow!.path.map(p => p.expression);
    expect(pathExprs.some(e => e.includes('req.body'))).toBe(true);
  });

  // 3. req.params → fs.readFile (path traversal)
  it('detects path traversal: req.params → fs.readFile', () => {
    const source = `
      function handler(req, res) {
        const filePath = req.params.name;
        fs.readFile(filePath, callback);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'req.params', 'fs.readFile')).toBe(true);
  });

  // 4. req.query → exec (command injection)
  it('detects command injection: req.query → exec', () => {
    const source = `
      function handler(req, res) {
        const cmd = req.query.cmd;
        exec(cmd);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'req.query', 'exec')).toBe(true);
  });

  // 5. req.headers → res.send (XSS via header reflection)
  it('detects XSS: req.headers → res.send', () => {
    const source = `
      function handler(req, res) {
        const userAgent = req.headers['user-agent'];
        res.send(userAgent);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'req.headers', 'res.send')).toBe(true);
  });

  // 6. Non-user-input not tainted: config.value → db.query → no flow
  it('does not flag non-user-input sources', () => {
    const source = `
      function handler(req, res) {
        const x = config.value;
        db.query(x);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBe(0);
  });

  // 7. No sinks: req.body used but never reaches a sink
  it('reports no flows when tainted data does not reach a sink', () => {
    const source = `
      function handler(req, res) {
        const name = req.body.name;
        console.log(name);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBe(0);
  });

  // 8. Multiple flows in one function
  it('detects multiple flows in one function', () => {
    const source = `
      function handler(req, res) {
        const name = req.body.name;
        const cmd = req.query.cmd;
        db.query(name);
        exec(cmd);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThanOrEqual(2);
    expect(hasFlow(flows, 'req.body', 'db.query')).toBe(true);
    expect(hasFlow(flows, 'req.query', 'exec')).toBe(true);
  });

  // 9. Destructured assignment: const { name } = req.body; db.query(name)
  it('tracks taint through destructured assignment', () => {
    const source = `
      function handler(req, res) {
        const { name } = req.body;
        db.query(name);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'req.body', 'db.query')).toBe(true);
  });

  // 10. Arrow function handler: (req, res) => { db.query(req.body.x) }
  it('detects taint in arrow function route handlers', () => {
    const source = `
      const handler = (req, res) => {
        db.query(req.body.x);
      };
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'req.body', 'db.query')).toBe(true);
  });

  // Bonus: request.body (alternative naming)
  it('detects taint when request object is named "request"', () => {
    const source = `
      function handler(request, response) {
        const data = request.body.id;
        db.query(data);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'request.body', 'db.query')).toBe(true);
  });

  // Bonus: eval with tainted input
  it('detects taint flowing to eval', () => {
    const source = `
      function handler(req, res) {
        const code = req.body.code;
        eval(code);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'req.body', 'eval')).toBe(true);
  });

  // Bonus: pool.query sink
  it('detects taint flowing to pool.query', () => {
    const source = `
      function handler(req, res) {
        pool.query(req.params.id);
      }
    `;
    const flows = analyzeTaint(source, 'test.ts');
    expect(flows.length).toBeGreaterThan(0);
    expect(hasFlow(flows, 'req.params', 'pool.query')).toBe(true);
  });

  // Bonus: TaintPoint has correct metadata
  it('provides line numbers in TaintPoint', () => {
    const source = `
function handler(req, res) {
  const x = req.body.name;
  db.query(x);
}
    `.trim();
    const flows = analyzeTaint(source, 'myfile.ts');
    expect(flows.length).toBeGreaterThan(0);
    const flow = flows[0];
    expect(flow.source.file).toBe('myfile.ts');
    expect(flow.sink.file).toBe('myfile.ts');
    expect(flow.source.line).toBeGreaterThan(0);
    expect(flow.sink.line).toBeGreaterThan(0);
  });
});
