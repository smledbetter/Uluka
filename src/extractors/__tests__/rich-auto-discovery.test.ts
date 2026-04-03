import { describe, it, expect } from "vitest";
import { extractImplicitClaims } from "../implicit-extractor.js";

describe("Rich auto-discovery claims", () => {
  it("enriches encryption claim with algorithm name", async () => {
    const content = `const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);`;
    const claims = await extractImplicitClaims("encrypt.ts", content);

    expect(claims.length).toBeGreaterThan(0);
    const claim = claims.find((c) => c.text.includes("encrypted"));
    expect(claim?.text).toContain("AES-256-GCM");
    expect(claim?.text).toContain("crypto.createCipheriv");
  });

  it("enriches bcrypt claim with library and method", async () => {
    const content = `const hashed = await bcrypt.hash(password, 12);`;
    const claims = await extractImplicitClaims("auth.ts", content);

    const claim = claims.find((c) => c.text.includes("hashed"));
    expect(claim?.text).toContain("bcrypt.hash");
  });

  it("enriches argon2 claim with library name", async () => {
    const content = `const hash = await argon2.hash(password);`;
    const claims = await extractImplicitClaims("auth.ts", content);

    const claim = claims.find((c) => c.text.includes("hashed"));
    expect(claim?.text).toContain("argon2.hash");
  });

  it("enriches CORS claim with origin value", async () => {
    const content = `app.use(cors({ origin: 'https://example.com' }));`;
    const claims = await extractImplicitClaims("server.ts", content);

    const claim = claims.find((c) => c.text.includes("CORS"));
    expect(claim?.text).toContain("origin: https://example.com");
  });

  it("includes wildcard origin in CORS claim", async () => {
    const content = `app.use(cors({ origin: '*' }));`;
    const claims = await extractImplicitClaims("server.ts", content);

    const claim = claims.find((c) => c.text.includes("CORS"));
    expect(claim?.text).toContain("origin: *");
  });

  it("enriches rate limit claim with config values", async () => {
    const content = `const limiter = rateLimit({ windowMs: 900000, max: 100 });`;
    const claims = await extractImplicitClaims("api.ts", content);

    const claim = claims.find((c) => c.text.includes("Rate limiting"));
    expect(claim?.text).toContain("max: 100");
  });

  it("enriches auth middleware with function name", async () => {
    const content = `app.use(requireAuth);`;
    const claims = await extractImplicitClaims("routes.ts", content);

    const claim = claims.find((c) => c.text.includes("authentication"));
    expect(claim?.text).toContain("requireAuth");
  });

  it("enriches passport strategy name", async () => {
    const content = `app.use(passport.authenticate('jwt'));`;
    const claims = await extractImplicitClaims("routes.ts", content);

    const claim = claims.find((c) => c.text.includes("authentication"));
    expect(claim?.text).toContain("jwt via passport");
  });

  it("enriches Zod validation claim with library name", async () => {
    const content = `const schema = z.object({ name: z.string() });`;
    const claims = await extractImplicitClaims("schema.ts", content);

    const claim = claims.find((c) => c.text.includes("validated"));
    expect(claim?.text).toContain("Zod");
  });

  it("enriches TLS claim with specific pattern", async () => {
    const content = `const server = https.createServer(options, app);`;
    const claims = await extractImplicitClaims("server.ts", content);

    const claim = claims.find((c) => c.text.includes("TLS"));
    expect(claim?.text).toContain("https.createServer");
  });
});
