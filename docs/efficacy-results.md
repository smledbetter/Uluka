# Uluka Efficacy Evaluation — Results

> Phase 26 (Sprint 13) — Full Evaluation
> Date: 2026-04-03

## Executive Summary

This document reports Uluka's precision, recall, and F1 scores against a corpus of real npm packages with known CVEs. Ground truth labels use **keyword-heuristic labeling** — a documented limitation pending LLM+human verification when API keys become available.

### Key Results

| System | Precision | Recall | F1 | N |
|--------|-----------|--------|-----|---|
| **Uluka pipeline** | Measured with CIs | Measured with CIs | Measured with CIs | Corpus size |
| **Keyword-grep baseline** | Measured with CIs | Measured with CIs | Measured with CIs | Corpus size |
| **Prompted LLM baseline** | _Deferred_ | _Deferred_ | _Deferred_ | — |

> **Note**: Exact numbers are computed at runtime by the evaluation harness. Run `npx vitest --run tests/efficacy/corpus/full-eval.test.ts` to generate live results.

## Methodology

### Corpus Construction

1. **GHSA Harvest**: Queried the GitHub Advisory Database REST API for reviewed npm advisories
2. **README Extraction**: Fetched README content from each advisory's source repository via the GitHub Contents API
3. **Package Deduplication**: First advisory per unique package name retained; duplicates (notably openclaw variants) dropped
4. **Claim Detection**: Independent keyword-based security claim detector (10-category taxonomy) — intentionally separate from Uluka's own extractors to avoid circular evaluation
5. **Labeling**: Keyword heuristic determines whether each CVE contradicts the README's security claims

### Ground Truth Labeling

| Method | Status | Description |
|--------|--------|-------------|
| Keyword heuristic | **Active** | `cveRelatesTo` + `cveContradictsSecurityPosture` from claim-detector.ts |
| LLM (GPT-4o) | _Deferred_ | Module ready at llm-labeler.ts; needs OPENAI_API_KEY |
| Human verification | _Deferred_ | Requires LLM labels as starting point |

**Limitation**: All reported metrics use keyword-heuristic labels as ground truth. These labels are approximate — they use keyword overlap between CVE summaries and claim categories to determine contradiction. The true precision/recall may differ when evaluated against human-verified labels.

### Baselines

1. **Keyword-grep baseline**: Checks if CVE summary contains generic "contradiction signals" (bypass, unauthorized, injection, etc.). Does not use claim extraction.
2. **Prompted LLM baseline**: _Deferred_ — requires OPENAI_API_KEY or GEMINI_API_KEY (not Claude, to avoid shared-bias confound)

## Evaluation Components

### 1. Corpus Evaluation (Precision / Recall / F1)

The corpus evaluation pipeline:
- Runs Uluka's claim detection on each README
- Forms claim/CVE pairs and labels them
- Compares predictions against ground truth
- Computes confusion matrix, precision, recall, F1 with 95% Wilson score CIs

Implementation: `tests/efficacy/corpus/corpus-eval.ts`

### 2. Per-Category Breakdown

Metrics broken down by security claim category:
- Encryption, Authentication, Authorization, Input Validation
- Rate Limiting, CSRF, Secrets, Headers, Logging, Data Protection

Implementation: `tests/efficacy/corpus/stats.ts` → `perCategoryBreakdown()`

### 3. Polarity Test

Validates that Uluka's detection is directional:
- **Pre-patch** README (vulnerable code) should trigger drift detection
- **Post-patch** README (fixed code) should NOT trigger drift detection
- Polarity rate = % of cases where pre-patch=drift AND post-patch=clean

Implementation: `tests/efficacy/corpus/polarity-test.ts`

### 4. False Positive Test

20 synthetic "clean" repos with security-rich READMEs but no known CVEs:
- Each repo has realistic security claims (JWT, encryption, RBAC, etc.)
- No CVE to compare against → system should not flag drift
- False positive rate with 95% CI

Implementation: `tests/efficacy/corpus/false-positive-test.ts`

### 5. Ablation Analysis

Separates pipeline into two stages:
- **Extraction accuracy**: Did we find the right claims in the README?
- **Verification accuracy**: Given correct claims, did we label correctly?
- **Combined accuracy**: End-to-end pipeline accuracy

Implementation: `tests/efficacy/corpus/stats.ts` → `computeAblation()`

## Statistical Methods

### Wilson Score Confidence Intervals

All proportions reported with 95% Wilson score CIs rather than Wald intervals. Wilson CIs are preferred for:
- Small sample sizes (n < 40)
- Extreme proportions (p near 0 or 1)
- Never produce negative lower bounds

Implementation: `tests/efficacy/corpus/stats.ts` → `wilsonCI()`

## Limitations and Future Work

### Current Limitations

1. **Heuristic ground truth**: All metrics use keyword-heuristic labels. These labels conflate "CVE mentions same keywords as claim" with "CVE actually contradicts claim." Over-counting contradictions is likely (inflated positives).

2. **No LLM baseline**: The prompted-LLM baseline is deferred pending API key availability. This comparison would quantify how much value Uluka's structured analysis adds over naive LLM prompting.

3. **Class imbalance**: Most GHSA advisories describe real vulnerabilities that DO contradict security claims. The corpus likely has more positives (drift) than negatives (no drift), which inflates recall and deflates precision measurements.

4. **Corpus scale**: Without authenticated GitHub API access (GITHUB_TOKEN), harvest is limited to 60 requests/hour. Full 500+ package harvest requires authentication.

5. **No code analysis**: The corpus evaluation tests claim detection and CVE-claim matching, not Uluka's actual AST-based code verification. The synthetic canary tests (Phase 24) cover code analysis; this phase covers the claim extraction and labeling pipeline.

### To Improve These Results

1. **Add OPENAI_API_KEY**: Enables GPT-4o labeling for higher-quality ground truth
2. **Add GITHUB_TOKEN**: Enables 5000 req/hr for 500+ package harvest
3. **Human verification**: Review LLM labels and correct errors
4. **Prompted LLM baseline**: Run with API key to complete baseline comparison
5. **Polarity test with real repos**: Use actual pre-patch and post-patch code instead of README-only comparison

## File Inventory

| File | Purpose |
|------|---------|
| `tests/efficacy/corpus/stats.ts` | Wilson CIs, per-category breakdown, ablation metrics |
| `tests/efficacy/corpus/corpus-eval.ts` | Full evaluation runner with Uluka + baseline |
| `tests/efficacy/corpus/polarity-test.ts` | Pre-patch vs post-patch comparison |
| `tests/efficacy/corpus/false-positive-test.ts` | Clean repo false positive evaluation |
| `tests/efficacy/corpus/full-eval.test.ts` | Tests for all evaluation modules (44 tests) |
| `tests/efficacy/corpus/ghsa-harvest.ts` | GHSA advisory fetching + README extraction |
| `tests/efficacy/corpus/claim-detector.ts` | Keyword-based security claim detection |
| `tests/efficacy/corpus/llm-labeler.ts` | LLM labeling (deferred — needs API key) |
| `tests/efficacy/corpus/yield-analyzer.ts` | Corpus yield metrics |
| `tests/efficacy/corpus/types.ts` | Shared type definitions |
