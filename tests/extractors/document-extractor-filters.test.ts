/**
 * Tests for document extractor non-claim filtering.
 *
 * Verifies that the isNonClaimSentence function correctly filters out
 * non-security-claim text that happens to contain security keywords.
 */
import { describe, it, expect } from "vitest";
import { writeFileSync, mkdirSync, rmSync } from "fs";
import { join } from "path";
import { extractClaimsFromDocument } from "../../src/extractors/document-extractor.js";

const TEMP_DIR = join(import.meta.dirname, "..", "fixtures", "temp-filter-test");

function extractFromMarkdown(markdown: string): string[] {
  mkdirSync(TEMP_DIR, { recursive: true });
  const mdPath = join(TEMP_DIR, "README.md");
  writeFileSync(mdPath, markdown);
  try {
    const result = extractClaimsFromDocument(mdPath);
    return result.claims.map((c) => c.text);
  } finally {
    rmSync(TEMP_DIR, { recursive: true, force: true });
  }
}

describe("document-extractor non-claim filtering", () => {
  describe("filters error message strings", () => {
    it("filters quoted error messages", () => {
      const claims = extractFromMarkdown(
        "# JWT\n\n* 'jwt signature is required'\n* 'jwt audience invalid. expected: OPTIONS AUDIENCE'",
      );
      expect(claims).not.toContainEqual(expect.stringContaining("jwt signature"));
    });
  });

  describe("filters API parameter documentation", () => {
    it("filters parameter descriptions with REQUIRED/OPTIONAL", () => {
      const claims = extractFromMarkdown(
        "# Bcrypt\n\nsalt - REQUIRED - the salt to be used to hash the password.\ncb - OPTIONAL - a callback to be fired once the data has been encrypted.",
      );
      expect(claims).not.toContainEqual(expect.stringContaining("salt - REQUIRED"));
    });

    it("filters function documentation bullets", () => {
      const claims = extractFromMarkdown(
        "# API\n\n* getRounds(encrypted) - return the number of rounds used to encrypt a given hash",
      );
      expect(claims).not.toContainEqual(expect.stringContaining("getRounds"));
    });
  });

  describe("filters license text", () => {
    it("filters MIT license boilerplate", () => {
      const claims = extractFromMarkdown(
        "# License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software.",
      );
      expect(claims).not.toContainEqual(
        expect.stringContaining("Permission is hereby granted"),
      );
    });
  });

  describe("filters setup instructions", () => {
    it("filters click/navigate instructions", () => {
      const claims = extractFromMarkdown(
        "# Setup\n\n- Click on the Settings tab in the left nav under Facebook Login\n- Sign in at https://developer.x.com/",
      );
      expect(claims).not.toContainEqual(expect.stringContaining("Click on"));
    });

    it("filters copy-paste instructions", () => {
      const claims = extractFromMarkdown(
        "# Setup\n\nCopy and paste the API key into the .env file as HEREAPIKEY.",
      );
      expect(claims).not.toContainEqual(expect.stringContaining("Copy and paste"));
    });
  });

  describe("filters configuration option docs", () => {
    it("filters boolean option descriptions", () => {
      const claims = extractFromMarkdown(
        "# Options\n\n- false will not set the SameSite attribute.\n- 'lax' will set the SameSite attribute to Lax.",
      );
      expect(claims).not.toContainEqual(expect.stringContaining("will not set"));
    });

    it("filters 'Specifies the...' option docs", () => {
      const claims = extractFromMarkdown(
        "# Cookie\n\nSpecifies the boolean value for the HttpOnly Set-Cookie attribute.",
      );
      expect(claims).not.toContainEqual(expect.stringContaining("Specifies the"));
    });
  });

  describe("keeps genuine security claims", () => {
    it("keeps claims about encryption implementation", () => {
      const claims = extractFromMarkdown(
        "# Security\n\nAll data is encrypted at rest using AES-256-GCM.",
      );
      expect(claims).toContainEqual(
        expect.stringContaining("encrypted at rest"),
      );
    });

    it("keeps claims about authentication", () => {
      const claims = extractFromMarkdown(
        "# Security\n\nAll API routes require authentication via JWT tokens.",
      );
      expect(claims).toContainEqual(
        expect.stringContaining("require authentication"),
      );
    });

    it("keeps claims about CSRF protection", () => {
      const claims = extractFromMarkdown(
        "# Security\n\nCSRF protection is implemented using double-submit cookies.",
      );
      expect(claims).toContainEqual(
        expect.stringContaining("CSRF protection"),
      );
    });
  });
});
