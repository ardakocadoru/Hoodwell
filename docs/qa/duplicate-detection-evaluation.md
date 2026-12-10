# Task 6 — Duplicate Detection Accuracy Evaluation

| Field | Value |
|---|---|
| Tester | Gizem Sel (`selgizem`) |
| Date (UTC) | 2026-12-10 |
| Requirement | Similar reports within **35 m** and **72 h** are evaluated using location, text and category similarity. |
| Implementation under test | Server (authoritative): trigger `private.problems_detect_duplicate` and `private.duplicate_score` / `private.text_overlap` in `supabase/migrations/0007_outage_area_and_duplicates.sql`. Client copy: `src/lib/duplicates.ts` (`isLikelyDuplicate`, `assignDuplicates`). |
| Rule as implemented | Hard filters d ≤ 35 m (PostGIS), earlier report within 72 h (inclusive), candidate not resolved, not cancelled and a group head. Score `0.45·(1 − (d/35)²) + 0.30·overlap + 0.25·[same category]` must be **≥ 0.78**. |
| Dataset | `tests/duplicates/dataset.ts`: 84 labelled synthetic report pairs (63 in partitions A–G, 21 boundary cases); base point 41.1145 N, 29.0525 E (İstinye); 1 m = 1/111 320° latitude |
| Harnesses | Client: `tests/duplicates/evaluate.ts` (84 cases). Server: `tests/duplicates/evaluate-server.ts` performs real `INSERT`s on the isolated local Supabase stack and reads the trigger's `duplicate_of`; each case is rolled back. Regression: `tests/duplicates/dataset.test.ts` (8 tests). |
| Evidence | `evidence/phase-3/duplicates-defect-repro.log` (focused reproductions, `tests/duplicates/repro-defects.sql`), `evidence/phase-3/duplicates-client-run.log`, `duplicates-client-results.json`, `duplicates-server-run.log`, `duplicates-server-results.json` |

## 1. Method

- **Equivalence partitions:**
  - A: true duplicates
  - B: clear non-duplicates
  - C: same issue, different category
  - D: same category, different issue
  - E: paraphrases (false-negative candidates)
  - F: shared generic words, different issue (false-positive candidates)
  - G: Turkish text specifics
- **Boundary values:**
  - Distance: 0, 13.8, 24.4, 24.45, 24.5, 24.6, 30, 34.5, 35, 35.5, 50 m
  - Time: 0 h, 71 h 59 m, 72 h 00 m, 72 h 01 m, 100 h
  - Text overlap: 0.200 – 0.286
- **Labels:** every case carries `expectedByRequirement`, the human judgement of "same real-world issue within 35 m / 72 h". The client harness also recomputes `expectedByImplementation` independently from the documented formula.
- **Two separate measurements:**
  1. **Conformance**: does the code do what its own rule says? Observed vs. implementation spec.
  2. **Requirement accuracy**: does the rule detect real duplicates? Observed vs. requirement labels: TP/TN/FP/FN, accuracy, precision, recall and F1.
- **Metric choice:**
  - **Precision is the primary metric.** A false merge hides a distinct issue and auto-resolves it together with the group head (`review_resolution`).
  - Recall is secondary: a missed duplicate only creates an extra report.
  - Accuracy depends on how the dataset is composed, so it is reported per partition.

## 2. Conformance

- **Client vs. independent formula: 0 mismatches / 84.**
- **Server vs. client: 1 disagreement / 80**, at `BVA-D-24.5`:
  - Server: d = 24.4419 m (WGS84 ellipsoid), score 0.780544, **duplicate**.
  - Client: d = 24.4725 m (sphere, R = 6 371 km), score 0.779995, **not duplicate**.
  - Cause: the two implementations measure distance differently, so they can disagree on cases within ~0.03 m of the effective threshold.
- **4 cases could not be evaluated on the server.** The database rejects these reports, as the app would; they are excluded from the server metrics:
  - B07: point outside the service area.
  - D07, G05, G08: descriptions shorter than the `problems_description_check` constraint.

## 3. Requirement accuracy (server, authoritative; 80 cases)

| Set | n | TP | TN | FP | FN | Accuracy | Precision | Recall | F1 |
|---|---|---|---|---|---|---|---|---|---|
| **All** | 80 | 32 | 19 | 7 | 22 | 0.637 | 0.821 | 0.593 | 0.688 |
| A, true duplicates | 14 | 12 | 0 | 0 | 2 | 0.857 | 1.000 | 0.857 | 0.923 |
| B, non-duplicates | 7 | 0 | 7 | 0 | 0 | 1.000 | n/a | n/a | n/a |
| C, same issue, different category | 8 | 0 | 2 | 0 | 6 | 0.250 | n/a | 0.000 | n/a |
| D, same category, different issue | 6 | 0 | 6 | 0 | 0 | 1.000 | n/a | n/a | n/a |
| E, paraphrases | 9 | 4 | 0 | 0 | 5 | 0.444 | 1.000 | 0.444 | 0.615 |
| F, shared generic words | 7 | 0 | 0 | **7** | 0 | 0.000 | 0.000 | n/a | n/a |
| G, Turkish specifics | 8 | 5 | 0 | 0 | 3 | 0.625 | 1.000 | 0.625 | 0.769 |
| BVA distance | 11 | 5 | 2 | 0 | 4 | 0.636 | 1.000 | 0.556 | 0.714 |
| BVA time | 5 | 3 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 | 1.000 |
| BVA text overlap | 5 | 3 | 0 | 0 | 2 | 0.600 | 1.000 | 0.600 | 0.750 |

The client on all 84 cases: accuracy 0.631, precision 0.821, recall 0.571, F1 0.674 (`duplicates-client-run.log`).

## 4. Boundary value analysis (server)

Identical text and category; only distance or time varies.

| Case | PostGIS distance (m) | Δt (h) | Score | Duplicate? | Requirement |
|---|---|---|---|---|---|
| D-0 | 0.0000 | 1 | 1.000000 | yes | yes |
| D-13.8 | 13.7673 | 1 | 0.930374 | yes | yes |
| D-24.4 | 24.3422 | 1 | 0.782332 | yes | yes |
| D-24.5 | 24.4419 | 1 | 0.780544 | yes | yes |
| **D-24.6** | **24.5417** | 1 | **0.778749** | **no** | **yes** |
| D-30 | 29.9289 | 1 | 0.670953 | no | yes |
| D-34.5 | 34.4182 | 1 | 0.564836 | no | yes |
| D-35 | 34.9170 | 1 | 0.552131 | no | yes |
| D-35.5 | 35.4159 | 1 | 0 | no | no |
| T-71h59m / T-72h00m | 4.9881 | 71.983 / 72.000 | 0.990860 | yes | yes |
| T-72h01m | 4.9881 | 72.017 | 0.990860 | no | no |
| X overlap 0.250 / 0.267 | 0 | 1 | 0.775 / 0.780 | no / yes | yes / yes |

- **Time threshold: conforms.** 72 h is inclusive and 72 h 01 m is excluded.
- **Distance threshold: does not conform.** Even identical reports in the same category stop being duplicates at **≈ 24.5 m**. The cut-off follows from the score: the location term must reach 0.23, so 1 − (d/35)² ≥ 0.511 and d ≤ 24.47 m. Between ~24.5 m and 35 m, nothing can ever be grouped.

## 5. Confirmed findings

| ID | Finding | Evidence | Severity |
|---|---|---|---|
| DUP-1 → [QA-002](issues/QA-002-duplicate-radius-below-35m.md) | **The effective duplicate radius is ~24.5 m, not the required 35 m.** Identical reports 24.54–34.92 m apart are never grouped. The implementation matches the documented formula (`docs/contracts.md:286-292`), so this is a requirement conflict that needs a product decision. | BVA-D-24.6 … D-35 and A13/A14 (FN), server run | Medium |
| DUP-2 → [QA-003](issues/QA-003-duplicate-false-positives-generic-words.md) | **Reports that share generic words are merged although they describe different issues** (7/7 false positives, precision 0 in partition F). Examples: "Sokak lambası yanmıyor" vs "Sokak lambası direği eğilmiş" (score 0.894); "Traffic light not working" vs "Traffic camera not working" (0.916). Because a merged member is auto-resolved with its head, a distinct issue can be closed without being fixed. | F01–F07 (FP), server run | Medium |
| DUP-3 | **A different category is never grouped**, even for identical text at 0 m: the maximum score is 0.75 < 0.78. The weighted formula behaves as a hard category gate. Whether that is intended needs a product decision. | C01, C02, C04, C05, C08 (FN) | Low (requirement interpretation) |
| DUP-4 → [QA-004](issues/QA-004-duplicate-uppercase-i-tokenization.md) | **Upper-case English text is tokenized incorrectly.** The Turkish-aware lowering maps `I` → `ı`, so "LIGHTS FLICKERING" and "lights flickering" have overlap 0 (server and client). | G03 (FN), server overlap 0.00 | Low |
| DUP-5 | **Paraphrases are not recognized**: the method counts word-prefix overlap only, with no synonyms (e.g. "Lamba yanmıyor" vs "Gece ışıklar sönük, karanlık"). This is a known limitation of the chosen method. | E02, E03, E04, E07, E09 (FN) | Low (limitation) |
| DUP-6 | **Client and server measure distance differently** (sphere vs. WGS84 ellipsoid) and can disagree within a few centimetres of the effective threshold. | BVA-D-24.5 | Low |

Static observations from reading the client code (not executed): the client cannot exclude cancelled reports (`DuplicateCandidate` has no `cancelledAt`), and its time window is symmetric while the server's is backward-only. These matter only for the offline/local demo backend.

DUP-3 (category gate) and DUP-5 (paraphrases) are not filed as defects: DUP-3 needs a product decision on the requirement, and DUP-5 is a limitation of the chosen method.
