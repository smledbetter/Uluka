import type { Rule } from '../types.js';

/**
 * Secret detection rules based on industry patterns
 * Sources: secrets-patterns-db, OWASP guidelines
 */
export const secretRules: Rule[] = [
  {
    id: 'SEC-001',
    name: 'hardcoded-aws-access-key',
    pattern: /(?<![A-Z0-9])[A-Z0-9]{20}(?![A-Z0-9])/,
    severity: 'critical',
    category: 'secrets',
    description: 'AWS Access Key ID detected in code',
    remediation: 'Use AWS IAM roles or environment variables via AWS SDK credential chain. Never commit access keys.',
  },
  {
    id: 'SEC-002',
    name: 'hardcoded-aws-secret-key',
    pattern: /(?<![A-Za-z0-9/+=])[A-Za-z0-9/+=]{40}(?![A-Za-z0-9/+=])/,
    severity: 'critical',
    category: 'secrets',
    description: 'AWS Secret Access Key detected in code',
    remediation: 'Use AWS Secrets Manager or environment variables. Rotate compromised keys immediately.',
  },
  {
    id: 'SEC-003',
    name: 'private-key-detected',
    pattern: /-----BEGIN (RSA|EC|DSA|OPENSSH|PGP) PRIVATE KEY-----/,
    severity: 'critical',
    category: 'secrets',
    description: 'Private key header detected in code',
    remediation: 'Store private keys in secure key management systems (AWS KMS, HashiCorp Vault). Use certificate managers.',
  },
  {
    id: 'SEC-004',
    name: 'generic-api-key',
    pattern: /api[_-]?key\s*[:=]\s*['\"][a-zA-Z0-9_-]{20,}['\"]/i,
    severity: 'critical',
    category: 'secrets',
    description: 'Generic API key assignment detected',
    remediation: 'Use environment variables (process.env.API_KEY) or secret management service. Never hardcode API keys.',
  },
  {
    id: 'SEC-005',
    name: 'slack-token',
    pattern: /xox[pboa]-[0-9]{12}-[0-9]{12}-[0-9]{12}-[a-z0-9]{32}/,
    severity: 'critical',
    category: 'secrets',
    description: 'Slack API token detected',
    remediation: 'Revoke token immediately at api.slack.com. Use OAuth flow or environment variables.',
  },
  {
    id: 'SEC-006',
    name: 'github-token',
    pattern: /gh[pousr]_[A-Za-z0-9_]{36,}/,
    severity: 'critical',
    category: 'secrets',
    description: 'GitHub personal access token detected',
    remediation: 'Revoke token at github.com/settings/tokens. Use GitHub Actions secrets or credential helpers.',
  },
  {
    id: 'SEC-007',
    name: 'generic-secret',
    pattern: /secret['\"]?\s*[:=]\s*['\"][a-zA-Z0-9_-]{16,}['\"]/i,
    severity: 'critical',
    category: 'secrets',
    description: 'Generic secret variable assignment detected',
    remediation: 'Use environment variables or secret management. Ensure secrets are not committed to version control.',
  },
];
