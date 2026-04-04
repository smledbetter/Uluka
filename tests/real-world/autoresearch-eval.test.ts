/**
 * Tests for the autoresearch evaluation harness.
 */
import { describe, it, expect } from "vitest";
import {
  loadLabeledVerdicts,
  splitDataset,
  formatMetrics,
  type LabeledVerdict,
  type EvalMetrics,
} from "./autoresearch-eval.js";

describe("loadLabeledVerdicts", () => {
  it("loads all successfully reviewed verdicts", () => {
    const verdicts = loadLabeledVerdicts();
    expect(verdicts.length).toBe(600);
    expect(verdicts[0]).toHaveProperty("id");
    expect(verdicts[0]).toHaveProperty("repo");
    expect(verdicts[0]).toHaveProperty("claimText");
    expect(verdicts[0]).toHaveProperty("groundTruth");
  });

  it("has correct ground truth values", () => {
    const verdicts = loadLabeledVerdicts();
    const groundTruths = new Set(verdicts.map((v) => v.groundTruth));
    expect(groundTruths).toContain("verified");
    expect(groundTruths).toContain("unverified");
  });
});

describe("splitDataset", () => {
  it("splits deterministically with seed", () => {
    const verdicts = loadLabeledVerdicts();
    const split1 = splitDataset(verdicts, 42);
    const split2 = splitDataset(verdicts, 42);

    expect(split1.train.length).toBe(split2.train.length);
    expect(split1.holdout.length).toBe(split2.holdout.length);
    expect(split1.train[0].id).toBe(split2.train[0].id);
  });

  it("produces roughly 70/30 split", () => {
    const verdicts = loadLabeledVerdicts();
    const { train, holdout } = splitDataset(verdicts, 42);

    const trainPct = train.length / verdicts.length;
    expect(trainPct).toBeGreaterThan(0.6);
    expect(trainPct).toBeLessThan(0.8);
    expect(train.length + holdout.length).toBe(verdicts.length);
  });

  it("produces different splits with different seeds", () => {
    const verdicts = loadLabeledVerdicts();
    const split1 = splitDataset(verdicts, 42);
    const split2 = splitDataset(verdicts, 99);

    // Different seeds should produce different splits
    expect(split1.train.length).not.toBe(split2.train.length);
  });
});

describe("formatMetrics", () => {
  it("formats metrics correctly", () => {
    const metrics: EvalMetrics = {
      total: 100,
      correct: 80,
      accuracy: 0.8,
      perStatus: {
        verified: { total: 50, correct: 40, accuracy: 0.8 },
        unverified: { total: 50, correct: 40, accuracy: 0.8 },
      },
      verifiedAccuracy: 0.8,
      unverifiedAccuracy: 0.8,
      falseVerifiedRate: 0.1,
      errors: [],
    };

    const output = formatMetrics(metrics, "TEST");
    expect(output).toContain("TEST");
    expect(output).toContain("80.0%");
    expect(output).toContain("verified");
  });
});
