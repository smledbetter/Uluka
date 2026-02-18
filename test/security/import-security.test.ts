import { describe, it, expect } from "vitest";
import { resolve } from "path";
import {
  SarifImporter,
  SarifImportError,
} from "../../src/importers/sarif-importer.js";

const PROJECT_ROOT = resolve(__dirname, "../..");

describe("SARIF Import Security", () => {
  const importer = new SarifImporter(PROJECT_ROOT);

  const makeTraversalSarif = (uri: string) =>
    JSON.stringify({
      version: "2.1.0",
      runs: [
        {
          tool: { driver: { name: "Tool" } },
          results: [
            {
              ruleId: "test",
              message: { text: "test" },
              locations: [
                {
                  physicalLocation: {
                    artifactLocation: { uri },
                    region: { startLine: 1 },
                  },
                },
              ],
            },
          ],
        },
      ],
    });

  describe("path traversal prevention", () => {
    it("should block ../etc/passwd", () => {
      expect(() =>
        importer.importFromString(makeTraversalSarif("../../../etc/passwd")),
      ).toThrow(SarifImportError);
    });

    it("should block %2e%2e%2f encoded traversal", () => {
      expect(() =>
        importer.importFromString(
          makeTraversalSarif("%2e%2e%2f%2e%2e%2f%2e%2e%2fetc%2fpasswd"),
        ),
      ).toThrow(SarifImportError);
    });

    it("should block absolute path outside project", () => {
      expect(() =>
        importer.importFromString(makeTraversalSarif("/etc/passwd")),
      ).toThrow(SarifImportError);
    });

    it("should block mixed encoding traversal", () => {
      expect(() =>
        importer.importFromString(
          makeTraversalSarif("..%2f..%2f..%2fetc/passwd"),
        ),
      ).toThrow(SarifImportError);
    });

    it("should block double-encoded traversal", () => {
      expect(() =>
        importer.importFromString(
          makeTraversalSarif("%252e%252e%252f%252e%252e%252fetc%252fpasswd"),
        ),
      ).toThrow(SarifImportError);
    });
  });

  describe("schema validation", () => {
    it("should reject non-2.1.0 version", () => {
      const sarif = JSON.stringify({
        version: "2.0.0",
        runs: [{ tool: { driver: { name: "x" } }, results: [] }],
      });
      expect(() => importer.importFromString(sarif)).toThrow(SarifImportError);
    });

    it("should reject invalid JSON", () => {
      expect(() => importer.importFromString("not json")).toThrow(
        SarifImportError,
      );
    });

    it("should reject empty runs", () => {
      const sarif = JSON.stringify({ version: "2.1.0", runs: [] });
      expect(() => importer.importFromString(sarif)).toThrow(SarifImportError);
    });
  });

  describe("error codes", () => {
    it("should use INVALID_JSON code", () => {
      try {
        importer.importFromString("{invalid");
      } catch (e) {
        expect((e as SarifImportError).code).toBe("INVALID_JSON");
      }
    });

    it("should use VALIDATION_FAILED code", () => {
      try {
        importer.importFromString(JSON.stringify({ version: "1.0" }));
      } catch (e) {
        expect((e as SarifImportError).code).toBe("VALIDATION_FAILED");
      }
    });

    it("should use PATH_TRAVERSAL code", () => {
      try {
        importer.importFromString(makeTraversalSarif("../../../etc/passwd"));
      } catch (e) {
        expect((e as SarifImportError).code).toBe("PATH_TRAVERSAL");
      }
    });
  });
});
