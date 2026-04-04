/**
 * Run autoresearch evaluation on train or holdout split.
 *
 * Usage:
 *   npx tsx tests/real-world/run-autoresearch.ts split    # Create and save splits
 *   npx tsx tests/real-world/run-autoresearch.ts train    # Evaluate train split
 *   npx tsx tests/real-world/run-autoresearch.ts holdout  # Evaluate holdout split (ONCE only!)
 */

import { writeFileSync, readFileSync, existsSync } from "fs";
import { join } from "path";
import {
  loadLabeledVerdicts,
  splitDataset,
  evaluate,
  formatMetrics,
} from "./autoresearch-eval.js";

const RESULTS_DIR = join(import.meta.dirname, "results");
const TRAIN_FILE = join(RESULTS_DIR, "autoresearch-train.json");
const HOLDOUT_FILE = join(RESULTS_DIR, "autoresearch-holdout.json");

async function main() {
  const command = process.argv[2] || "split";

  if (command === "split") {
    console.log("Loading labeled verdicts...");
    const verdicts = loadLabeledVerdicts();
    console.log(`Loaded ${verdicts.length} verdicts`);

    const { train, holdout } = splitDataset(verdicts, 42);
    console.log(`Split: ${train.length} train, ${holdout.length} holdout`);

    // Distribution check
    for (const [label, split] of [
      ["Train", train],
      ["Holdout", holdout],
    ] as const) {
      const gt: Record<string, number> = {};
      for (const v of split) {
        gt[v.groundTruth] = (gt[v.groundTruth] || 0) + 1;
      }
      console.log(`${label} ground truth distribution:`, gt);
    }

    writeFileSync(TRAIN_FILE, JSON.stringify(train, null, 2));
    writeFileSync(HOLDOUT_FILE, JSON.stringify(holdout, null, 2));
    console.log(`Saved to ${TRAIN_FILE} and ${HOLDOUT_FILE}`);
    return;
  }

  if (command === "train" || command === "holdout") {
    const file = command === "train" ? TRAIN_FILE : HOLDOUT_FILE;
    if (!existsSync(file)) {
      console.error(`${file} not found. Run 'split' first.`);
      process.exit(1);
    }

    const split = JSON.parse(readFileSync(file, "utf-8"));
    console.log(`Evaluating ${split.length} verdicts (${command} split)...`);

    const metrics = await evaluate(split);
    console.log(formatMetrics(metrics, `${command.toUpperCase()} SPLIT`));

    // Save metrics
    const metricsFile = join(
      RESULTS_DIR,
      `autoresearch-${command}-metrics.json`,
    );
    writeFileSync(metricsFile, JSON.stringify(metrics, null, 2));
    console.log(`\nMetrics saved to ${metricsFile}`);
    return;
  }

  console.error(`Unknown command: ${command}. Use: split, train, holdout`);
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
