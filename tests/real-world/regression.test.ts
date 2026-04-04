/**
 * Regression tests for real-world precision fixes (Sprint 15).
 *
 * Each test covers a specific failure mode found during real-world
 * pipeline evaluation against open-source repos.
 */

import { describe, it, expect } from "vitest";
import { extractClaimsFromDocument } from "../../src/extractors/document-extractor.js";
import { normalizeClaim } from "../../src/verifiers/claim-normalizer.js";
import type { Claim } from "../../src/types/claim.js";
import { writeFileSync, mkdtempSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

function makeClaim(text: string): Claim {
  return {
    id: "test",
    text,
    source: "readme",
    file: "README.md",
    line: 1,
    confidence: "medium",
  };
}

describe("Document extractor: non-claim filtering", () => {
  it("filters instructional sentences: 'To hash a password:'", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "uluka-reg-"));
    const docPath = join(tmpDir, "README.md");
    writeFileSync(docPath, "# Usage\n\nTo hash a password:\n\nWe encrypt all data at rest using AES-256.\n");
    try {
      const result = extractClaimsFromDocument(docPath);
      const claimTexts = result.claims.map((c) => c.text);
      expect(claimTexts).not.toContain("To hash a password:");
      expect(claimTexts.some((t) => t.includes("encrypt all data"))).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true });
    }
  });

  it("filters 'You can use this as standalone middleware' patterns", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "uluka-reg-"));
    const docPath = join(tmpDir, "README.md");
    writeFileSync(
      docPath,
      "# Helmet\n\nYou can use this as standalone middleware with app.use(helmet.contentSecurityPolicy()).\n\nHelmet secures your Express app by setting HTTP security headers.\n",
    );
    try {
      const result = extractClaimsFromDocument(docPath);
      const claimTexts = result.claims.map((c) => c.text);
      expect(claimTexts.some((t) => t.includes("standalone middleware"))).toBe(false);
      expect(claimTexts.some((t) => t.includes("secures your Express"))).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true });
    }
  });

  it("filters 'See MDN article' reference patterns", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "uluka-reg-"));
    const docPath = join(tmpDir, "README.md");
    writeFileSync(
      docPath,
      "# Security\n\nSee MDN's introductory article on Content Security Policy.\n\nAll data is encrypted at rest.\n",
    );
    try {
      const result = extractClaimsFromDocument(docPath);
      const claimTexts = result.claims.map((c) => c.text);
      expect(claimTexts.some((t) => t.includes("See MDN"))).toBe(false);
      expect(claimTexts.some((t) => t.includes("encrypted at rest"))).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true });
    }
  });

  it("filters negation patterns: 'performs very little validation'", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "uluka-reg-"));
    const docPath = join(tmpDir, "README.md");
    writeFileSync(
      docPath,
      "# Security\n\nHelmet performs very little validation on your CSP.\n\nAll input is validated using Zod schemas.\n",
    );
    try {
      const result = extractClaimsFromDocument(docPath);
      const claimTexts = result.claims.map((c) => c.text);
      expect(claimTexts.some((t) => t.includes("very little validation"))).toBe(false);
      expect(claimTexts.some((t) => t.includes("validated using Zod"))).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true });
    }
  });

  it("filters warning/caveat text", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "uluka-reg-"));
    const docPath = join(tmpDir, "README.md");
    // Blockquote > is stripped by markdown processing, so use non-blockquote warning
    writeFileSync(
      docPath,
      "# Security\n\nWarning: When the token comes from an untrusted source, the decoded payload should not be validated.\n\nAll passwords are hashed using bcrypt with 12 salt rounds.\n",
    );
    try {
      const result = extractClaimsFromDocument(docPath);
      const claimTexts = result.claims.map((c) => c.text);
      expect(claimTexts.some((t) => t.startsWith("Warning:"))).toBe(false);
      expect(claimTexts.some((t) => t.includes("hashed using bcrypt"))).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true });
    }
  });

  it("filters table rows (version compatibility tables)", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "uluka-reg-"));
    const docPath = join(tmpDir, "README.md");
    writeFileSync(
      docPath,
      "# Bcrypt\n\n| Node Version | Bcrypt Version |\n|---|---|\n| 16 | 5.x |\n\nPasswords are hashed using bcrypt.\n",
    );
    try {
      const result = extractClaimsFromDocument(docPath);
      const claimTexts = result.claims.map((c) => c.text);
      expect(claimTexts.some((t) => t.includes("Node Version"))).toBe(false);
      expect(claimTexts.some((t) => t.includes("hashed using bcrypt"))).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true });
    }
  });

  it("filters badge/npm URL lines", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "uluka-reg-"));
    const docPath = join(tmpDir, "README.md");
    writeFileSync(
      docPath,
      "# Session\n\nnpm-downloads-image: https://badgen.net/npm/dm/express-session\n\nSessions are secured with httpOnly cookies.\n",
    );
    try {
      const result = extractClaimsFromDocument(docPath);
      const claimTexts = result.claims.map((c) => c.text);
      expect(claimTexts.some((t) => t.includes("badgen.net"))).toBe(false);
      expect(claimTexts.some((t) => t.includes("httpOnly cookies"))).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true });
    }
  });

  it("filters short keyword-only lines without predicates", () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "uluka-reg-"));
    const docPath = join(tmpDir, "README.md");
    writeFileSync(
      docPath,
      "# Security\n\nJSON Web Encryption (JWE)\n\nAll tokens are encrypted using JWE.\n",
    );
    try {
      const result = extractClaimsFromDocument(docPath);
      const claimTexts = result.claims.map((c) => c.text);
      // "JSON Web Encryption (JWE)" is only 4 words, no predicate — filtered
      expect(claimTexts.some((t) => t === "JSON Web Encryption (JWE)")).toBe(false);
      expect(claimTexts.some((t) => t.includes("tokens are encrypted"))).toBe(true);
    } finally {
      rmSync(tmpDir, { recursive: true });
    }
  });
});

describe("Claim normalizer: keyword boundary matching", () => {
  it("does NOT match 'sso' in 'crossOrigin'", () => {
    const claim = makeClaim(
      "You can use this as standalone middleware with app.use(helmet.crossOriginEmbedderPolicy()).",
    );
    const normalized = normalizeClaim(claim);
    // Should NOT route to authentication:oauth (where "sso" is a keyword)
    expect(normalized.category).not.toBe("authentication:oauth");
  });

  it("DOES match 'sso' as a standalone word", () => {
    const claim = makeClaim("We support SSO via SAML and OIDC.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("authentication:oauth");
  });

  it("DOES match 'jwt' as a standalone word", () => {
    const claim = makeClaim("All API endpoints require JWT authentication.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("authentication:jwt");
  });

  it("does NOT match 'aes' in 'diseases' or similar", () => {
    const claim = makeClaim("This module helps prevent cross-site scripting diseases.");
    const normalized = normalizeClaim(claim);
    // "aes" should not match inside "diseases"
    const encScore = normalized.allScores.find((s) => s.category === "encryption");
    const aesMatched = encScore?.matchedKeywords.includes("aes") ?? false;
    expect(aesMatched).toBe(false);
  });

  it("DOES match 'cors' as a standalone word", () => {
    const claim = makeClaim("CORS is configured to allow specific origins only.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("http-security");
  });
});

describe("HTTP Security verifier: category routing", () => {
  it("routes helmet claims to http-security category", () => {
    const claim = makeClaim("Helmet secures your Express app by setting HTTP security headers.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("http-security");
  });

  it("routes CSP claims to http-security category", () => {
    const claim = makeClaim("Content Security Policy is configured to prevent XSS attacks.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("http-security");
  });

  it("routes HSTS claims to http-security category", () => {
    const claim = makeClaim("Strict-Transport-Security header forces HTTPS connections.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("http-security");
  });

  it("routes X-Frame-Options claims to http-security category", () => {
    const claim = makeClaim("X-Frame-Options header prevents clickjacking attacks.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("http-security");
  });
});

describe("Encryption verifier: direct pattern detection", () => {
  it("routes pure encryption claims to encryption category", () => {
    // When claim mentions encryption without JWT, it should route to encryption
    const claim = makeClaim("All data is encrypted using AES-256-GCM.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("encryption");
  });

  it("routes JWT+encryption claims to JWT category (more specific)", () => {
    // When claim mentions both JWT and encryption, JWT subcategory wins
    // because it's more specific and gets a +0.1 bonus
    const claim = makeClaim("The jose module supports encrypted JSON Web Tokens.");
    const normalized = normalizeClaim(claim);
    expect(normalized.category).toBe("authentication:jwt");
  });
});

describe("Auth verifier: passport session patterns", () => {
  it("normalizes passport session claims correctly", () => {
    const claim = makeClaim("Passport will maintain persistent login sessions.");
    const normalized = normalizeClaim(claim);
    // Should route to session sub-category
    expect(
      normalized.category === "authentication:session" ||
      normalized.category === "authentication"
    ).toBe(true);
  });
});
