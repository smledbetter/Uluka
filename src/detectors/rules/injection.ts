import type { Rule } from '../types.js';

/**
 * Injection vulnerability detection rules
 */
export const injectionRules: Rule[] = [
  {
    id: 'INJ-001',
    name: 'sql-injection-candidate',
    pattern: /query\(.*\+.*\)|execute\(.*\$\{.*\}\)|createQuery\(.*\+|db\.raw\(.*\+/,
    severity: 'high',
    category: 'injection',
    description: 'Potential SQL injection via string concatenation',
    remediation: 'Use parameterized queries or prepared statements. Never concatenate user input into SQL.',
  },
  {
    id: 'INJ-002',
    name: 'command-injection',
    pattern: /exec\(.*\$\{.*\}|spawn\(.*\+|system\(.*\+/,
    severity: 'high',
    category: 'injection',
    description: 'Potential command injection via dynamic command construction',
    remediation: 'Avoid dynamic command construction. Use argument arrays and validate all inputs. Consider safer alternatives.',
  },
  {
    id: 'INJ-003',
    name: 'xss-candidate',
    pattern: /innerHTML\s*=(?!.*DOMPurify|.*sanitize)/,
    severity: 'high',
    category: 'injection',
    description: 'Direct innerHTML assignment without sanitization',
    remediation: 'Use DOMPurify or similar sanitization library. Prefer textContent for plain text.',
  },
  {
    id: 'INJ-004',
    name: 'path-traversal',
    pattern: /readFile\(.*\+|readFileSync\(.*\$\{|fs\.(read|write).*\+/,
    severity: 'high',
    category: 'injection',
    description: 'Potential path traversal via dynamic file paths',
    remediation: 'Validate and sanitize file paths. Use path.join() and check for path traversal patterns (..).',
  },
  {
    id: 'INJ-005',
    name: 'ldap-injection',
    pattern: /search\(.*\+.*\)|searchEntries\(.*\$\{/,
    severity: 'high',
    category: 'injection',
    description: 'Potential LDAP injection via string concatenation',
    remediation: 'Use parameterized LDAP queries. Escape special characters in user input.',
  },
];
