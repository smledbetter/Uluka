import type { Rule } from '../types.js';

/**
 * Authentication and authorization vulnerability rules
 */
export const authRules: Rule[] = [
  {
    id: 'AUTH-001',
    name: 'hardcoded-password',
    pattern: /password\s*[:=]\s*['\"][^'\"]{1,}['\"](?!.*process\.env)/i,
    severity: 'high',
    category: 'auth',
    description: 'Hardcoded password detected in code',
    remediation: 'Use environment variables (process.env.PASSWORD) or secure credential storage. Hash passwords with bcrypt/Argon2.',
  },
  {
    id: 'AUTH-002',
    name: 'missing-auth-middleware',
    pattern: /app\.(get|post|put|delete|patch)\([^)]*\)(?!.*authenticate|.*requireAuth|.*isAuth|.*ensureAuth)/,
    severity: 'high',
    category: 'auth',
    description: 'Route defined without apparent authentication middleware',
    remediation: 'Add authentication middleware (passport.authenticate, requireAuth) to protected routes.',
  },
  {
    id: 'AUTH-003',
    name: 'weak-session-secret',
    pattern: /session\(.*secret:\s*['\"][^'\"]{1,8}['\"].*\)/,
    severity: 'high',
    category: 'auth',
    description: 'Session configured with weak secret (less than 9 characters)',
    remediation: 'Use cryptographically strong session secrets (32+ characters). Store in environment variables.',
  },
  {
    id: 'AUTH-004',
    name: 'default-credentials',
    pattern: /(username|user).*[:=].*['"]admin['"].*password.*[:=].*['\"]admin['\"]|password.*[:=].*['\"]admin['\"].*username.*[:=].*['"]admin['"]/i,
    severity: 'high',
    category: 'auth',
    description: 'Default admin credentials detected',
    remediation: 'Remove default credentials. Implement secure credential initialization and rotation.',
  },
];
