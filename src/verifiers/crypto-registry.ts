/**
 * Crypto Library Knowledge Base
 *
 * Structured registry mapping crypto libraries to their import patterns,
 * algorithms, and verifiable security properties. Used by EncryptionVerifier
 * to detect crypto usage beyond Node.js `crypto` module.
 */

export interface CryptoLibrary {
  /** Human-readable library name */
  name: string;
  /** Import/require patterns that indicate this library */
  importPatterns: string[];
  /** Algorithms/protocols provided by this library */
  algorithms: string[];
  /** Security properties this library provides when used correctly */
  properties: SecurityProperty[];
}

export type SecurityProperty =
  | "confidentiality"
  | "integrity"
  | "authenticated-encryption"
  | "end-to-end-encryption"
  | "forward-secrecy"
  | "key-exchange"
  | "digital-signatures"
  | "password-hashing";

export interface WeakAlgorithm {
  name: string;
  pattern: RegExp;
  reason: string;
}

/**
 * Algorithms considered insecure — usage should produce warnings
 * even when encryption claims technically verify.
 */
export const WEAK_ALGORITHMS: WeakAlgorithm[] = [
  { name: "MD5", pattern: /\bmd5\b/i, reason: "MD5 is cryptographically broken — vulnerable to collision attacks" },
  { name: "SHA-1", pattern: /\bsha-?1\b/i, reason: "SHA-1 is deprecated — practical collision attacks exist since 2017" },
  { name: "DES", pattern: /\bdes\b(?!-ede|-ede3)/i, reason: "DES uses 56-bit keys — trivially brute-forceable" },
  { name: "RC4", pattern: /\brc4\b/i, reason: "RC4 has known biases — prohibited by RFC 7465" },
];

/**
 * Registry of crypto libraries with their import patterns, algorithms,
 * and security properties.
 */
export const CRYPTO_LIBRARY_REGISTRY: CryptoLibrary[] = [
  // --- WASM / native crypto ---
  {
    name: "vodozemac",
    importPatterns: ["vodozemac", "@matrix-org/vodozemac"],
    algorithms: ["curve25519", "megolm", "olm", "ed25519"],
    properties: ["end-to-end-encryption", "forward-secrecy", "key-exchange"],
  },
  {
    name: "libsodium",
    importPatterns: ["libsodium-wrappers", "libsodium", "sodium-native", "sodium-plus"],
    algorithms: ["xchacha20-poly1305", "ed25519", "x25519", "argon2id", "blake2b"],
    properties: ["authenticated-encryption", "confidentiality", "integrity", "digital-signatures", "password-hashing"],
  },

  // --- Modern JS crypto ---
  {
    name: "noble-curves",
    importPatterns: ["@noble/curves", "@noble/ed25519", "@noble/secp256k1"],
    algorithms: ["ed25519", "secp256k1", "p256", "p384", "ristretto255"],
    properties: ["digital-signatures", "key-exchange"],
  },
  {
    name: "tweetnacl",
    importPatterns: ["tweetnacl", "tweetnacl-util"],
    algorithms: ["xsalsa20-poly1305", "ed25519", "curve25519"],
    properties: ["authenticated-encryption", "confidentiality", "integrity", "digital-signatures"],
  },
  {
    name: "Web Crypto API",
    importPatterns: ["crypto.subtle", "webcrypto", "globalThis.crypto"],
    algorithms: ["aes-gcm", "aes-cbc", "rsa-oaep", "ecdsa", "ecdh", "hkdf", "pbkdf2"],
    properties: ["confidentiality", "integrity", "authenticated-encryption", "digital-signatures", "key-exchange"],
  },

  // --- Python crypto ---
  {
    name: "PyCryptodome",
    importPatterns: ["Crypto", "Cryptodome", "Crypto.Cipher", "Crypto.Hash", "Crypto.PublicKey", "Cryptodome.Cipher"],
    algorithms: ["aes", "rsa", "chacha20-poly1305", "ecc", "sha256", "sha3"],
    properties: ["confidentiality", "integrity", "authenticated-encryption", "digital-signatures"],
  },
  {
    name: "cryptography (Python)",
    importPatterns: ["cryptography", "cryptography.fernet", "cryptography.hazmat"],
    algorithms: ["aes", "rsa", "ed25519", "x25519", "chacha20-poly1305", "fernet"],
    properties: ["confidentiality", "integrity", "authenticated-encryption", "digital-signatures", "key-exchange"],
  },
  {
    name: "PyNaCl",
    importPatterns: ["nacl", "nacl.secret", "nacl.public", "nacl.signing"],
    algorithms: ["xsalsa20-poly1305", "ed25519", "curve25519"],
    properties: ["authenticated-encryption", "confidentiality", "digital-signatures"],
  },

  // --- Node.js built-in ---
  {
    name: "Node.js crypto",
    importPatterns: ["crypto", "node:crypto"],
    algorithms: ["aes", "rsa", "chacha20", "pbkdf2", "scrypt", "sha256", "sha512"],
    properties: ["confidentiality", "integrity", "password-hashing", "digital-signatures"],
  },

  // --- Popular JS libraries ---
  {
    name: "jose",
    importPatterns: ["jose"],
    algorithms: ["rsa", "ecdsa", "eddsa", "aes-gcm", "aes-kw"],
    properties: ["confidentiality", "integrity", "digital-signatures"],
  },
  {
    name: "crypto-js",
    importPatterns: ["crypto-js"],
    algorithms: ["aes", "des", "tripledes", "rc4", "md5", "sha1", "sha256"],
    properties: ["confidentiality"],
  },
  {
    name: "bcrypt",
    importPatterns: ["bcrypt", "bcryptjs"],
    algorithms: ["bcrypt"],
    properties: ["password-hashing"],
  },
  {
    name: "argon2",
    importPatterns: ["argon2"],
    algorithms: ["argon2"],
    properties: ["password-hashing"],
  },
];

/**
 * Find registry entries matching an import specifier.
 */
export function findLibrariesByImport(importSpecifier: string): CryptoLibrary[] {
  return CRYPTO_LIBRARY_REGISTRY.filter((lib) =>
    lib.importPatterns.some((pattern) => importSpecifier.includes(pattern)),
  );
}

/**
 * Find registry entries that provide a given algorithm.
 */
export function findLibrariesByAlgorithm(algorithm: string): CryptoLibrary[] {
  const lower = algorithm.toLowerCase();
  return CRYPTO_LIBRARY_REGISTRY.filter((lib) =>
    lib.algorithms.some((algo) => algo.toLowerCase() === lower),
  );
}

/**
 * Check if an algorithm name matches any weak algorithm pattern.
 */
export function findWeakAlgorithm(algorithmOrContent: string): WeakAlgorithm | undefined {
  return WEAK_ALGORITHMS.find((weak) => weak.pattern.test(algorithmOrContent));
}
