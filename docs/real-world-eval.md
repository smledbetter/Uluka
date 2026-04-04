# Real-World Evaluation Results

> Generated: 2026-04-04T02:41:38.688Z

## Methodology

This evaluation uses an automated LLM-verified pipeline:

1. **Repo selection**: Curated list of real-world npm repos with security claims in READMEs
2. **Claim extraction + verification**: Uluka's `runPipeline()` extracts and verifies claims
3. **LLM verdict review**: Each verdict is reviewed by Gemini 2.0 Flash (via OpenRouter)
4. **Metrics computation**: Accuracy with Wilson score 95% confidence intervals

### Limitations

- LLM reviewer is not ground truth -- it can make mistakes, especially with limited code context
- Only README-extracted source files are available (not the full repo)
- Implicit/auto-discovered claims may not correspond to explicit README statements
- Results should be interpreted as an approximation, not a formal benchmark

## Repositories Evaluated

| Repo | Category | Description |
|------|----------|-------------|
| helmetjs/helmet | security-lib | HTTP security headers middleware for Express |
| kelektiv/node.bcrypt.js | security-lib | bcrypt password hashing for Node.js |
| auth0/node-jsonwebtoken | security-lib | JSON Web Token implementation |
| panva/jose | security-lib | JWE/JWS/JWT for Node.js, browsers, Deno, Bun |
| jaredhanson/passport | security-lib | Authentication middleware for Node.js |
| expressjs/session | security-lib | Session middleware for Express |
| expressjs/cors | security-lib | CORS middleware for Express |
| expressjs/csurf | security-lib | CSRF protection middleware |
| analog-nico/hpp | security-lib | HTTP Parameter Pollution protection |
| krakenjs/lusca | security-lib | Application security for Express |
| OWASP/CheatSheetSeries | security-lib | OWASP security cheat sheets (documentation-only) |
| pillarjs/understanding-csrf | security-lib | CSRF explanation document |
| hagopj13/node-express-boilerplate | web-framework | Express boilerplate with auth, validation, JWT |
| sahat/hackathon-starter | web-framework | Boilerplate for Node.js web apps |
| danielfsousa/express-rest-boilerplate | web-framework | Express REST API boilerplate with JWT |
| madhums/node-express-mongoose | web-framework | Node/Express/Mongoose boilerplate |
| kunalkapadia/express-mongoose-es6-rest-api | web-framework | Express/Mongoose REST API with ES6 |
| w3tecch/express-typescript-boilerplate | web-framework | Express TypeScript boilerplate |
| maticzav/graphql-shield | web-framework | GraphQL permissions middleware |
| trpc/trpc | web-framework | End-to-end typesafe APIs for TypeScript |
| nextauthjs/next-auth | web-framework | Authentication for Next.js |
| lucia-auth/lucia | web-framework | Auth library for web applications |
| jaredhanson/passport-local | web-framework | Local username/password auth strategy for Passport |
| jaredhanson/passport-http-bearer | web-framework | HTTP Bearer auth strategy for Passport |
| hapijs/joi | tool-incidental | Data validation library |
| colinhacks/zod | tool-incidental | TypeScript-first schema validation |
| sidorares/node-mysql2 | tool-incidental | MySQL client (claims parameterized queries prevent SQL injection) |
| brianc/node-postgres | tool-incidental | PostgreSQL client (parameterized query support) |
| prisma/prisma | tool-incidental | ORM claiming SQL injection protection |
| drizzle-team/drizzle-orm | tool-incidental | TypeScript ORM with SQL injection prevention claims |
| cure53/DOMPurify | tool-incidental | XSS sanitizer for HTML/SVG/MathML |
| validatorjs/validator.js | tool-incidental | String validation and sanitization |
| motdotla/dotenv | tool-incidental | Loads environment variables from .env (secrets management) |
| mozilla/node-convict | tool-incidental | Config management with validation and secrets |
| luin/ioredis | tool-incidental | Redis client (TLS support, auth) |
| node-formidable/formidable | tool-incidental | Form data parser with file upload size limits |

**Total**: 36 repos

## Overall Accuracy

- **Verdict accuracy**: 80.2% [76.8%, 83.2%] (n=600)
- **Total claims reviewed**: 600
- **Failed reviews**: 11

## Per-Status Accuracy

| Status | Count | Accuracy | 95% CI |
|--------|-------|----------|--------|
| verified | 318 | 65.1% | [59.7%, 70.1%] |
| unverified | 201 | 98.0% | [95.0%, 99.2%] |
| contradicted | 21 | 81.0% | [60.0%, 92.3%] |
| inconclusive | 60 | 100.0% | [94.0%, 100.0%] |

## False Positive / False Negative Rates

- **False positive rate** (flagged negative but should be verified): 2.7% [1.2%, 5.8%] (n=222)
- **False negative rate** (marked verified but should be negative): 34.0% [29.0%, 39.3%] (n=318)

## Per-Category Breakdown

| Category | Count | Accuracy | 95% CI |
|----------|-------|----------|--------|
| security-lib | 280 | 72.9% | [67.4%, 77.7%] |
| web-framework | 204 | 79.4% | [73.3%, 84.4%] |
| tool-incidental | 116 | 99.1% | [95.3%, 99.8%] |

## Top Failure Modes

### The tool claims to have found `cors()` usage, but no code is provided to verify this. Therefore, the claim cannot be verified. (2x)

- **expressjs/cors**: "Simple Usage (Enable All CORS Requests)" -- Uluka: verified, should be: unverified
- **expressjs/cors**: "Enable CORS for a Single Route" -- Uluka: verified, should be: unverified

### The tool's explanation focuses on general HTTP security patterns and helmet() usage, but doesn't specifically confirm that `upgrade-insecure-requests` (1x)

- **helmetjs/helmet**: "upgrade-insecure-requests, a directive that causes browsers to upgrade HTTP to HTTPS, is set by default." -- Uluka: verified, should be: unverified

### The provided code snippet only checks for incorrect usage of the `helmet` middleware. It doesn't confirm that HTTP security headers are actually confi (1x)

- **helmetjs/helmet**: "HTTP security headers are configured" -- Uluka: verified, should be: unverified

### The claim is about documentation mentioning bcrypt. The tool's explanation is about crypto library usage, but there's no code provided to verify this. (1x)

- **kelektiv/node.bcrypt.js**: "You can read about bcrypt in Wikipediabcryptwiki as well as in the following article:" -- Uluka: verified, should be: unverified

### The tool's explanation is generic and doesn't verify the specific claim about bcrypt using only the first 72 bytes. Without relevant source code, it's (1x)

- **kelektiv/node.bcrypt.js**: "> Per bcrypt implementation, only the first 72 bytes of a string are used." -- Uluka: verified, should be: unverified

### The tool's explanation is insufficient to verify the claim. The claim describes a specific vulnerability (bcrypt wrap-around bug leading to password t (1x)

- **kelektiv/node.bcrypt.js**: "* Versions < 5.0.0 suffer from bcrypt wrap-around bug and will truncate passwords >= 255 characters leading to severely " -- Uluka: verified, should be: unverified

### The tool's explanation is insufficient to verify the claim. The claim is about bcrypt version compatibility, and simply finding crypto library usage d (1x)

- **kelektiv/node.bcrypt.js**: "Hashes generated in earlier version of bcrypt remain 100% supported in v2.x.x and later versions." -- Uluka: verified, should be: unverified

### The tool's explanation is about Node.js crypto usage, which doesn't directly verify the claim about OpenSSL dependency for specific bcrypt versions. T (1x)

- **kelektiv/node.bcrypt.js**: "* OpenSSL - This is only required to build the bcrypt project if you are using versions <= 0.7.7." -- Uluka: verified, should be: unverified

### The claim describes a technique involving salt generation and hashing in separate function calls. Without any code provided, it's impossible to verify (1x)

- **kelektiv/node.bcrypt.js**: "Technique 1 (generate a salt and hash on separate function calls):" -- Uluka: verified, should be: unverified

### The tool claims to have found crypto library usage, but no source code is provided to verify this. Therefore, the verdict is unverified. (1x)

- **kelektiv/node.bcrypt.js**: "Technique 2 (auto-gen a salt and hash):" -- Uluka: verified, should be: unverified

## Comparison to Synthetic Canary Results

| Metric | Synthetic | Real-World |
|--------|-----------|------------|
| Precision | 100.0% | 80.2% |
| Recall | 100.0% | N/A (different methodology) |
| F1 | 100.0% | N/A |

Note: Synthetic canaries measure drift detection (precision/recall). Real-world evaluation measures verdict accuracy (% of verdicts the LLM agrees with). These are complementary but not directly comparable.
