import { describe, it, expect } from "vitest";
import {
  CRYPTO_LIBRARY_REGISTRY,
  WEAK_ALGORITHMS,
  findLibrariesByImport,
  findLibrariesByAlgorithm,
  findWeakAlgorithm,
} from "../crypto-registry.js";

describe("CryptoRegistry", () => {
  describe("CRYPTO_LIBRARY_REGISTRY", () => {
    it("should contain all target libraries from Phase 21", () => {
      const names = CRYPTO_LIBRARY_REGISTRY.map((l) => l.name);
      expect(names).toContain("vodozemac");
      expect(names).toContain("libsodium");
      expect(names).toContain("noble-curves");
      expect(names).toContain("tweetnacl");
      expect(names).toContain("Web Crypto API");
      expect(names).toContain("PyCryptodome");
    });

    it("should have non-empty import patterns and algorithms for every entry", () => {
      for (const lib of CRYPTO_LIBRARY_REGISTRY) {
        expect(lib.importPatterns.length).toBeGreaterThan(0);
        expect(lib.algorithms.length).toBeGreaterThan(0);
        expect(lib.properties.length).toBeGreaterThan(0);
      }
    });
  });

  describe("findLibrariesByImport", () => {
    it("should find vodozemac by import", () => {
      const libs = findLibrariesByImport("vodozemac");
      expect(libs).toHaveLength(1);
      expect(libs[0].name).toBe("vodozemac");
    });

    it("should find libsodium-wrappers", () => {
      const libs = findLibrariesByImport("libsodium-wrappers");
      expect(libs).toHaveLength(1);
      expect(libs[0].name).toBe("libsodium");
    });

    it("should find @noble/curves", () => {
      const libs = findLibrariesByImport("@noble/curves");
      expect(libs).toHaveLength(1);
      expect(libs[0].name).toBe("noble-curves");
    });

    it("should find PyCryptodome via Crypto", () => {
      const libs = findLibrariesByImport("Crypto.Cipher");
      expect(libs.some((l) => l.name === "PyCryptodome")).toBe(true);
    });

    it("should return empty for unknown imports", () => {
      expect(findLibrariesByImport("express")).toHaveLength(0);
    });

    it("should find Node.js crypto", () => {
      const libs = findLibrariesByImport("node:crypto");
      expect(libs.some((l) => l.name === "Node.js crypto")).toBe(true);
    });
  });

  describe("findLibrariesByAlgorithm", () => {
    it("should find libraries providing ed25519", () => {
      const libs = findLibrariesByAlgorithm("ed25519");
      const names = libs.map((l) => l.name);
      expect(names).toContain("libsodium");
      expect(names).toContain("noble-curves");
      expect(names).toContain("tweetnacl");
    });

    it("should be case-insensitive", () => {
      const libs = findLibrariesByAlgorithm("AES");
      expect(libs.length).toBeGreaterThan(0);
    });
  });

  describe("WEAK_ALGORITHMS", () => {
    it("should flag MD5", () => {
      const weak = findWeakAlgorithm("md5");
      expect(weak).toBeDefined();
      expect(weak!.name).toBe("MD5");
    });

    it("should flag SHA-1", () => {
      expect(findWeakAlgorithm("sha1")).toBeDefined();
      expect(findWeakAlgorithm("sha-1")).toBeDefined();
    });

    it("should flag DES but not 3DES", () => {
      expect(findWeakAlgorithm("des")).toBeDefined();
      expect(findWeakAlgorithm("des-ede3")).toBeUndefined();
    });

    it("should flag RC4", () => {
      expect(findWeakAlgorithm("rc4")).toBeDefined();
    });

    it("should not flag strong algorithms", () => {
      expect(findWeakAlgorithm("aes-256-gcm")).toBeUndefined();
      expect(findWeakAlgorithm("sha256")).toBeUndefined();
    });

    it("should have 4 weak algorithms", () => {
      expect(WEAK_ALGORITHMS).toHaveLength(4);
    });
  });
});
