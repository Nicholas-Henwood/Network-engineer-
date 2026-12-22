# Cold Aisle

A 2.5D data centre simulator that teaches junior network engineering. You work shifts at a fictional colocation campus in Midrand: racking servers, patching, powering up, labelling and fault-finding, on a desktop or a phone, online or off.

There are four acts so far, 19 missions in all:

- **Act 0, Induction:** getting in, safe handling and a hot-swapped power supply, a tour of the site, airflow and a power cut.
- **Act 1, Copper:** racking, patching, testing and fault-finding copper; the OSI layers; a cable audit; the two cabling standards.
- **Act 2, Fibre:** optics and fibre trunks, cleaning and inspecting ends, polarity, and a failing transceiver.
- **Act 3, Switching:** setting up a new switch, VLANs and trunks, a loop, and link aggregation.

Short review shifts bring each skill back in a new place once its mission is done.

Built with Vite, React, TypeScript, React Three Fiber and Zustand. Installable as a PWA; progress is saved on the device.

The full brief is in [docs/SPEC.md](docs/SPEC.md) and the build plan in [docs/PLAN.md](docs/PLAN.md).

## Requirements

- Node.js 24 or later
- For the end-to-end tests: Playwright's Chromium and WebKit (`npx playwright install chromium webkit`)
- For the container: Docker

## Run

```sh
npm ci
npm run dev          # http://localhost:5173
```

## Test

```sh
npm test             # unit tests (engine, content, curriculum, save, game, world)
npm run lint
npm run typecheck
npm run content:check
npm run e2e          # builds the e2e bundle, then runs Playwright: desktop, phone-landscape,
                     # phone-portrait and iphone-webkit
npm run ci           # everything above, plus coverage, a production build and the size check
npm run perf         # scripted play in a visible Chrome window; results go in docs/PERF.md
```

Screenshots from the end-to-end runs are written to `docs/screenshots/`. To run only the Chromium set-ups (Playwright's WebKit doesn't start on some Windows machines), add `--project desktop --project phone-landscape --project phone-portrait`.

## Build

```sh
npm run build        # content check, typecheck, production build into dist/
npm run preview      # serve dist/ on http://localhost:4173
npm run size         # download size against the 15 MB budget
```

### Container (Coolify or any Docker host)

```sh
docker build -t cold-aisle .
docker run --rm -p 8080:80 cold-aisle     # http://localhost:8080
```

The image is nginx serving the static build. `/healthz` returns `ok`. Hashed assets are cached for a year; the service worker and the app shell are always revalidated, so updates arrive on the next visit.

### Android APK

```sh
npm run apk          # → apk/cold-aisle-<version>-debug.apk
```

Wraps the production build in an Android app with Capacitor (`android/`). Needs JDK 21 and the Android SDK (`ANDROID_HOME`, or the default install folder). The APK is signed with the debug key: fine for installing by hand on your own phone (allow "install unknown apps" for the app you open it with), not for the Play Store. In the app there is no service worker; the game files are already on the phone, and updates come with a new APK. The app id `app.coldaisle.game` is a placeholder.

### iPhone

There is no iPhone app file. Open the deployed site (or `npm run preview -- --host` on the same Wi-Fi) in Safari, then Share → Add to Home Screen. Offline play needs the HTTPS site.

## Other scripts

| Script                    | What it does                                                         |
| ------------------------- | -------------------------------------------------------------------- |
| `npm run icons`           | Renders the PWA icons in `public/icons/` from `public/favicon.svg`   |
| `npm run strings:extract` | Writes all content text to `content/locales/en.json` for translators |

## Layout

| Folder           | Contents                                                                   |
| ---------------- | -------------------------------------------------------------------------- |
| `src/engine`     | The simulation: pure TypeScript, no browser or rendering code              |
| `src/curriculum` | Mission runner, checks, hints, scoring, quiz, evidence                     |
| `src/game`       | The store and the action layer between the UI and the engine               |
| `src/world`      | The 3D scene, cameras, navigation levels and the tap/keyboard target layer |
| `src/ui`         | Screens and HUD                                                            |
| `src/save`       | Saves, autosave, export/import, save codes                                 |
| `content`        | All learning content as data, validated with zod                           |
| `docs`           | Spec, plan, sources, figures to verify, content guide, export format       |

## Writing content

See [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md). Every factual claim needs a source; figures not yet checked are listed in [docs/VERIFY.md](docs/VERIFY.md).

## Licence

All rights reserved. All companies, sites and people in the game are fictional.
