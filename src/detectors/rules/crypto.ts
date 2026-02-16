import type { Rule } from '../types.js';

/**
 * Cryptography weakness detection rules
 */
export const cryptoRules: Rule[] = [
  {
    id: 'CRYPTO-001',
    name: 'md5-password-hash',
    pattern: /md5\(.*password|createHash\(['\"]md5['\"]\).*password/i,
    severity: 'medium',
    category: 'crypto',
    description: 'MD5 used for password hashing',
    remediation: 'Use bcrypt, scrypt, or Argon2 for password hashing. MD5 is cryptographically broken.',
  },
  {
    id: 'CRYPTO-002',
    name: 'sha1-password-hash',
    pattern: /sha1\(.*password|createHash\(['\"]sha1['\"]\).*password/i,
    severity: 'medium',
    category: 'crypto',
    description: 'SHA1 used for password hashing',
    remediation: 'Use bcrypt, scrypt, or Argon2 for password hashing. SHA1 is vulnerable to collision attacks.',
  },
  {
    id: 'CRYPTO-003',
    name: 'weak-cipher',
    pattern: /createCipher\(['\"]des['\"]/i,
    severity: 'medium',
    category: 'crypto',
    description: 'Weak cipher (DES) detected',
    remediation: 'Use AES-256-GCM or ChaCha20-Poly1305. Avoid deprecated ciphers like DES, 3DES, RC4.',
  },
  {
    id: 'CRYPTO-004',
    name: 'insecure-random',
    pattern: /Math\.random\(\).*password|Math\.random\(\).*token|Math\.random\(\).*secret/i,
    severity: 'medium',
    category: 'crypto',
    description: 'Math.random() used for security-sensitive values',
    remediation: 'Use crypto.randomBytes() or crypto.getRandomValues() for cryptographically secure random values.',
  },
];
