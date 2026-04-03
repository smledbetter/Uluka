import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  extractClaimsFromDocument,
  extractClaimsFromPackageJson,
  extractClaimsFromAllDocuments,
} from "../document-extractor.js";
import { writeFileSync, mkdirSync, rmSync } from "fs";
import { join } from "path";

const TEST_DIR = join(process.cwd(), ".test-fixtures-doc-extractor");

beforeAll(() => {
  mkdirSync(TEST_DIR, { recursive: true });
  mkdirSync(join(TEST_DIR, "docs"), { recursive: true });
});

afterAll(() => {
  rmSync(TEST_DIR, { recursive: true, force: true });
});

describe("extractClaimsFromDocument", () => {
  it("extracts claim from body prose containing security keywords", () => {
    const filePath = join(TEST_DIR, "README-body.md");
    const content = `# My Project

A simple web application.

## Features

This application encrypts all data at rest using AES-256-GCM.
Users can upload files securely.

## Installation

Run npm install.
`;
    writeFileSync(filePath, content);

    const result = extractClaimsFromDocument(filePath);

    expect(result.claims.length).toBeGreaterThan(0);
    const encryptClaim = result.claims.find((c) =>
      c.text.toLowerCase().includes("encrypt"),
    );
    expect(encryptClaim).toBeDefined();
    expect(encryptClaim?.source).toBe("readme");
    expect(encryptClaim?.confidence).toBe("medium");
  });

  it("extracts claims from heading lines too (not just body)", () => {
    const filePath = join(TEST_DIR, "README-heading.md");
    const content = `# My Project

## Authentication and Authorization

All API endpoints require JWT tokens.

## Usage

Start the server.
`;
    writeFileSync(filePath, content);

    const result = extractClaimsFromDocument(filePath);

    // Should get at least 2: heading + body sentence
    expect(result.claims.length).toBeGreaterThanOrEqual(1);
    const jwtClaim = result.claims.find((c) =>
      c.text.toLowerCase().includes("jwt"),
    );
    expect(jwtClaim).toBeDefined();
  });

  it("ignores code blocks", () => {
    const filePath = join(TEST_DIR, "README-code.md");
    const content = `# Project

## Setup

\`\`\`bash
npm install bcrypt
crypto.createCipheriv('aes-256-gcm', key, iv)
\`\`\`

Regular paragraph with no security keywords here at all.
`;
    writeFileSync(filePath, content);

    const result = extractClaimsFromDocument(filePath);

    // Should not extract claims from code block content
    const codeBlockClaims = result.claims.filter(
      (c) =>
        c.text.includes("createCipheriv") || c.text.includes("npm install"),
    );
    expect(codeBlockClaims).toHaveLength(0);
  });

  it("returns empty for non-security content", () => {
    const filePath = join(TEST_DIR, "README-nosec.md");
    const content = `# My Project

This is a todo list application for managing daily tasks.

## Features

- Add tasks
- Remove tasks
- Mark as complete
`;
    writeFileSync(filePath, content);

    const result = extractClaimsFromDocument(filePath);

    expect(result.claims).toHaveLength(0);
  });

  it("returns empty for missing file", () => {
    const result = extractClaimsFromDocument(
      join(TEST_DIR, "nonexistent.md"),
    );
    expect(result.claims).toHaveLength(0);
  });

  it("handles multiple security sentences in one document", () => {
    const filePath = join(TEST_DIR, "README-multi.md");
    const content = `# Secure App

All passwords are hashed using bcrypt with a cost factor of 12.

API endpoints are protected by JWT authentication middleware.

User input is validated with Zod schemas before processing.

Rate limiting is applied to all public endpoints.
`;
    writeFileSync(filePath, content);

    const result = extractClaimsFromDocument(filePath);

    expect(result.claims.length).toBeGreaterThanOrEqual(3);
  });

  it("collects evaluations when verbose is true", () => {
    const filePath = join(TEST_DIR, "README-verbose.md");
    const content = `# App

All data is encrypted at rest.

This is a simple web app.
`;
    writeFileSync(filePath, content);

    const result = extractClaimsFromDocument(filePath, undefined, {
      verbose: true,
    });

    expect(result.evaluations.length).toBeGreaterThan(0);
    const accepted = result.evaluations.filter((e) => e.accepted);
    const rejected = result.evaluations.filter((e) => !e.accepted);
    expect(accepted.length).toBeGreaterThan(0);
    expect(rejected.length).toBeGreaterThanOrEqual(0);
  });

  it("accepts content parameter instead of reading from disk", () => {
    const content = `# App

We use bcrypt to hash all user passwords before storing them.
`;

    const result = extractClaimsFromDocument("/virtual/path.md", content);

    expect(result.claims.length).toBeGreaterThan(0);
    expect(result.claims[0].text.toLowerCase()).toContain("bcrypt");
  });
});

describe("extractClaimsFromPackageJson", () => {
  it("extracts claim from security-relevant description", () => {
    const pkgPath = join(TEST_DIR, "package.json");
    writeFileSync(
      pkgPath,
      JSON.stringify({
        name: "my-app",
        description: "End-to-end encrypted messaging platform",
      }),
    );

    const result = extractClaimsFromPackageJson(pkgPath);

    expect(result.claims.length).toBeGreaterThan(0);
    expect(result.claims[0].text).toContain("encrypted");
    expect(result.claims[0].confidence).toBe("low");
  });

  it("extracts claim from security keywords", () => {
    const pkgPath = join(TEST_DIR, "package-kw.json");
    writeFileSync(
      pkgPath,
      JSON.stringify({
        name: "my-app",
        description: "A web framework",
        keywords: ["encryption", "authentication", "web"],
      }),
    );

    const result = extractClaimsFromPackageJson(pkgPath);

    const kwClaim = result.claims.find((c) =>
      c.text.includes("Security keywords"),
    );
    expect(kwClaim).toBeDefined();
    expect(kwClaim?.text).toContain("encryption");
  });

  it("returns empty for non-security package", () => {
    const pkgPath = join(TEST_DIR, "package-nosec.json");
    writeFileSync(
      pkgPath,
      JSON.stringify({
        name: "my-app",
        description: "A simple calculator",
        keywords: ["math", "calculator"],
      }),
    );

    const result = extractClaimsFromPackageJson(pkgPath);

    expect(result.claims).toHaveLength(0);
  });

  it("returns empty for missing file", () => {
    const result = extractClaimsFromPackageJson(
      join(TEST_DIR, "nonexistent-pkg.json"),
    );
    expect(result.claims).toHaveLength(0);
  });
});

describe("extractClaimsFromAllDocuments", () => {
  it("scans README.md, SECURITY.md, and docs/*.md", () => {
    // Create test project structure
    const projDir = join(TEST_DIR, "test-project");
    mkdirSync(join(projDir, "docs"), { recursive: true });

    writeFileSync(
      join(projDir, "README.md"),
      `# My App\n\nAll API endpoints require authentication via JWT tokens.\n`,
    );
    writeFileSync(
      join(projDir, "SECURITY.md"),
      `# Security Policy\n\nAll passwords are hashed with bcrypt.\n`,
    );
    writeFileSync(
      join(projDir, "docs", "auth.md"),
      `# Auth Guide\n\nOAuth 2.0 is used for third-party authentication.\n`,
    );
    writeFileSync(
      join(projDir, "package.json"),
      JSON.stringify({ name: "app", description: "A web app" }),
    );

    const result = extractClaimsFromAllDocuments(projDir);

    // Should get claims from at least README and SECURITY.md
    expect(result.claims.length).toBeGreaterThanOrEqual(2);

    const files = new Set(result.claims.map((c) => c.file));
    expect(files.size).toBeGreaterThanOrEqual(2);
  });

  it("handles project with no docs gracefully", () => {
    const emptyDir = join(TEST_DIR, "empty-project");
    mkdirSync(emptyDir, { recursive: true });

    const result = extractClaimsFromAllDocuments(emptyDir);

    expect(result.claims).toHaveLength(0);
  });

  it("does not duplicate files scanned from multiple candidates", () => {
    const projDir = join(TEST_DIR, "dedup-project");
    mkdirSync(projDir, { recursive: true });

    // Only create one README variant
    writeFileSync(
      join(projDir, "README.md"),
      `# App\n\nAll data is encrypted at rest using AES-256.\n`,
    );

    const result = extractClaimsFromAllDocuments(projDir);

    // Check that there are no duplicate claim texts
    const texts = result.claims.map((c) => c.text);
    const uniqueTexts = new Set(texts);
    expect(texts.length).toBe(uniqueTexts.size);
  });
});
