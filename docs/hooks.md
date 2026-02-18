# Uluka Hook Integration

Uluka integrates with Claude Code and git workflows via hook commands. All hook commands output structured JSON to stdout for programmatic consumption.

## Post-Tool-Use Hook (Claude Code)

Configure Uluka to auto-scan files after Claude Code modifies them.

### Setup

Add to your `.claude/settings.json`:

```json
{
  "hooks": {
    "post-tool-use": [
      {
        "matcher": "edit|write",
        "command": "uluka hook scan --files {{changed_files}}"
      }
    ]
  }
}
```

### Usage

Scan specific files:
```bash
uluka hook scan --files src/auth.ts src/db.ts
```

Scan entire project:
```bash
uluka hook scan .
```

With incremental caching:
```bash
uluka hook scan --incremental --files src/auth.ts
```

## Pre-Commit Hook (Git)

Block commits that contain critical security findings.

### Setup

Create `.git/hooks/pre-commit`:

```bash
#!/bin/sh
uluka hook pre-commit
```

Make it executable:
```bash
chmod +x .git/hooks/pre-commit
```

### Behavior

- **Exit 0**: No critical findings — commit proceeds
- **Exit 1**: Critical findings found — commit blocked
- **Bypass**: Use `git commit --no-verify` or `uluka hook pre-commit --force`

## On-Demand Verification

Trigger a full scan at any time:

```bash
# Full project scan with JSON output
uluka hook scan .

# Scan specific files
uluka hook scan --files src/routes.ts src/middleware.ts

# With incremental mode
uluka hook scan --incremental .
```

## Output Format

All hook commands output JSON to stdout:

```json
{
  "summary": {
    "filesScanned": 3,
    "findingsCount": 1,
    "criticalCount": 0,
    "highCount": 1,
    "mediumCount": 0,
    "lowCount": 0
  },
  "findings": [
    {
      "ruleId": "DETC-01",
      "ruleName": "hardcoded-aws-key",
      "severity": "critical",
      "category": "secrets",
      "file": "src/config.ts",
      "line": 5,
      "column": 14,
      "description": "Hardcoded AWS access key detected",
      "remediation": "Move to environment variable or secrets manager"
    }
  ],
  "warnings": []
}
```

Human-readable messages go to stderr.

## Troubleshooting

### Hook not firing
- Verify the hook command path is correct: `which uluka`
- Check Claude Code settings.json syntax is valid JSON
- Ensure Uluka is installed globally or in your PATH

### JSON parse errors
- Hook output goes to stdout only. Status messages go to stderr.
- If you see ANSI color codes, you may be capturing stderr. Only capture stdout.

### Permission denied
- For git pre-commit hook: `chmod +x .git/hooks/pre-commit`
- For global install: ensure `npx uluka` or the global binary is accessible

### Pre-commit hook too slow
- Use `uluka hook pre-commit` with `--incremental` (coming soon)
- Or run `uluka hook scan --incremental --files` with only staged files
