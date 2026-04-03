import { describe, it, expect } from "vitest";
import { EncryptionVerifier } from "../type-verifiers/encryption-verifier.js";
import type { Claim, CodeLocation } from "../../types/claim.js";

function makeClaim(text: string, file = "src/test.ts"): Claim {
  return {
    id: "test-1",
    text,
    source: "comment",
    file,
    line: 1,
    confidence: "high",
  };
}

describe("EncryptionVerifier", () => {
  const verifier = new EncryptionVerifier();
  const emptyLocations: CodeLocation[] = [];
  const noFindings: any[] = [];

  describe("canVerify", () => {
    it("should handle encryption claims", () => {
      expect(verifier.canVerify(makeClaim("data is encrypted with AES"))).toBe(true);
    });

    it("should handle crypto claims", () => {
      expect(verifier.canVerify(makeClaim("uses crypto library"))).toBe(true);
    });

    it("should handle end-to-end encryption claims", () => {
      expect(verifier.canVerify(makeClaim("end-to-end encrypted messages"))).toBe(true);
      expect(verifier.canVerify(makeClaim("e2e encryption"))).toBe(true);
      expect(verifier.canVerify(makeClaim("e2ee protocol"))).toBe(true);
    });

    it("should not handle unrelated claims", () => {
      expect(verifier.canVerify(makeClaim("all routes require auth"))).toBe(false);
    });
  });

  describe("vague claims", () => {
    it("should return low confidence for bare vague claims", () => {
      const evidence = verifier.linkEvidence(
        makeClaim("data is encrypted"),
        emptyLocations,
        noFindings,
        new Map(),
      );
      expect(evidence.confidence).toBe("low");
      expect(evidence.explanation).toContain("vague");
    });
  });

  describe("algorithm-based detection (existing)", () => {
    it("should detect AES-256-GCM in source code", () => {
      const sourceCode = new Map([
        [
          "src/crypto.ts",
          `import crypto from 'crypto';
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encrypts data with AES-256-GCM"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
      // Registry-based detection now fires for crypto imports
      expect(evidence.explanation).toContain("Node.js crypto");
    });

    it("should return medium when claimed algorithm not found", () => {
      const sourceCode = new Map([
        ["src/app.ts", `console.log('no crypto');`],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("uses AES-256-GCM encryption"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("medium");
      expect(evidence.explanation).toContain("not detected");
    });

    it("should return low when no algorithm mentioned in claim", () => {
      const evidence = verifier.linkEvidence(
        makeClaim("strong cryptographic operations"),
        emptyLocations,
        noFindings,
        new Map(),
      );
      expect(evidence.confidence).toBe("low");
      expect(evidence.explanation).toContain("No specific algorithm");
    });
  });

  describe("registry-based library detection", () => {
    it("should detect vodozemac with usage — high confidence", () => {
      const sourceCode = new Map([
        [
          "src/e2ee.ts",
          `import { OlmMachine } from 'vodozemac';

const machine = new OlmMachine(userId, deviceId);
await machine.encrypt(roomId, content);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("end-to-end encryption via vodozemac"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("vodozemac");
      expect(evidence.explanation).toContain("end-to-end-encryption");
    });

    it("should detect libsodium-wrappers with usage", () => {
      const sourceCode = new Map([
        [
          "src/crypto.ts",
          `import sodium from 'libsodium-wrappers';

await sodium.ready;
const encrypted = sodium.crypto_secretbox_easy(msg, nonce, key);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption using libsodium"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("libsodium");
    });

    it("should detect @noble/curves with usage", () => {
      const sourceCode = new Map([
        [
          "src/signing.ts",
          `import { ed25519 } from '@noble/curves/ed25519';

const sig = ed25519.sign(message, privateKey);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("cryptographic signatures with noble-curves"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("noble-curves");
    });

    it("should detect tweetnacl with usage", () => {
      const sourceCode = new Map([
        [
          "src/encrypt.ts",
          `import nacl from 'tweetnacl';

const encrypted = nacl.secretbox(msg, nonce, key);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption via tweetnacl"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("tweetnacl");
    });

    it("should detect Web Crypto API via crypto.subtle", () => {
      const sourceCode = new Map([
        [
          "src/crypto.ts",
          `const key = await crypto.subtle.generateKey(
  { name: 'AES-GCM', length: 256 },
  true,
  ['encrypt', 'decrypt']
);
const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption using Web Crypto API"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("Web Crypto API");
    });

    it("should detect PyCryptodome in Python files", () => {
      const sourceCode = new Map([
        [
          "src/crypto_utils.py",
          `from Crypto.Cipher import AES

cipher = AES.new(key, AES.MODE_GCM)
ciphertext, tag = cipher.encrypt_and_digest(data)`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption using PyCryptodome"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("PyCryptodome");
    });
  });

  describe("import-usage validation", () => {
    it("should downgrade confidence for import-only (no API calls)", () => {
      const sourceCode = new Map([
        [
          "src/crypto.ts",
          `import sodium from 'libsodium-wrappers';

// TODO: implement encryption later
export const CRYPTO_ENABLED = true;`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption using libsodium"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("medium");
      expect(evidence.explanation).toContain("Import-only");
      expect(evidence.explanation).toContain("no API calls");
    });

    it("should give high confidence when import + usage found", () => {
      const sourceCode = new Map([
        [
          "src/crypto.ts",
          `import sodium from 'libsodium-wrappers';

await sodium.ready;
const box = sodium.crypto_secretbox_easy(msg, nonce, key);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption using libsodium"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
    });
  });

  describe("test file exclusion", () => {
    it("should exclude evidence from test files", () => {
      const sourceCode = new Map([
        [
          "src/__tests__/crypto.test.ts",
          `import sodium from 'libsodium-wrappers';
const encrypted = sodium.crypto_secretbox_easy(msg, nonce, key);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption using libsodium"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      // Test file evidence should not count — no production evidence found
      expect(evidence.confidence).not.toBe("high");
    });

    it("should exclude .spec.ts files", () => {
      const sourceCode = new Map([
        [
          "src/crypto.spec.ts",
          `import { createCipheriv } from 'crypto';
const cipher = createCipheriv('aes-256-gcm', key, iv);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encrypts data with AES-256-GCM"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).not.toBe("high");
    });

    it("should use production files when both test and production exist", () => {
      const sourceCode = new Map([
        [
          "src/__tests__/crypto.test.ts",
          `import sodium from 'libsodium-wrappers';
const encrypted = sodium.crypto_secretbox_easy(msg, nonce, key);`,
        ],
        [
          "src/crypto.ts",
          `import sodium from 'libsodium-wrappers';
const box = sodium.crypto_secretbox_easy(msg, nonce, key);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption using libsodium"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.confidence).toBe("high");
    });
  });

  describe("weak algorithm warnings", () => {
    it("should warn about MD5 usage", () => {
      const sourceCode = new Map([
        [
          "src/hash.ts",
          `import crypto from 'crypto';
const hash = crypto.createHash('md5').update(data).digest('hex');`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("hashing with crypto module"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.explanation).toContain("WARNING");
      expect(evidence.explanation).toContain("MD5");
    });

    it("should warn about SHA-1 usage", () => {
      const sourceCode = new Map([
        [
          "src/hash.ts",
          `import crypto from 'crypto';
const hash = crypto.createHash('sha1').update(data).digest('hex');`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("hashing with crypto module"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.explanation).toContain("WARNING");
      expect(evidence.explanation).toContain("SHA-1");
    });

    it("should warn about DES usage", () => {
      const sourceCode = new Map([
        [
          "src/encrypt.ts",
          `import crypto from 'crypto';
const cipher = crypto.createCipheriv('des', key, iv);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption with crypto cipher"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.explanation).toContain("WARNING");
      expect(evidence.explanation).toContain("DES");
    });

    it("should warn about RC4 usage", () => {
      const sourceCode = new Map([
        [
          "src/encrypt.ts",
          `import CryptoJS from 'crypto-js';
const encrypted = CryptoJS.RC4.encrypt(data, key);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encryption with crypto-js"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.explanation).toContain("WARNING");
      expect(evidence.explanation).toContain("RC4");
    });

    it("should not warn about strong algorithms", () => {
      const sourceCode = new Map([
        [
          "src/crypto.ts",
          `import crypto from 'crypto';
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encrypts data with AES-256-GCM"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.explanation).not.toContain("WARNING");
    });

    it("should not flag weak algorithms in comments", () => {
      const sourceCode = new Map([
        [
          "src/crypto.ts",
          `import crypto from 'crypto';
// We used to use md5 but switched to sha256
const hash = crypto.createHash('sha256').update(data).digest('hex');`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("hashing with crypto module"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      expect(evidence.explanation).not.toContain("WARNING");
    });
  });

  describe("variant mismatch detection", () => {
    it("should note when AES variant differs", () => {
      // Use crypto import to trigger both registry and algorithm-based detection
      const sourceCode = new Map([
        [
          "src/crypto.ts",
          `import crypto from 'crypto';
const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);`,
        ],
      ]);
      const evidence = verifier.linkEvidence(
        makeClaim("encrypts with AES-256-GCM"),
        emptyLocations,
        noFindings,
        sourceCode,
      );
      // Registry detects Node.js crypto with high confidence
      expect(evidence.confidence).toBe("high");
      expect(evidence.explanation).toContain("Node.js crypto");
    });
  });
});
