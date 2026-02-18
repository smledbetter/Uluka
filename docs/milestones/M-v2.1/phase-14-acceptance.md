# Phase 14: Verifier & Discovery Expansion — Acceptance Criteria

Requirements: VERF-03, VERF-04, DISC-06, DISC-07

---

## VERF-03: Authorization/RBAC Verification

### Story

**As a** security engineer reviewing a web application
**I want** Uluka to verify RBAC/authorization claims against actual middleware patterns
**So that** I can confirm role-based access controls are implemented, not just documented

### Acceptance Criteria

```gherkin
Feature: Authorization/RBAC claim verification

  Scenario: Express middleware with role checking is detected
    Given a codebase with an Express route using role-checking middleware
      """
      app.get('/admin', requireRole('admin'), (req, res) => { ... })
      """
    And a claim stating "Admin routes require admin role"
    When the user runs `uluka verify`
    Then the RBAC verifier returns high confidence with supporting evidence
    And the evidence references the middleware file and line number

  Scenario: Django permission_required decorator is detected
    Given a Python codebase with Django views using @permission_required
    And a claim stating "Views enforce permission checks"
    When the user runs `uluka verify`
    Then the RBAC verifier returns supporting evidence referencing the decorator

  Scenario: Fastify preHandler with role check is detected
    Given a codebase with Fastify routes using preHandler hooks for authorization
    And a claim stating "Routes are protected by role-based access"
    When the user runs `uluka verify`
    Then the RBAC verifier returns supporting evidence

  Scenario: Flask-Login with custom role decorator is detected
    Given a Python codebase with a custom @roles_required decorator
    And a claim stating "Endpoints require specific roles"
    When the user runs `uluka verify`
    Then the RBAC verifier returns medium confidence evidence

  Scenario: No RBAC patterns found
    Given a codebase with no authorization middleware
    And a claim stating "All routes enforce role-based access"
    When the user runs `uluka verify`
    Then the RBAC verifier returns low confidence
    And the explanation states no RBAC patterns were detected

  Scenario: RBAC claim on non-security codebase
    Given a codebase with only utility functions and no routes
    And a claim stating "Access control is enforced"
    When the user runs `uluka verify`
    Then the RBAC verifier returns low confidence
    And does not crash or produce false positives
```

---

## VERF-04: Rate Limiting Verification

### Story

**As a** security engineer auditing an API
**I want** Uluka to verify rate limiting claims against actual limiter implementations
**So that** I can confirm APIs are protected against abuse

### Acceptance Criteria

```gherkin
Feature: Rate limiting claim verification

  Scenario: express-rate-limit usage is detected
    Given a codebase with express-rate-limit configured
      """
      import rateLimit from 'express-rate-limit';
      const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 });
      app.use(limiter);
      """
    And a claim stating "API endpoints are rate limited"
    When the user runs `uluka verify`
    Then the rate limiting verifier returns high confidence
    And the evidence includes the limiter configuration location

  Scenario: Bottleneck library is detected
    Given a codebase importing and using bottleneck for rate limiting
    And a claim stating "External API calls are rate limited"
    When the user runs `uluka verify`
    Then the rate limiting verifier returns supporting evidence

  Scenario: Custom rate limiter pattern is detected
    Given a codebase with a custom middleware checking request counts
      """
      const rateLimiter = (req, res, next) => {
        if (requestCount > MAX_REQUESTS) return res.status(429).json(...)
      """
    And a claim stating "Rate limiting is implemented"
    When the user runs `uluka verify`
    Then the rate limiting verifier returns medium confidence

  Scenario: No rate limiting patterns found
    Given a codebase with no rate limiting middleware or imports
    And a claim stating "All endpoints have rate limiting"
    When the user runs `uluka verify`
    Then the rate limiting verifier returns low confidence
    And the explanation states no rate limiting patterns were detected

  Scenario: Rate limiting claim is too vague
    Given any codebase
    And a claim stating "We use rate limiting"
    When the user runs `uluka verify`
    Then the rate limiting verifier returns low confidence
    And the explanation indicates the claim is too vague for specific verification
```

---

## DISC-06: OpenAPI/Swagger Claim Extraction

### Story

**As a** security engineer reviewing an API project
**I want** Uluka to extract security claims from OpenAPI/Swagger specs
**So that** I can verify documented security requirements against actual code

### Acceptance Criteria

```gherkin
Feature: OpenAPI security claim extraction

  Scenario: Security schemes are extracted as claims
    Given an OpenAPI spec file (openapi.yaml or swagger.json) in the project
    And the spec defines a securityDefinitions/components.securitySchemes with bearerAuth
    When the user runs `uluka verify`
    Then Uluka extracts a claim like "API uses Bearer token authentication"
    And the claim source is "openapi"
    And the claim references the spec file and line

  Scenario: Per-endpoint security requirements are extracted
    Given an OpenAPI spec with security requirements on specific paths
      """
      paths:
        /admin:
          get:
            security:
              - bearerAuth: []
              - adminRole: []
      """
    When the user runs `uluka verify`
    Then Uluka extracts claims for each security requirement on each path

  Scenario: Spec with no security definitions
    Given an OpenAPI spec file with no securitySchemes or security blocks
    When the user runs `uluka verify`
    Then no security claims are extracted from the spec
    And no errors are reported

  Scenario: Invalid or malformed OpenAPI spec
    Given a file named openapi.yaml with invalid YAML content
    When the user runs `uluka verify`
    Then Uluka logs a warning about the malformed spec
    And continues processing other files without crashing

  Scenario: Multiple spec files in project
    Given a project with both openapi.yaml and swagger.json
    When the user runs `uluka verify`
    Then claims are extracted from both spec files
    And claims are deduplicated if identical security schemes appear in both

  Scenario: JSON format spec is supported
    Given an OpenAPI spec in JSON format (openapi.json)
    When the user runs `uluka verify`
    Then security claims are extracted the same as from YAML format
```

---

## DISC-07: Coverage Suggestion Reporting

### Story

**As a** security engineer doing an initial assessment
**I want** to see which security-relevant code areas lack verification claims
**So that** I can prioritize where to add security documentation

### Acceptance Criteria

```gherkin
Feature: Security coverage suggestion reporting

  Scenario: Uncovered auth middleware is flagged
    Given a codebase with authentication middleware (e.g., passport.authenticate)
    And no claims exist referencing that authentication pattern
    When the user runs `uluka verify --suggest`
    Then the output includes a suggestion for the uncovered auth pattern
    And the suggestion includes the file path and line number

  Scenario: Uncovered crypto usage is flagged
    Given a codebase using bcrypt.hash but no claim about password hashing
    When the user runs `uluka verify --suggest`
    Then the output suggests adding a claim about password hashing
    And references the bcrypt usage location

  Scenario: Covered areas are not flagged
    Given a codebase with JWT authentication
    And an existing claim stating "Routes use JWT authentication"
    When the user runs `uluka verify --suggest`
    Then the JWT usage is NOT listed as a suggestion
    And the suggestion list only shows uncovered areas

  Scenario: No security patterns found
    Given a codebase with no security-relevant patterns (pure utility library)
    When the user runs `uluka verify --suggest`
    Then the output states "No uncovered security patterns found"

  Scenario: --suggest flag is not provided
    Given any codebase
    When the user runs `uluka verify` without --suggest
    Then no coverage suggestions are shown in the output

  Scenario: Suggestions work alongside normal verification
    Given a codebase with both covered and uncovered security patterns
    When the user runs `uluka verify --suggest`
    Then normal verification results appear first
    And coverage suggestions appear in a separate section after verification
```
