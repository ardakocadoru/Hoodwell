# Demo Flow: 7 vs. 8 Steps

| Field | Value |
|---|---|
| Author | Gizem Sel (`selgizem`) |
| Date | 2026-12-10 |
| Status | Open question for the team; no decision made by QA |

## Discrepancy

The QA assignment says the demo flow has **7 steps**. `README.md` ("Sunum sırası", lines 184–193) lists **8 numbered steps**:

| # | README step (summary) | Actors |
|---|---|---|
| 1 | Sign in as `sakin@` → map flies to İstinye; Muhtar, weather and open-issue count visible | resident |
| 2 | Tap Muhtar → "Sonraki aşamada aktif olacak" (coming soon) screen | resident |
| 3 | Report an issue: pick location, category, description → pin appears | resident |
| 4 | Sign out → `sorun@` → Manage → open report → resolution note + no-photo reason → *Onaya gönder*; resident sees "İncelemede" | problem manager |
| 5 | Sign out → `kontrol@` → Manage → *Onayla ve yayınla* (or *Reddet*) | reviewer |
| 6 | Sign out → `sakin@` → staff reply and "Çözüldü" visible | resident |
| 7 | Sign out → `kesinti@` → Manage → *Yeni kesinti gir* (İstinye, water) → publish | outage manager |
| 8 | Sign out → `sakin@` → outage banner, İstinye boundary highlighted; `emirgan@` does **not** see it | resident, Emirgan resident |

## Possible explanations (to confirm with the team)

1. **Step 2 is not a functional step.** It only shows a "coming soon" placeholder, so a 7-step count may have left it out.
2. **Step 8 is a verification of step 7** (it publishes nothing new), so it may have been counted together with step 7.
3. The assignment may refer to an older README version.

## QA handling

- All 8 README steps are automated (`.maestro/demo-flow.yaml`), so no step is skipped whichever count is correct.
- Each step is reported separately (E2E-1 … E2E-8). The step-8 negative check (the Emirgan resident does not see the İstinye outage) is reported as its own result.
- **Question for the team:** which list is authoritative? If it is the 7-step list, which README step should be dropped or merged?
