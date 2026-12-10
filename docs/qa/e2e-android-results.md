# Tasks 4 & 5 — Maestro E2E Demo Flow and Android Test Results

| Field | Value |
|---|---|
| Tester | Gizem Sel (`selgizem`) |
| Date | 2026-12-10 (E2E runs, AND-1…11); 2026-12-11 (supplementary emulator checks AND-12a, AND-14a, AND-14b) |
| Application code under test | `49a8bb2` (`feature/qa-integration`, the same application code as `main` `06bbefc`). The feature-branch stack (`staff-role-admin`, etc.) was **not** tested on Android. |
| Device | **Android emulator** (not a physical device): AVD `hoodwell_api35`, Pixel 7 profile, Android 15 (API 35), `google_apis_playstore` arm64-v8a, 4 GB RAM, 4 cores, emulator 37.3.10.0 |
| Build | `npx expo run:android` debug build (development client), Gradle 9.4.1, JDK 17.0.21.1, NDK 27.1.12297006, platform-tools 37.0.3. `BUILD SUCCESSFUL in 31m 14s` (592 tasks). APK `app-debug.apk` 191 MB, `versionName 0.1.0`, `minSdk 24`, `targetSdk 36`. |
| Backend | Isolated local Supabase stack (CLI 3.6.0) at `10.0.2.2:54321` (the emulator's alias for the host). Reset before every run; only the 5 synthetic `@hoodwell.test` accounts exist. The `hoodwell-push` cron job is unscheduled. |
| Map | Mapbox, the tester's own free public token, provided at bundle time through the git-ignored `.env.local`. It never appears in logs or docs. |
| Tools | Maestro CLI 2.13.0, Node 24.12.0, Expo CLI 58.1.16 |
| Runner | `scripts/qa/run-e2e-android.sh`: guards (local stack only, synthetic accounts only), DB reset, emulator GPS fixed to İstinye (41.1152, 29.0538), JUnit and logcat capture |
| Flow | `.maestro/demo-flow.yaml` plus `.maestro/subflows/{open-app,login,logout}.yaml`. Text selectors only: **no testIDs and no application code changes were needed**. |

## 1. Task 4: demo flow results (two independent runs)

| Run | Start (local time) | Result | Duration | Commands | Evidence |
|---|---|---|---|---|---|
| E2E-RUN-1 | 2026-12-10 23:17:43 | **PASS** (1/1 flow, 0 failures) | 979.9 s | 247 completed, 16 conditional steps skipped, 0 failed | `evidence/phase-5/e2e-run1/` |
| E2E-RUN-2 | 2026-12-10 23:35:27 | **PASS** (1/1 flow, 0 failures) | 965.6 s | 242 completed, 17 conditional steps skipped, 0 failed | `evidence/phase-5/e2e-run2/` |

The skipped steps are `runFlow: when:` branches whose condition was false, e.g. "dismiss the dev menu if shown" or "close a detail sheet if open". They are not skipped tests.

Each run used a unique run ID in every description, so a run never matched data left by an earlier one. After both runs the database held the run's report with status `resolved`, its resolution as `approved` with a no-photo reason, and a `water` outage in `istinye`.

### Per-step results (README "Sunum sırası", lines 184–193)

| ID | README step | Assertions | Run 1 | Run 2 | Screenshot (each run folder) |
|---|---|---|---|---|---|
| E2E-1 | Resident signs in; map lands on İstinye; Muhtar, weather and open count visible | `İstinye`, `\d+ açık`, `Muhtar’a sor`, `Sarıyer için hava …` | PASS | PASS | `e2e-step1-resident-home.png` |
| E2E-2 | Tap Muhtar → "Sonraki aşamada aktif olacak" | text visible; "Soru alanı şu an kapalı" | PASS | PASS | `e2e-step2-muhtar-coming-soon.png` |
| E2E-3 | Report: pan the map, pick a spot, category and description, send → pin on map | picker shows "İstinye Mahallesi"; pin `Gürültü, Açık` visible | PASS | PASS | `e2e-step3-report-pin-on-map.png` |
| E2E-4 | `sorun@` → Manage → resolution note and no-photo reason → *Onaya gönder*; resident sees "İncelemede" | "Onay bekliyor"; resident's pin `Gürültü, İncelemede` | PASS | PASS | `e2e-step4-…`, `e2e-step4b-resident-sees-in-review.png` |
| E2E-5 | `kontrol@` → *Onayla ve yayınla* | "Çözüldü" visible; approve button gone | PASS | PASS | `e2e-step5-reviewer-approved.png` |
| E2E-6 | Resident sees the staff reply and "Çözüldü" | pin `Gürültü, Çözüldü`; reply block "Problem yönetimi · Selin" with the note text | PASS | PASS | `e2e-step6a-…`, `e2e-step6-resident-sees-resolved.png` |
| E2E-7 | `kesinti@` → *Yeni kesinti gir* (İstinye, water) → publish | the new outage's description is listed | PASS | PASS | `e2e-step7-outage-published.png` |
| E2E-8 | Resident sees the outage banner and highlighted İstinye area; `emirgan@` does not | banner `Su kesintisi` and the outage in "Mahallem"; for `emirgan@` the outage text is **not visible** on the map or in "Mahallem" | PASS | PASS | `e2e-step8a-…`, `e2e-step8b-…`, `e2e-step8c-emirgan-resident-no-istinye-outage.png` |

**Task 4 verdict: VERIFIED** on the Android emulator for `main`'s application code, with all 8 steps passing in 2 of 2 final runs. Not executed: the iOS Simulator (Xcode is not installed on the test Mac) and the feature-branch stack.

### Stabilisation history (test-side issues, not application defects)

The flow needed 8 earlier attempts before its first full pass. Every failure was in the test environment or the flow script; the raw output of all attempts is archived outside the repository (`~/Hoodwell-qa-artifacts/phase-5-raw/`).

| Attempt | Cause | Fix |
|---|---|---|
| try1 | The Maestro device server died (`DeviceServerDiedException`); the emulator had 2 GB RAM with about 690 MB free | Emulator restarted with 4 GB RAM |
| exploration | Maestro restarts the adb server, which drops `adb reverse`, so the app lost its route to Supabase ("Sunucuya ulaşılamadı") | Supabase URL switched to `10.0.2.2` (no forwarding needed) |
| try2–try3 | The keyboard covers "Bildirimi gönder"; Maestro `hideKeyboard` sends BACK, which closed the sheet | `pressKey: back` only while the keyboard is visible (verified: BACK then only closes the keyboard) |
| try4, try7 | Sign-out was attempted while a detail sheet was still open | The logout subflow closes the sheet first |
| try5–try6 | Wrong expectation: the pin opens a preview card first, and the reply block is labelled with the responder, not "Yetkili yanıtı" | Assertions aligned with the real UI |
| try8 | The FAB and header never appeared after sign-in (see OBS-AND-2) | Investigated separately; final runs use default animation settings |

## 2. Task 5: Android compatibility and functional testing

| ID | Check | Result | Evidence |
|---|---|---|---|
| AND-1 | Native Android build compiles (Expo prebuild + Gradle, all native modules incl. `@rnmapbox/maps`, Skia, Reanimated, `privacy-detector`) | **PASS** | `evidence/phase-5/android-build-run1.log` |
| AND-2 | Install and launch on Android 15 (API 35, arm64) | **PASS** | `smoke-01-launch.png`, `dumpsys package` (versionCode 1) |
| AND-3 | Sign-in with seed accounts (5 roles) | **PASS** | E2E runs 1–2 |
| AND-4 | Mapbox map renders (3D buildings, pins, neighbourhood boundary, outage area) | **PASS** | `e2e-step1-…`, `e2e-step8a-…` |
| AND-5 | Location permission prompt and foreground location (mock GPS) | **PASS** | Permission dialog handled; map centred on İstinye |
| AND-6 | Report creation with the map location picker | **PASS** | E2E-3 |
| AND-7 | Out-of-area location is rejected in the picker ("Hizmet bölgesi dışında", confirm button disabled) | **PASS** | `android-neg-out-of-service-area.png` |
| AND-8 | Staff workflows (problem manager, reviewer, outage manager) | **PASS** | E2E-4, 5, 7 |
| AND-9 | Neighbourhood isolation in the UI (Emirgan resident) | **PASS** | E2E-8 |
| AND-10 | Language switch TR/EN on the sign-in screen | **PASS** (limited: switching only; no full string audit) | `smoke-01-launch.png` (EN), all E2E screenshots (TR) |
| AND-11 | No app crash during the runs | **PASS** (0 `FATAL EXCEPTION` in both runs' logcat) | `e2e-run*/logcat-app-filtered.txt` |
| AND-12a | Camera capture path on the **emulator** (virtual back camera): permission prompt → capture → mask editor → manual mask → report submitted with photo → object stored | **PASS (emulator only)** | `android-emu-cam-01…04-*.png`, `android-emu-supplementary-maestro.log`; DB row `problem_photos` + `storage.objects` (16,442-byte JPEG) |
| AND-12b | Camera capture with **real camera hardware** (focus, real scenes, orientation, memory on a real device) | **BLOCKED**: needs a physical device | — |
| AND-13 | Real GPS accuracy (the emulator can only inject a fixed mock position, already covered by AND-5) | **BLOCKED**: needs a physical device | — |
| AND-14a | EXIF removal on the **emulator**: camera original has an EXIF (APP1) segment with device make/model; the app's working copy and the stored object have none | **PASS (emulator only)** | `android-emu-exif-check.log`, `android-emu-cam-05-stored-object.jpg`. The emulator camera writes no GPS tag, so GPS-tag stripping specifically was not observable. |
| AND-14b | ML Kit text/plate detection on the **emulator** with one synthetic plate image (no real person or vehicle) | **PASS (1 synthetic case, emulator only)**: "1 plaka otomatik maskelendi." | `android-emu-mlkit-01-plate-auto-masked.png`, input `android-emu-mlkit-input-synthetic-plate.jpg` (generated by `scripts/qa/make-synthetic-plate.swift`); see OBS-AND-3 |
| AND-14c | ML Kit face detection, and masking accuracy on real-world photos | **NOT EXECUTED**: no synthetic face fixture was available and real people's photos are excluded for privacy; real-world accuracy needs a physical device camera | — |
| AND-15 | Push notifications (FCM) | **BLOCKED**: the client-side push registration is **not in the tested version** (it exists only on Kaan's unmerged branch `feature/push-notifications`, `c8770eb`; `main` has no `expo-notifications` code). It would additionally need a physical device and an FCM/EAS project. | `git merge-base --is-ancestor c8770eb 49a8bb2` → not an ancestor |
| AND-16 | Release (production) build / EAS build | **NOT EXECUTED**: not needed for the emulator runs; EAS configuration exists only on Kaan's unmerged branch `feature/eas-build` (`8a123c4`) and would need an EAS project and approval | — |

**Task 5 verdict: PARTIALLY VERIFIED (Incomplete).** Emulator compatibility and the functional flow were verified with real runtime evidence, and the emulator additionally verified the camera path, EXIF removal and plate detection (results labelled "emulator only"). Checks that need real hardware (camera hardware, real GPS) remain BLOCKED because no physical Android device was available; push is blocked because the feature is not in the tested version; face detection and the release build were not executed. **No physical-device result exists in this report.**

### Remaining physical-device checks (exact list)

| ID | What a physical device would verify | Can the emulator verify it? |
|---|---|---|
| AND-12b | Real camera hardware capture | No: the emulator camera is a synthetic scene (AND-12a covers the software path) |
| AND-13 | Real GPS fix and accuracy | No: only a mock fix can be injected (covered by AND-5) |
| AND-14c | ML Kit face/plate accuracy on real photos | Partly: plate/text detection was shown on one synthetic image (AND-14b); real-world accuracy needs real photos |
| AND-15 | FCM push delivery and notification taps | No, and not on `main` at all: client push code is on an unmerged branch |

## 3. Observations from Android testing (not confirmed defects)

| ID | Observation | Evidence | Status |
|---|---|---|---|
| OBS-AND-1 | On the report sheet, while the keyboard is open, the form cannot be scrolled to "Bildirimi gönder". The user must close the keyboard first. Android BACK closes only the keyboard, so data is not lost. | `android-obs-keyboard-hides-submit.png` | Usability observation (Low). Not filed as a defect. |
| OBS-AND-2 | After sign-in, the header chips and the "Sorun bildir" FAB stayed invisible for more than 2 minutes, although pins had loaded. Both are rendered with delayed Reanimated `entering` animations (`src/app/(tabs)/index.tsx`). Controlled relaunches: with system animations disabled (reported to the app as reduced motion), **1 of 10** launches were missing the FAB; with default animations, **0 of 4**. | `android-susp-fab-missing.png`, `android-susp-fab-missing-experiment.txt` | **Suspected, low reproducibility.** The link to reduced motion is not proven. Needs more runs before filing. If confirmed, users with "Remove animations" enabled could not report issues. |
| OBS-AND-3 | ML Kit plate masking (AND-14b): the auto-mask covers the plate text, but the blurred outline of the first digit ("3") remains faintly visible at the mask's left edge; the door-number text "KAPI NO 12" in the same image was not auto-masked. The editor itself warns that automatic detection cannot catch everything and asks the user to mask door numbers manually, so the second point matches the stated design. | `android-emu-mlkit-01-plate-auto-masked.png`, `android-emu-mlkit-02-mask-edge-crop.png` | **Suspected (1 synthetic case).** The digit is not legible; real-world impact is unknown. Not filed as a defect. |
