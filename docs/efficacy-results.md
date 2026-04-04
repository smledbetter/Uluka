# Uluka Efficacy Evaluation — Results

> Phase 26/27 (Sprints 13-14) — Full Evaluation with Live Data
> Last updated: 2026-04-04 (Sprint 14 — live LLM labeling via OpenRouter/Gemini)

## Executive Summary

Uluka's claim extraction and verification pipeline was evaluated against 40 real npm packages with known CVEs from the GitHub Advisory Database. Ground truth labels use **LLM labeling** (Google Gemini 2.0 Flash via OpenRouter, non-Claude to avoid shared-bias confound). Uluka achieves perfect recall but low precision, outperforming the keyword-grep baseline on both recall (+18.2pp) and F1 (+4.9pp).

### Key Results (H1-H4)

**H1: Uluka detects documentation-code drift with meaningful precision and recall.**

| System | Precision (95% CI) | Recall (95% CI) | F1 (95% CI) | N |
|--------|-------------------|-----------------|-------------|---|
| **Uluka pipeline** | 28.2% [16.5%, 43.8%] | 100.0% [74.1%, 100.0%] | 44.0% [30.7%, 60.2%] | 40 |
| **Keyword-grep baseline** | 25.7% [14.2%, 42.1%] | 81.8% [52.3%, 94.9%] | 39.1% [26.3%, 55.4%] | 40 |
| **Prompted LLM baseline** | _Deferred_ | _Deferred_ | _Deferred_ | — |

**PARTIALLY SUPPORTED.** Uluka achieves perfect recall (100%) — it never misses a true contradiction. However, precision is low (28.2%) because Uluka's keyword heuristic labels many claim/CVE pairs as contradictions that the LLM correctly identifies as unrelated. The core issue: Uluka's verification step (`cveRelatesTo` + `cveContradictsSecurityPosture`) is too aggressive. Example: a package has an encryption claim and a CVE about "allows" something — the keyword "allows" triggers `cveContradictsSecurityPosture` even when the CVE is unrelated to encryption.

Uluka still outperforms the keyword-grep baseline by +18.2pp recall and +4.9pp F1, validating that structured claim extraction adds value over raw keyword matching.

**H2: Uluka's detection is directionally correct (polarity test).**

| Metric | Value (95% CI) |
|--------|---------------|
| Polarity correct (pre=drift, post=clean) | 40.0% [26.3%, 55.4%] |
| Pre-patch drift rate | 97.5% [87.1%, 99.6%] |
| Post-patch drift rate | 57.5% [42.2%, 71.5%] |
| Delta (pre - post) | +40.0 pp |

**PARTIALLY SUPPORTED.** Pre-patch drift detection is near-perfect (97.5%). Post-patch drift rate is high (57.5%) because the polarity test strips security keywords from READMEs as an approximation — many READMEs contain security terms in non-claim contexts that survive stripping. The delta is positive and meaningful (+40pp), confirming directional sensitivity.

**H3: Uluka does not produce false positives on clean repositories.**

| Metric | Value (95% CI) |
|--------|---------------|
| False positive rate | 0.0% [0.0%, 16.1%] |
| Clean repos tested | 20 |
| Total claims detected | 117 |

**SUPPORTED.** Zero false positives across 20 synthetic clean repos with security-rich READMEs. Claims are correctly detected but not flagged as contradicted when no CVE exists.

**H4: Phase 27 (Autoresearch) is viable with corpus >= 60 usable pairs.**

**NOT MET.** Only 11 usable claim/CVE pairs from 93 unique packages (11.8% yield). Corpus too small for meaningful 70/30 train/holdout split. Phase 27 is deferred.

## Methodology

### Corpus Construction

1. **GHSA Harvest**: Queried GitHub Advisory Database REST API for reviewed npm advisories, oldest-first to maximize package diversity (default newest-first returns only ~29 packages due to openclaw dominance)
2. **Authentication**: Used GITHUB_TOKEN for 5000 req/hr rate limit
3. **Pagination**: Fetched 900 advisories, yielding 93 unique packages after deduplication
4. **README Extraction**: Fetched README content from each advisory's source repository via the GitHub Contents API
5. **Claim Detection**: Independent keyword-based security claim detector (10-category taxonomy)
6. **LLM Labeling**: 258 claim/CVE pairs labeled via Google Gemini 2.0 Flash (OpenRouter) — non-Claude to avoid shared-bias confound

### Harvest Funnel

| Stage | Count | % of Total |
|-------|-------|-----------|
| Advisories fetched | 900 | — |
| Unique packages (after dedup) | 93 | 100% |
| With GitHub repo URL | 82 | 88.2% |
| With README found | 80 | 86.0% |
| With security claims | 50 | 53.8% |
| With usable claim/CVE pairs | 11 | 11.8% |

### Why Only 93 Unique Packages from 900 Advisories

The npm ecosystem in GHSA is dominated by a few prolific packages (openclaw, wordpress plugins repackaged as npm, etc.). Even with oldest-first pagination:
- 807/900 advisories (89.7%) were duplicates of packages already seen
- The npm GHSA database simply does not have 500+ unique vulnerable packages with reviewed advisories
- To reach 500+ unique packages, the study would need to extend to pip, go, or maven ecosystems

### Exclusion Reasons

| Reason | Count |
|--------|-------|
| No security claims in README | 30 |
| No GitHub repo URL | 11 |
| No CVE-related claims | 10 |
| README not found in repo | 2 |

### Ground Truth Labeling

| Method | Status | Description |
|--------|--------|-------------|
| LLM (Gemini 2.0 Flash) | **Active** | 258 pairs labeled via OpenRouter — used for corpus ground truth |
| Keyword heuristic | **Fallback** | `cveRelatesTo` + `cveContradictsSecurityPosture` — used for corpus entry filtering |
| Human verification | _Deferred_ | Requires manual review of LLM labels |

### Impact of LLM Labels vs Keyword Heuristic

The LLM labels dramatically changed the ground truth distribution:

| Ground truth method | Positives (drift) | Negatives (no drift) | Uluka F1 |
|--------------------|--------------------|---------------------|----------|
| Keyword heuristic | 39 | 1 | 100.0% |
| LLM (Gemini) | 11 | 29 | 44.0% |

The keyword heuristic was nearly useless as ground truth — it labeled 97.5% of pairs as contradictions, making precision trivially 100%. The LLM provides a much more realistic distribution (27.5% positive rate) that reveals Uluka's actual precision gap.

### Baselines

1. **Keyword-grep baseline**: Checks if CVE summary contains generic "contradiction signals" (bypass, unauthorized, injection, etc.). Does not use claim extraction.
2. **Prompted LLM baseline**: _Deferred_ — would use the same LLM to predict drift without Uluka's structured extraction pipeline.

## Per-Category Breakdown

| Category | N | Precision | Recall | F1 |
|----------|---|-----------|--------|-----|
| input-validation | 8 | 62.5% | 100.0% | 76.9% |
| authentication | 9 | 33.3% | 100.0% | 50.0% |
| secrets | 2 | 100.0% | 100.0% | 100.0% |
| encryption | 15 | 13.3% | 100.0% | 23.5% |
| authorization | 6 | 0.0% | 0.0% | 0.0% |

Key findings:
- **Input-validation** performs best (F1=76.9%) — CVEs about XSS, injection, and sanitization failures genuinely contradict input-validation claims
- **Secrets** is perfect but tiny (N=2) — not statistically meaningful
- **Encryption** has the worst precision (13.3%) — many CVEs are tagged with encryption claims but don't actually contradict the encryption property (e.g., a signature bypass CVE matched to an "encrypt data" claim)
- **Authorization** has 0% F1 — all 6 authorization entries are false positives (CVEs matched via `cveContradictsSecurityPosture` don't actually contradict the authorization claims)

## Ablation Analysis

| Stage | Accuracy (95% CI) | Fraction |
|-------|-------------------|----------|
| Extraction | 100.0% [91.2%, 100.0%] | 40/40 |
| Verification | 30.0% [18.1%, 45.4%] | 12/40 |
| Combined | 30.0% [18.1%, 45.4%] | 12/40 |

**Extraction is not the bottleneck.** Claims are correctly detected in all 40 corpus entries. The bottleneck is the verification/labeling step — `cveRelatesTo` and `cveContradictsSecurityPosture` are too permissive, matching CVEs to claims that are in the same security domain but not actually contradicted.

## Polarity Test Details

40 cases tested. For each case, the pre-patch README (with security claims) and a simulated post-patch README (security claims stripped) were evaluated.

- **16/40 correct polarity** (pre=DRIFT, post=CLEAN)
- **23/40 both drift** (pre=DRIFT, post=DRIFT) — post-patch stripping too crude
- **1/40 both clean** (pre=CLEAN, post=CLEAN) — no claims detected in either version

The main weakness is the polarity test methodology: stripping security keywords from READMEs is not equivalent to actual code fixes. Many READMEs contain security terms in project descriptions, dependency lists, and historical changelog entries that are not security claims but survive the stripping heuristic.

## False Positive Test Details

20 synthetic "clean" repos tested, each with realistic security-rich READMEs covering:
- JWT, OAuth, session management, MFA
- AES-256, Argon2, TLS configuration
- RBAC, ACL, fine-grained permissions
- Input validation, XSS prevention, SQL injection prevention
- CSRF, CORS, HTTP security headers
- Secrets management, audit logging, data protection

All 20 repos correctly identified 117 total security claims with zero false drift detections.

## Limitations

### Methodological

1. **LLM labels as ground truth**: Ground truth uses Gemini 2.0 Flash labels without human verification. LLM labels may have errors — both false positives (labeling unrelated CVEs as contradictions) and false negatives (missing genuine contradictions). Human verification of a random sample would calibrate label quality.

2. **Corpus too small for ecosystem diversity**: 93 unique npm packages from 900 advisories. The npm GHSA database lacks diversity — extending to pip, go, or maven would increase coverage.

3. **No actual code analysis in corpus test**: The corpus evaluation tests claim detection and CVE-claim matching, not Uluka's AST-based code verification. The synthetic canary tests (Phase 24) cover code analysis; this phase covers the extraction and labeling pipeline.

4. **Polarity test approximation**: Post-patch READMEs are simulated by stripping security keywords, not by fetching actual post-patch versions. This inflates the post-patch drift rate.

5. **Selection bias from keyword filtering**: Corpus entry selection uses keyword heuristics (`cveRelatesTo` + `cveContradictsSecurityPosture`) as a pre-filter before LLM labeling. This means the corpus only contains packages where keyword heuristics see a potential connection — truly unrelated CVE/claim pairs never enter the corpus.

### Data

1. **GHSA API bias**: Even with oldest-first sorting, only 93 unique npm packages are available across 900 advisories.

2. **README-only evaluation**: Only README security claims are evaluated. Claims from SECURITY.md, JSDoc comments, or inline annotations are not captured.

3. **npm ecosystem only**: Results may not generalize to pip, go, maven, or other ecosystems.

### Key Improvement Opportunities

1. **Smarter verification**: Replace `cveContradictsSecurityPosture` with category-aware matching that only flags CVEs in the same security domain as the claim (e.g., don't match an XSS CVE to an encryption claim just because "allows" appears in the summary)
2. **Multi-ecosystem corpus**: Harvest from pip and go GHSA advisories for more diversity
3. **Real post-patch READMEs**: Fetch READMEs at both vulnerable and patched git tags
4. **Human verification**: Review LLM labels for a random sample to calibrate label quality

## Phase 27 Decision

**DEFERRED.** Only 11 usable claim/CVE pairs from the current corpus, well below the 60-pair threshold needed for a meaningful 70/30 train/holdout split. To enable Phase 27:
- Expand harvest to multiple ecosystems (pip, go)
- Use GitHub GraphQL API for more targeted advisory queries
- Include advisories from NVD or Snyk as additional sources
- Lower the "usable pair" bar to include weaker claim/CVE associations

## File Inventory

| File | Purpose |
|------|---------|
| `tests/efficacy/corpus/stats.ts` | Wilson CIs, per-category breakdown, ablation metrics |
| `tests/efficacy/corpus/corpus-eval.ts` | Full evaluation runner with Uluka + baseline, `buildCorpusFromResults` for LLM labels |
| `tests/efficacy/corpus/polarity-test.ts` | Pre-patch vs post-patch comparison |
| `tests/efficacy/corpus/false-positive-test.ts` | Clean repo false positive evaluation |
| `tests/efficacy/corpus/full-eval.test.ts` | Tests for all evaluation modules (48 tests) |
| `tests/efficacy/corpus/ghsa-harvest.ts` | GHSA advisory fetching + README extraction |
| `tests/efficacy/corpus/claim-detector.ts` | Keyword-based security claim detection |
| `tests/efficacy/corpus/llm-labeler.ts` | LLM labeling via OpenRouter/Gemini (+ heuristic fallback) |
| `tests/efficacy/corpus/yield-analyzer.ts` | Corpus yield metrics |
| `tests/efficacy/corpus/run-full-eval.ts` | Full evaluation orchestrator (harvest + label + eval) |
| `tests/efficacy/corpus/run-pilot.ts` | Pilot evaluation orchestrator |
| `tests/efficacy/corpus/types.ts` | Shared type definitions |
| `tests/efficacy/corpus/results/full-eval-results.json` | Raw evaluation data |
| `tests/efficacy/corpus/results/full-eval-report.txt` | Human-readable evaluation report |
| `tests/efficacy/corpus/results/harvest-cache.json` | Cached harvest data (93 packages, 258 pairs) |
