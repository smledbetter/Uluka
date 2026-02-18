import { describe, it, expect } from "vitest";
import { InputValidationVerifier } from "../type-verifiers/input-validation-verifier.js";
import type { Claim, CodeLocation } from "../../types/claim.js";

function makeClaim(text: string): Claim {
  return {
    id: "test-routes",
    text,
    source: "comment",
    file: "src/test.ts",
    line: 1,
    confidence: "high",
  };
}

describe("Input Validation Route Linking", () => {
  const verifier = new InputValidationVerifier();
  const emptyLocations: CodeLocation[] = [];
  const noFindings: any[] = [];

  it("should verify when all routes have Zod validation", () => {
    const sourceCode = new Map([
      [
        "src/routes.ts",
        `
import { z } from 'zod';
const createSchema = z.object({ name: z.string() });
const updateSchema = z.object({ name: z.string() });

app.post('/users', (req, res) => {
  const data = createSchema.parse(req.body);
  res.json(data);
});

app.put('/users/:id', (req, res) => {
  const data = updateSchema.parse(req.body);
  res.json(data);
});
`,
      ],
    ]);

    const evidence = verifier.linkEvidence(
      makeClaim("All user inputs are validated with Zod schemas"),
      emptyLocations,
      noFindings,
      sourceCode,
    );

    expect(evidence.confidence).toBe("high");
    expect(evidence.explanation).toContain("2 routes");
    expect(evidence.explanation).toContain("zod");
  });

  it("should verify when all routes use express-validator", () => {
    const sourceCode = new Map([
      [
        "src/routes.ts",
        `
app.post('/login', body('email').isEmail(), body('password').isString(), (req, res) => {
  const errors = validationResult(req);
  res.json({ ok: true });
});

app.post('/register', body('name').isString(), body('email').isEmail(), (req, res) => {
  const errors = validationResult(req);
  res.json({ ok: true });
});
`,
      ],
    ]);

    const evidence = verifier.linkEvidence(
      makeClaim("All inputs are validated using express-validator"),
      emptyLocations,
      noFindings,
      sourceCode,
    );

    expect(evidence.confidence).toBe("medium");
    expect(evidence.explanation).toContain("2 routes");
  });

  it("should contradict when some routes lack validation", () => {
    // Routes far apart so the validation window doesn't overlap
    const sourceCode = new Map([
      [
        "src/routes.ts",
        `
import { z } from 'zod';
const schema = z.object({ name: z.string() });

app.post('/users', (req, res) => {
  const data = schema.parse(req.body);
  res.json(data);
});
`,
      ],
      [
        "src/other-routes.ts",
        `
// No validation in this file at all

app.get('/users', (req, res) => {
  res.json(db.getAll());
});

// Lots of space between routes

app.delete('/users/:id', (req, res) => {
  db.remove(req.params.id);
  res.sendStatus(204);
});
`,
      ],
    ]);

    const evidence = verifier.linkEvidence(
      makeClaim("All user inputs are validated before processing"),
      emptyLocations,
      noFindings,
      sourceCode,
    );

    expect(evidence.explanation).toMatch(/1 of 3/);
    expect(evidence.explanation).toContain("Missing");
    expect(evidence.explanation).toContain("GET /users");
    expect(evidence.explanation).toContain("DELETE /users/:id");
  });

  it("should report inconclusive when no routes found", () => {
    const sourceCode = new Map([
      [
        "src/utils.ts",
        `
import { z } from 'zod';
const schema = z.object({ name: z.string() });
export function validate(data: unknown) {
  return schema.parse(data);
}
`,
      ],
    ]);

    const evidence = verifier.linkEvidence(
      makeClaim("Input validation is applied using Zod"),
      emptyLocations,
      noFindings,
      sourceCode,
    );

    // No routes found, but framework detected
    expect(evidence.confidence).toBe("high");
    expect(evidence.explanation).toContain("zod");
  });
});
