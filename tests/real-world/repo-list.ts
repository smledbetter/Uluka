/**
 * Curated list of real-world repos for LLM-verified evaluation.
 *
 * Categories:
 * - security-lib: Libraries whose primary purpose is security
 * - web-framework: Web frameworks/starters with security features
 * - tool-incidental: Tools with incidental security claims (ORMs, validators, etc.)
 */

export type RepoCategory = "security-lib" | "web-framework" | "tool-incidental";

export interface RepoSpec {
  owner: string;
  repo: string;
  category: RepoCategory;
  /** Key source files to fetch (relative to repo root). README.md is always fetched. */
  files: string[];
  /** Brief description for the results document */
  description: string;
}

/**
 * 40 diverse repos with security claims in their READMEs.
 */
export const EVAL_REPOS: RepoSpec[] = [
  // ── Security Libraries (15) ──────────────────────────────────
  {
    owner: "helmetjs",
    repo: "helmet",
    category: "security-lib",
    files: ["index.ts"],
    description: "HTTP security headers middleware for Express",
  },
  {
    owner: "kelektiv",
    repo: "node.bcrypt.js",
    category: "security-lib",
    files: ["bcrypt.js"],
    description: "bcrypt password hashing for Node.js",
  },
  {
    owner: "auth0",
    repo: "node-jsonwebtoken",
    category: "security-lib",
    files: ["index.js", "sign.js", "verify.js"],
    description: "JSON Web Token implementation",
  },
  {
    owner: "panva",
    repo: "jose",
    category: "security-lib",
    files: ["src/index.ts", "src/jwt/verify.ts", "src/jwt/sign.ts"],
    description: "JWE/JWS/JWT for Node.js, browsers, Deno, Bun",
  },
  {
    owner: "jaredhanson",
    repo: "passport",
    category: "security-lib",
    files: ["lib/index.js", "lib/authenticator.js", "lib/middleware/authenticate.js"],
    description: "Authentication middleware for Node.js",
  },
  {
    owner: "expressjs",
    repo: "session",
    category: "security-lib",
    files: ["index.js"],
    description: "Session middleware for Express",
  },
  {
    owner: "expressjs",
    repo: "cors",
    category: "security-lib",
    files: ["lib/index.js"],
    description: "CORS middleware for Express",
  },
  {
    owner: "express-rate-limit",
    repo: "express-rate-limit",
    category: "security-lib",
    files: ["source/lib.ts", "source/types.ts"],
    description: "Rate limiting middleware for Express",
  },
  {
    owner: "expressjs",
    repo: "csurf",
    category: "security-lib",
    files: ["index.js"],
    description: "CSRF protection middleware",
  },
  {
    owner: "analog-nico",
    repo: "hpp",
    category: "security-lib",
    files: ["lib/index.js"],
    description: "HTTP Parameter Pollution protection",
  },
  {
    owner: "davidbanham",
    repo: "express-sanitizer",
    category: "security-lib",
    files: ["lib/index.js"],
    description: "Express middleware to sanitize user input",
  },
  {
    owner: "krakenjs",
    repo: "lusca",
    category: "security-lib",
    files: ["index.js", "lib/csrf.js", "lib/csp.js", "lib/hsts.js"],
    description: "Application security for Express",
  },
  {
    owner: "Emiliano-Bucci",
    repo: "react-secure-storage",
    category: "security-lib",
    files: ["src/index.ts", "src/lib/secureStorage.ts"],
    description: "Encrypted localStorage wrapper for React",
  },
  {
    owner: "OWASP",
    repo: "CheatSheetSeries",
    category: "security-lib",
    files: [],
    description: "OWASP security cheat sheets (documentation-only)",
  },
  {
    owner: "pillarjs",
    repo: "understanding-csrf",
    category: "security-lib",
    files: [],
    description: "CSRF explanation document",
  },

  // ── Web Frameworks / Starters (13) ────────────────────────────
  {
    owner: "hagopj13",
    repo: "node-express-boilerplate",
    category: "web-framework",
    files: ["src/index.js", "src/middlewares/auth.js", "src/middlewares/validate.js", "src/config/passport.js"],
    description: "Express boilerplate with auth, validation, JWT",
  },
  {
    owner: "sahat",
    repo: "hackathon-starter",
    category: "web-framework",
    files: ["app.js", "config/passport.js"],
    description: "Boilerplate for Node.js web apps",
  },
  {
    owner: "danielfsousa",
    repo: "express-rest-boilerplate",
    category: "web-framework",
    files: ["src/index.js", "src/config/express.js", "src/api/middlewares/auth.js"],
    description: "Express REST API boilerplate with JWT",
  },
  {
    owner: "madhums",
    repo: "node-express-mongoose",
    category: "web-framework",
    files: ["config/express.js", "config/passport.js"],
    description: "Node/Express/Mongoose boilerplate",
  },
  {
    owner: "kunalkapadia",
    repo: "express-mongoose-es6-rest-api",
    category: "web-framework",
    files: ["config/express.js", "server/auth/auth.controller.js"],
    description: "Express/Mongoose REST API with ES6",
  },
  {
    owner: "w3tecch",
    repo: "express-typescript-boilerplate",
    category: "web-framework",
    files: ["src/app.ts", "src/auth/AuthService.ts"],
    description: "Express TypeScript boilerplate",
  },
  {
    owner: "maticzav",
    repo: "graphql-shield",
    category: "web-framework",
    files: ["src/index.ts", "src/shield.ts", "src/rules.ts"],
    description: "GraphQL permissions middleware",
  },
  {
    owner: "trpc",
    repo: "trpc",
    category: "web-framework",
    files: ["packages/server/src/index.ts"],
    description: "End-to-end typesafe APIs for TypeScript",
  },
  {
    owner: "nextauthjs",
    repo: "next-auth",
    category: "web-framework",
    files: ["packages/core/src/index.ts", "packages/core/src/lib/actions/session.ts"],
    description: "Authentication for Next.js",
  },
  {
    owner: "lucia-auth",
    repo: "lucia",
    category: "web-framework",
    files: ["packages/lucia/src/index.ts"],
    description: "Auth library for web applications",
  },
  {
    owner: "ianstormtaylor",
    repo: "permit",
    category: "web-framework",
    files: ["src/index.ts"],
    description: "Unified API for authenticating with Bearer tokens, basic auth, etc.",
  },
  {
    owner: "jaredhanson",
    repo: "passport-local",
    category: "web-framework",
    files: ["lib/strategy.js"],
    description: "Local username/password auth strategy for Passport",
  },
  {
    owner: "jaredhanson",
    repo: "passport-http-bearer",
    category: "web-framework",
    files: ["lib/strategy.js"],
    description: "HTTP Bearer auth strategy for Passport",
  },

  // ── Tools with Incidental Security Claims (12) ────────────────
  {
    owner: "hapijs",
    repo: "joi",
    category: "tool-incidental",
    files: ["lib/index.js", "lib/validator.js"],
    description: "Data validation library",
  },
  {
    owner: "colinhacks",
    repo: "zod",
    category: "tool-incidental",
    files: ["src/index.ts"],
    description: "TypeScript-first schema validation",
  },
  {
    owner: "sidorares",
    repo: "node-mysql2",
    category: "tool-incidental",
    files: ["lib/connection.js", "lib/pool.js"],
    description: "MySQL client (claims parameterized queries prevent SQL injection)",
  },
  {
    owner: "brianc",
    repo: "node-postgres",
    category: "tool-incidental",
    files: ["packages/pg/lib/client.js", "packages/pg/lib/connection.js"],
    description: "PostgreSQL client (parameterized query support)",
  },
  {
    owner: "prisma",
    repo: "prisma",
    category: "tool-incidental",
    files: ["packages/client/src/index.ts"],
    description: "ORM claiming SQL injection protection",
  },
  {
    owner: "drizzle-team",
    repo: "drizzle-orm",
    category: "tool-incidental",
    files: ["drizzle-orm/src/index.ts"],
    description: "TypeScript ORM with SQL injection prevention claims",
  },
  {
    owner: "cure53",
    repo: "DOMPurify",
    category: "tool-incidental",
    files: ["src/purify.ts"],
    description: "XSS sanitizer for HTML/SVG/MathML",
  },
  {
    owner: "validatorjs",
    repo: "validator.js",
    category: "tool-incidental",
    files: ["src/index.js"],
    description: "String validation and sanitization",
  },
  {
    owner: "motdotla",
    repo: "dotenv",
    category: "tool-incidental",
    files: ["lib/main.js"],
    description: "Loads environment variables from .env (secrets management)",
  },
  {
    owner: "mozilla",
    repo: "node-convict",
    category: "tool-incidental",
    files: ["packages/convict/src/main.ts"],
    description: "Config management with validation and secrets",
  },
  {
    owner: "luin",
    repo: "ioredis",
    category: "tool-incidental",
    files: ["lib/Redis.ts", "lib/cluster/index.ts"],
    description: "Redis client (TLS support, auth)",
  },
  {
    owner: "node-formidable",
    repo: "formidable",
    category: "tool-incidental",
    files: ["src/index.js"],
    description: "Form data parser with file upload size limits",
  },
];
