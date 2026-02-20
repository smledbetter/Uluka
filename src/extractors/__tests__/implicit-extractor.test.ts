import { describe, it, expect } from "vitest";
import { extractImplicitClaims } from "../implicit-extractor.js";

describe("extractImplicitClaims", () => {
  it("detects authentication middleware pattern", async () => {
    const content = `
import express from 'express';
const app = express();
app.use(authenticate);
`;

    const claims = await extractImplicitClaims("test.ts", content);

    expect(claims.length).toBeGreaterThan(0);
    const authClaim = claims.find((c) =>
      c.text.includes("authentication middleware"),
    );
    expect(authClaim).toBeDefined();
    expect(authClaim?.confidence).toBe("low");
    expect(authClaim?.source).toBe("implicit");
  });

  it("detects password hashing pattern", async () => {
    const content = `
import bcrypt from 'bcrypt';
const hashedPassword = await bcrypt.hash(password, 10);
`;

    const claims = await extractImplicitClaims("auth.ts", content);

    expect(claims.length).toBeGreaterThan(0);
    const hashClaim = claims.find((c) =>
      c.text.includes("Passwords are hashed"),
    );
    expect(hashClaim).toBeDefined();
    expect(hashClaim?.confidence).toBe("low");
  });

  it("returns empty array for files without security patterns", async () => {
    const content = `
function add(a, b) {
  return a + b;
}
`;

    const claims = await extractImplicitClaims("math.ts", content);

    expect(claims).toHaveLength(0);
  });

  it("detects multiple patterns in same file", async () => {
    const content = `
import bcrypt from 'bcrypt';
import { z } from 'zod';

app.use(authenticate);
const hash = bcrypt.hash(password, 10);
const schema = z.string();
`;

    const claims = await extractImplicitClaims("server.ts", content);

    expect(claims.length).toBeGreaterThanOrEqual(3);
    expect(claims.every((c) => c.confidence === "low")).toBe(true);
  });

  it("avoids duplicate claims in same file", async () => {
    const content = `
app.use(authenticate);
router.use(authenticate);
server.use(authenticate);
`;

    const claims = await extractImplicitClaims("routes.ts", content);

    // Should only have 1 claim, not 3
    expect(claims).toHaveLength(1);
    expect(claims[0].text).toContain(
      "Routes are protected by authentication middleware",
    );
  });

  it("detects encryption patterns", async () => {
    const content = `
import crypto from 'crypto';
const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
`;

    const claims = await extractImplicitClaims("encrypt.ts", content);

    const encryptClaim = claims.find((c) => c.text.includes("encrypted"));
    expect(encryptClaim).toBeDefined();
  });

  it("detects CORS configuration", async () => {
    const content = `
app.use(cors({ origin: 'https://example.com' }));
`;

    const claims = await extractImplicitClaims("server.ts", content);

    const corsClaim = claims.find((c) => c.text.includes("CORS"));
    expect(corsClaim).toBeDefined();
  });

  it("detects rate limiting", async () => {
    const content = `
const limiter = rateLimit({ windowMs: 15 * 60 * 1000 });
`;

    const claims = await extractImplicitClaims("api.ts", content);

    const rateClaim = claims.find((c) => c.text.includes("Rate limiting"));
    expect(rateClaim).toBeDefined();
  });

  it("detects TLS/HTTPS patterns", async () => {
    const content = `
import https from 'https';
const server = https.createServer(options, app);
`;

    const claims = await extractImplicitClaims("server.ts", content);

    const tlsClaim = claims.find((c) => c.text.includes("TLS/HTTPS"));
    expect(tlsClaim).toBeDefined();
  });

  it("captures line numbers and context", async () => {
    const content = `
// Line 2
app.use(authenticate); // Line 3
`;

    const claims = await extractImplicitClaims("test.ts", content);

    expect(claims[0].line).toBe(3);
    expect(claims[0].context).toContain("authenticate");
  });
});
