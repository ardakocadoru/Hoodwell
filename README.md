# Hoodwell

A mobile app where residents report street problems on a map, staff answer and close those reports, and water and
power outages are shown only to the neighbourhood they affect. One codebase for iOS and Android; a web build of the same
code runs on the live demo page.

**Live demo: https://hoodwell.netlify.app**

No install, no account and no time limit. The **Start the app** button on the page opens the app inside the phone
frame on the page (on a phone it opens full screen: https://hoodwell.netlify.app/app/). It is a web build of the same
code as the phone app and is connected to the live Supabase backend. Pick one of the demo accounts on the sign-in screen
and tap **Sign in**. The app follows the TR/EN switch on the page. Adding photos only works on the phone: face and
licence plate masking runs on the device, so it is turned off in the browser.

This repository covers:

- Resident and staff sign-in, screens that depend on the account's role
- Home screen: neighbourhood info, live weather, the Muhtar avatar and chat (Nermin Hanım or Rıza Bey; answers need
  `ANTHROPIC_API_KEY` on the server). The character is picked on the Profile screen; the default is Nermin Hanım
- Reporting a problem from the map, shown as a pin on the map
- Problem management: Open → In review → Resolved, with the staff reply and history
- Outage management: posting water and power outages, visible only to residents of that neighbourhood

---

## Contents

1. [Tech stack](#tech-stack)
2. [Requirements](#requirements)
3. [Setup (step by step)](#setup-step-by-step)
4. [Environment variables and secrets](#environment-variables-and-secrets)
5. [Running the app](#running-the-app)
6. [Demo accounts and demo flow](#demo-accounts-and-demo-flow)
7. [Supabase (backend)](#supabase-backend)
8. [Security model](#security-model)
9. [Project structure](#project-structure)
10. [Development rules](#development-rules)
11. [Common problems](#common-problems)
12. [Before going live](#before-going-live)

---

## Tech stack

| Layer | Choice |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, TypeScript, Expo Router (native tabs, form sheet) |
| UI | Reanimated 4, Liquid Glass (`expo-glass-effect`, iOS 26), SF Symbols / Material Symbols, Bricolage Grotesque + Geist fonts |
| Map | Mapbox Standard style (`@rnmapbox/maps`): 3D buildings, light that follows the time of day, heatmap, outage areas |
| Backend | Supabase: Postgres + PostGIS, Row Level Security, Realtime |
| Web demo | `react-native-web` + `mapbox-gl`; static hosting on Netlify (`site/`) |
| Weather | Open-Meteo (no key needed) |
| State | Zustand |

Neighbourhood boundaries come from OpenStreetMap (© OpenStreetMap contributors, ODbL).

---

## Requirements

| Tool | Version | Note |
| --- | --- | --- |
| macOS | current | Required for the iOS build |
| Xcode | 16 or later | An iOS 26 simulator (Xcode 26) is recommended for the Liquid Glass look |
| CocoaPods | 1.16+ | `brew install cocoapods` |
| Node.js | 20 or later | Check with `node -v` |
| Android Studio | current | Android only. The Android build has not been tested yet |

> **It does not run in Expo Go.** Mapbox contains native code, so the app is built as a *development build*.
> The `npx expo run:ios` command below does this for you.

---

## Setup (step by step)

### 1. Clone the repository

```bash
git clone https://github.com/ardakocadoru/Hoodwell.git
```

```bash
cd Hoodwell
```

### 2. Install dependencies

```bash
npm install
```

The `.npmrc` in the repository sets `legacy-peer-deps=true`, which avoids a peer dependency conflict in one package.
Don't delete it.

### 3. Create the environment file

```bash
cp .env.example .env
```

Then fill in `.env`. The next section explains where each value comes from.

### 4. Make sure the terminal uses UTF-8

If the terminal isn't UTF-8, CocoaPods fails with `Unicode Normalization not appropriate for ASCII-8BIT`.
Add this to your `~/.zshrc` once:

```bash
echo 'export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8' >> ~/.zshrc
```

Then open a new terminal.

### 5. First build

```bash
npx expo run:ios
```

The first build takes 5–15 minutes (Mapbox and React Native are compiled). Later launches take seconds.
When it finishes, the app opens in the simulator on the sign-in screen.

---

## Environment variables and secrets

**The `.env` file is never committed** (it is in `.gitignore`). Share the values inside the team in a direct message
or a password manager; don't paste them into a Slack channel, an issue or the code.

| Variable | What it is for | Where to get it |
| --- | --- | --- |
| `EXPO_PUBLIC_MAPBOX_TOKEN` | Map | Anyone can get a free token: [account.mapbox.com](https://account.mapbox.com/access-tokens/) → *Default public token* (starts with `pk.`) |
| `EXPO_PUBLIC_SUPABASE_URL` | Backend address | For the shared demo project, ask Arda. For your own project: Supabase → Project Settings → API |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Backend client key | Same place: the *publishable* (`sb_publishable_…`) or *anon* key |
| `EXPO_PUBLIC_SHOW_DEMO_ACCOUNTS` | Demo account shortcuts on the sign-in screen | `1` for the demo, `0` in production |

Good to know:

- Values that start with `EXPO_PUBLIC_` are built into the app. Only keys **meant for the client** go here
  (Mapbox public token, Supabase publishable/anon key).
- The Supabase **service_role / secret** key never goes into the app or this repository. This project doesn't need
  it; demo data is loaded with SQL.
- If you leave the Supabase variables empty, the app runs on **on-device demo data**: the same permission rules,
  the same demo accounts, no internet needed. Useful for working on the UI without backend access.

---

## Running the app

| What you want to do | Command |
| --- | --- |
| iOS, the first time or after adding a native package | `npx expo run:ios` |
| Android | `npx expo run:android` |
| Only JavaScript changed (day-to-day work) | `npm start` |
| Type check | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit tests (photo rules, duplicate reports, outage area) | `npm test` |
| Dependency and config check | `npx expo-doctor` |

When a plugin in `app.json` changes, or a package with native code is added with `npx expo install`, rebuild with
`npx expo run:ios`. The `ios/` and `android/` folders are generated and not committed; don't edit them by hand.

When `.env` changes, restart Metro with a clean cache:

```bash
npx expo start --clear
```

### Moving the simulator's location to İstinye

The “You” marker on the map only shows when the location is inside the pilot neighbourhoods:

```bash
xcrun simctl location booted set 41.1152,29.0538
```

---

## Demo accounts and demo flow

The password for every demo account is `hoodwell-demo`. Tapping a shortcut on the sign-in screen fills in the fields.

| Email | Role | What it shows |
| --- | --- | --- |
| `sakin@hoodwell.test` | Resident · İstinye | Reports a problem and follows the result |
| `sorun@hoodwell.test` | Problem management only | Reviews, answers and closes reports |
| `kesinti@hoodwell.test` | Outage management only (İstinye, Emirgan) | Posts water and power outages |
| `emirgan@hoodwell.test` | Resident · Emirgan | Shows that İstinye's outage is not visible to them |
| `kontrol@hoodwell.test` | Resolution review only (4 neighbourhoods) | Approves or rejects the fix the problem manager sends |

These accounts are for the demo only; they are deleted before going live.

### Presentation order (as in the demo report)

1. Sign in as **sakin@** → the map flies from the city down to İstinye. The Muhtar, the weather and the number of open
   problems are shown.
2. Tap the Muhtar → the assistant's intro screen. The character can be changed under Profile → *Muhtar character*.
   If `ANTHROPIC_API_KEY` isn't set on the server, questions get “Muhtar is currently unavailable.”
3. **Report an issue** → move the map to pick the spot → category + description → send. The pin appears on the map.
4. Profile → Sign out → **sorun@** → Manage → open the report → write what was done and, if there is no photo, why →
   *Send for approval*. Until it's approved, the resident sees the report as “In review”.
5. Sign out → **kontrol@** → Manage → open the report waiting for approval → *Approve and publish* (or *Reject* with a
   reason).
6. Sign out → **sakin@** → the same report shows the staff reply and “Resolved”.
7. Sign out → **kesinti@** → Manage → *Post a new outage* (İstinye, water) → publish.
8. Sign out → **sakin@** → an outage banner at the top, and the map highlights the İstinye boundary.
   Signed in as **emirgan@**, the İstinye outage is not shown.

The same flow works in the browser on the live demo page; the only difference is that adding photos only works on the
phone.

### Resetting the demo data after a rehearsal

- **Connected to Supabase:** run the contents of `supabase/seed.sql` in Supabase → SQL Editor.
  It deletes problems and outages and sets up the demo data again.
- **On-device data:** in the app, Profile → *Reset demo data*.

---

## Supabase (backend)

### Using the shared demo project (recommended)

Get the URL and the publishable key from Arda and put them in `.env`. The schema and demo data are already set up.

### Setting up your own Supabase project

1. [supabase.com](https://supabase.com) → **New project**. Region: *Central EU (Frankfurt)*.
2. In the **SQL Editor**, open the files **in this order** and run their contents:

   | Order | File | What it does |
   | --- | --- | --- |
   | 1 | `supabase/migrations/0001_init.sql` | Tables, triggers, row level security (RLS) |
   | 2 | `supabase/migrations/0002_neighbourhoods.sql` | Boundaries of the four pilot neighbourhoods |
   | 3 | `supabase/migrations/0003_private_helpers.sql` | Moves helper functions to a schema that isn't exposed |
   | 4 | `supabase/migrations/0004_security_hardening.sql` | Fixes from the security review |
   | 5 | `supabase/migrations/0005_…` – `0014_…` | The remaining files, in number order (review role, photos, outage area, notifications, Muhtar assistant and its sources, sync) |
   | 6 | `supabase/seed.sql` | Demo accounts, roles, sample reports and an outage |

3. **Authentication → Sign In / Providers** → turn **off** *Allow new users to sign up*.
   Accounts are created by an administrator.
4. Copy the URL and the publishable key from **Project Settings → API** into your own `.env`.

If you changed the demo data (`src/lib/seedData.ts`, `src/lib/demoAccounts.ts`), regenerate the SQL file:

```bash
npm run seed:sql
```

### Making a new database change

Don't change the schema by hand in the Supabase dashboard. Add a new `supabase/migrations/000N_description.sql` file,
apply it to the shared project and commit the file. That way everyone's database stays the same.

---

## Security model

Permissions are not just hidden buttons; they are enforced **in the database**. Even if someone skips the app and
calls the API directly:

- A problem's status can only be changed through `update_problem_status()`, by an account with the *problem
  management* role in that neighbourhood. Closing requires a description of the fix; a resolved report can't be
  deleted or reopened.
- Adding and updating outages is open only to an account with the *outage management* role in that neighbourhood.
- Residents only see outages for the neighbourhood they are registered in.
- The role table can't be written from the app; nobody can give themselves a role.
- A problem's neighbourhood isn't taken from the user; it is computed from the location with PostGIS. Locations
  outside the service area are rejected.
- Accounts without a neighbourhood profile can't read or write any data.
- The API never tells any user who made a report; the app only learns whether it is “your report”.
- At most 10 reports per person per hour.
- Session tokens are stored on the device in the Keychain/Keystore (`expo-secure-store`).
- Unexpected server errors are never shown to the user as raw messages.

---

## Project structure

```
src/
  app/                      Screens (Expo Router: every file is a page)
    _layout.tsx             Root layout, fonts, session, screen transitions
    sign-in.tsx             Sign-in
    (tabs)/                 Bottom tabs
      index.tsx             Map (home screen)
      neighbourhood.tsx     My area
      manage.tsx            Staff panel (only visible to staff)
      profile.tsx           Profile
    report.tsx              New report form
    problem/[id].tsx        Report details, staff reply and closing
    outage/[id].tsx         Outage details
    outage/edit.tsx         Posting / updating an outage
    muhtar.tsx              Ask the Muhtar chat
  components/
    map/                    Mapbox map, pins, outage areas, area drawing tool (*.web.tsx: mapbox-gl)
    home/                   Home header, outage banner (swipeable), report preview card
    photo/                  Adding photos, masking preview, gallery and viewer
    ui/                     Design system: Text, Button, Glass, Icon, TextField…
    MuhtarAvatar.tsx        Vector Muhtar character
    AlertHost.web.tsx       Confirm dialogs in the web build (Alert.alert does nothing in a browser)
    SheetCloseBar.tsx       Close bar for detail screens in the web build
  lib/
    backend/                Data layer: supabase.ts (live), local.ts (on-device), shared interface
    store.ts                App state (session, data)
    theme.ts                Colours, fonts, spacing
    catalog.ts              Category, status and outage icons/colours
    i18n/                   Languages: tr.ts (source dictionary), en.ts, language choice
    permissions.ts          Permission checks in the UI
    neighbourhoods*.ts      Neighbourhood boundaries and location helpers
    weather.ts              Open-Meteo client
    photo/                  On-device photo pipeline: resizing, face/plate masking, EXIF checks
    duplicates.ts           Duplicate report rule (35 m, 72 hours) and map grouping
    outageArea.ts           Outage area (GeoJSON / EWKT) helpers
  types/                    Type declarations (e.g. CSS imports in the web build)
modules/
  privacy-detector/         Native module: on-device face and text detection (iOS Vision, Android ML Kit)
locales/                    iOS permission texts and app name (tr/en)
docs/
  contracts.md              Phase 2 interface contracts (RPCs, photos, approval flow, push, Muhtar)
supabase/
  migrations/               Database schema (applied in order)
  tests/                    Permission and flow tests (run in the SQL Editor, they don't change data)
  seed.sql                  Demo data (generated file, don't edit by hand)
scripts/
  build-seed-sql.ts         seed.sql generator
  build-web-demo.sh         Builds the app's web version into site/app/
site/                       Live demo page (hoodwell.netlify.app): plain HTML/CSS/JS
  app/                      The app's web build (not in git, generated with the command below)
  _headers, _redirects      Netlify security headers; /fn/* → Supabase Edge Functions, /app/* → web app
```

To update the demo page, first build the app's web version into `site/app/`, then upload the `site/` folder to the
Netlify project again (Netlify → Deploys → drag and drop the folder):

```bash
./scripts/build-web-demo.sh
```

Netlify's drag-and-drop upload skips folders named `node_modules`, so the script moves that folder to
`assets/vendor/` (the old path is redirected in `site/_redirects`). `HOODWELL_WEB_BASE` only affects the web build;
phone builds and the dev server never see it.
Web-only files end in `.web.tsx` / `.web.ts` (map, date field, confirm dialog, session storage).
Muhtar calls from the browser go through Netlify's `/fn/` path to Supabase, so the Edge Function needs no CORS setup.

To add a new screen, create a file under `src/app/`; the route is created automatically.
Keep code that isn't a screen (components, helpers) outside `src/app/`.

---

## Development rules

- **Branches:** don't commit directly to `main`. Open a branch for each piece of work (for example
  `feature/map-filter`) and merge it with a pull request.
- **Adding packages:** use `npx expo install <package>` instead of `npm install`; it picks the version that matches
  the SDK.
- **Before committing:** `npm run typecheck` and `npm run lint` must pass.
- **Colours and fonts:** use the values in `src/lib/theme.ts` instead of writing colour codes directly.
- **Icons:** no emoji. Give the `Icon` component an SF Symbol name and add the Android equivalent to the list in
  `src/components/ui/Icon.tsx`.
- **Text:** don't write text directly in screens. Add every string to `src/lib/i18n/tr.ts` first, then to
  `src/lib/i18n/en.ts`, and use it in the screen with `const t = useT();`. `en.ts` is tied to the `Dict` type, so
  TypeScript fails if a translation is missing. Code and variable names are in English.
- **Language:** the app works in Turkish and English. On first launch it follows the phone's language; it can be
  changed with the TR/EN button on the sign-in screen or under Profile → Language, and is saved on the device.
  Report and outage descriptions written by users are not translated; they appear in the language they were written in.
- **Secrets:** nothing that contains a key, token or password is committed. If one is pushed by mistake, replace the
  key right away; removing it from history alone is not enough.

---

## Common problems

| Symptom | Fix |
| --- | --- |
| `Unicode Normalization not appropriate for ASCII-8BIT` during `pod install` | Setup step 4: make the terminal UTF-8 |
| “A Mapbox token is required for the map” instead of the map | Add `EXPO_PUBLIC_MAPBOX_TOKEN` to `.env`, then `npx expo start --clear` |
| The app opens but JavaScript doesn't load / “Could not connect” | Start Metro with `npx expo start --localhost`, then reopen the app in the simulator |
| `Cannot find native module …` | A new native package was added; rebuild with `npx expo run:ios` |
| “This version can’t mask photos” when adding a photo | The app was built before `modules/privacy-detector` was added; rebuild with `npx expo run:ios` |
| `ERESOLVE` during `npm install` | Make sure the `.npmrc` file is in place |
| Sign-in: “Incorrect email or password.” (with the right details) | Check the Supabase values in `.env`; you may be connected to the wrong project |
| No “You” marker on the map | Move the simulator's location to İstinye (command above) and allow location access |
| The phone on the live demo page stays empty | `site/app` is missing or contains `node_modules`: rebuild it with `./scripts/build-web-demo.sh` and upload the whole `site/` folder |
| The map is empty on the live demo page | The Mapbox token's URL restrictions must include `hoodwell.netlify.app` |
| Turkish characters break when pasted into the simulator | This comes from the simulator's clipboard, not the app; type them on the keyboard |

---

## Before going live

- [x] New user sign-up is turned off in Supabase
- [ ] `EXPO_PUBLIC_SHOW_DEMO_ACCOUNTS=0`
- [ ] Demo accounts deleted or their passwords changed
- [ ] Mapbox token recreated with only the scopes it needs and restricted to the app ID (a separate token for the web demo, restricted to `hoodwell.netlify.app`)
- [ ] Android build tested
- [ ] KVKK (Turkish data protection law) privacy notice and terms of use added
