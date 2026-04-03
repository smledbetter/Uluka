# Uluka Efficacy Study

> Does Uluka actually catch documentation-code security drift in real projects?

## Background

Uluka extracts security claims from documentation (READMEs, docstrings, OpenAPI specs) and verifies them against source code. No existing tool does this — SAST tools scan code for vulnerabilities but never read documentation; doc linters check structure but not semantic security claims. The closest structural predecessor is WHYPER (Pandita et al., USENIX Security 2013), which extracted permission rationale from Android app descriptions and checked against API calls — same architecture, different domain, a decade earlier.

**The question:** Does Uluka's pipeline actually detect real drift, or does it just look good on synthetic tests?

## Study Design (post-Study Gate review)

### Core Claim

Automated extraction and verification of security claims from project documentation against source code can detect documentation-code security drift, measured by precision, recall, and polarity accuracy against a human-validated ground-truth corpus.

### Hypotheses

| ID | Hypothesis | Threshold | Minimum informative |
|----|-----------|-----------|---------------------|
| H1 | Recall: Uluka flags ≥60% of known-broken claims | ≥0.60 | ≥0.40 |
| H2 | Precision: ≥70% of flags are genuine drift | ≥0.70 | ≥0.50 |
| H3 | Polarity: correctly distinguishes pre/post-patch ≥80% | ≥0.80 | ≥0.65 |
| H4 | False positive rate ≤15% on clean repos | ≤0.15 | ≤0.25 |

H1 and H2 are primary. H3 and H4 are secondary. Bonferroni correction applied (alpha=0.0125 per test).

**Deferred:** Autoresearch improvement hypothesis (H5) is a separate sub-study, gated on primary study completion and corpus being large enough to split 70/30.

### Ground Truth Construction

**The central methodological challenge** (flagged by all 4 Study Gate specialists): CVE presence is not the same as documentation-code drift. A package can have a CVE without its README ever claiming protection against that vulnerability.

**Solution: Two-stage construction with human verification.**

#### Stage 1: Harvest (automated)
1. Query GHSA API for npm advisories with fix commits
2. For each: clone repo, checkout `fix~1` (vulnerable state)
3. Extract README at that commit
4. Store: `{ repo, sha, readme, cve_description, severity }`

#### Stage 2: Filter + Label (LLM + human)
1. **LLM filter** (different model family from Uluka — GPT-4o or Gemini, not Claude): "Does this README make explicit, verifiable security claims?"
2. **LLM label**: "Which specific claim is contradicted by this CVE?"
3. **Human verification**: Every label in the final corpus is human-confirmed. Not a spot-check — full verification. This is the Study Gate's central fix.
4. **Counter-label**: Checkout post-patch commit. Verify README unchanged (exclude pairs where README changed in same commit). Label: same claim, ground truth = "ok."

#### Yield Estimate
- Start: ~500 npm GHSA packages
- After cloneability + README presence: ~400
- After "README has security claims": ~80-160 (est. 20-40%)
- After "claim matches CVE": ~50-100
- After human verification + README-unchanged filter: **~40-80 usable pairs**

Kill condition: If <30 usable pairs after pilot, redesign corpus strategy.

### Baselines (missing from original design, added per Study Gate)

| Baseline | What it tests |
|----------|--------------|
| Keyword grep | Lower bound: can simple pattern matching detect drift? |
| Prompted LLM-only | Does Uluka's pipeline add value over just asking an LLM "does this README match this code?" |

### Controls

- Post-patch commits as within-subject controls (same package, drift resolved)
- 20+ clean repos (no CVEs, human-verified documentation accuracy) for false positive rate
- Labeler uses different model family from Uluka's internals (breaks shared-bias confound)
- Stratify results by: claim category, package size, CVE severity

### Key Prior Work to Cite

- WHYPER (Pandita et al., USENIX Security 2013) — structural predecessor
- iComment (Tan et al., SOSP 2007) — documentation-code consistency
- Ratol & Robbes (ASE 2017) — fragile comments
- Wen et al. (ICSE 2019) — comment-code inconsistency
- SLSA/CycloneDX/Sigstore — attestation infrastructure (complementary layer)

### Estimated Cost

| Item | Cost |
|------|------|
| GHSA harvesting + git checkouts | Free |
| GPT-4o/Gemini filtering + labeling (~500 packages) | ~$10-20 |
| Human label verification (~80-160 candidates) | ~4-8 hours |
| Uluka + baseline runs | ~$2-5 |
| **Total** | **~$15-30 + 10-15 hours researcher time** |

### Kill Conditions

1. Pilot yield <20% (fewer than 10 usable pairs from 50 packages)
2. Labeler Cohen's kappa <0.60 on human-verified subset
3. Usable corpus <30 pairs after full pipeline
4. Uluka produces no output on >50% of corpus packages

### Contribution Regardless of Outcome

- **Dataset**: First labeled corpus of security-claim-to-code-verification pairs
- **Feasibility signal**: Whether documentation-code security drift detection is tractable
- **Null result value**: If recall <0.40, establishes that README claims are too vague for automated verification — useful negative result. Ablation (extraction accuracy vs. verification accuracy) tells us where the pipeline breaks.

---

## Sprint Plan

The study executes as 4 sprints, each with clear deliverables and gate conditions.

### Sprint 11 — Synthetic Canaries (Level 0)

**Goal:** Prove Uluka's pipeline works end-to-end on known inputs before measuring it on real data.

**Deliverables:**
- `tests/efficacy/` directory with a synthetic test repo containing ~20 claim/code pairs:
  - 10 mismatched (README says X, code does Y)
  - 10 accurate (negative controls)
  - Covering: encryption, auth, input validation, rate limiting, CSRF, secrets
- Eval harness that runs Uluka against the synthetic repo and computes precision/recall/F1
- Baseline comparison: keyword grep + prompted LLM on same inputs

**Gate:** 100% detection on synthetic mismatches, 0% false positives on accurate claims. Any miss is a pipeline bug to fix before proceeding.

**Estimated time:** 1 day

### Sprint 12 — Corpus Pilot (50 packages)

**Goal:** Validate the CVE time-travel methodology and measure actual yield.

**Deliverables:**
- GHSA harvest script: queries API, clones repos, checks out vulnerable commits, extracts READMEs
- Run on 50 npm packages with GHSA advisories
- GPT-4o/Gemini filter + label pass (not Claude — breaks shared bias)
- Human verification of every label
- Yield report: what % of packages have README claims matching CVEs
- Decision gate document: proceed/redesign/kill based on yield

**Gate:** Yield ≥20% (≥10 usable pairs from 50). If <20%, document why and propose alternative corpus strategy before proceeding.

**Estimated time:** 1-2 days

### Sprint 13 — Full Corpus + Evaluation

**Goal:** Build the full corpus, run Uluka, compute publishable metrics.

**Deliverables:**
- Scale harvest to 500 packages (or more if pilot yield was low)
- Full LLM filter + label + human verification pipeline
- Run Uluka against corpus: compute precision, recall, F1 with 95% CIs
- Run baselines (keyword grep, prompted LLM) on same corpus
- Run polarity test (pre-patch vs. post-patch)
- Run false positive test on 20+ clean repos
- Per-category breakdown (encryption, auth, input validation, etc.)
- Results document with tables, CIs, and comparison to baselines

**Gate:** All hypotheses evaluated. Results document complete with CIs. Ablation reporting (extraction accuracy vs. verification accuracy separately).

**Estimated time:** 3-4 days

### Sprint 14 — Autoresearch Loop (conditional)

**Goal:** Use agent-driven iteration to improve Uluka's F1 on the corpus.

**Precondition:** Sprint 13 corpus has ≥60 usable pairs (enough to split 70/30).

**Deliverables:**
- Split corpus: 70% train, 30% holdout (locked before any experiments)
- Autoresearch harness: agent modifies extractors/verifiers, runs eval on train split, accepts/rejects based on F1
- Define experiment precisely: inputs, mutable files, duration, acceptance criterion
- Run N iterations (target: 50-100)
- Evaluate exactly once on holdout split
- Report: F1 trajectory on train split, final holdout F1, diff of what the agent changed

**Gate:** Holdout F1 evaluated exactly once. Report complete. If corpus too small to split, this sprint is skipped and documented as deferred.

**Estimated time:** 2-3 days

---

## Decision Gates Between Sprints

```
Sprint 11 (canaries)
  │
  ├─ Uluka catches all synthetic drift? → Sprint 12
  └─ Misses synthetic cases? → Fix pipeline, re-run Sprint 11

Sprint 12 (pilot)
  │
  ├─ Yield ≥20%? → Sprint 13
  ├─ Yield 10-20%? → Expand to 800 packages, then Sprint 13
  └─ Yield <10%? → KILL or redesign corpus strategy

Sprint 13 (full eval)
  │
  ├─ Corpus ≥60 pairs? → Sprint 14
  └─ Corpus <60 pairs? → Skip Sprint 14, publish what we have

Sprint 14 (autoresearch)
  → Publish results regardless of outcome
```
