# Cold Aisle: build plan for Phase 0 and Phase 1

**Status:** approved 2026-12-07, with your answers recorded in section 9.1 · revised the same day for the "2.5D first" strategy · Phases 0–1 built; differences from this plan are in section 9.4
**Covers:** Phase 0 (Foundations) and Phase 1 (Act 1 vertical slice, Missions 1.1–1.3). Nothing later.
**Source of truth:** `docs/SPEC.md`. Where this plan and the spec differ, the spec wins until you approve the change. Every difference is listed in section 9.

**Repo and branches:**
- The repo lives at `C:\dev\cold-aisle` (moved out of OneDrive).
- `main` holds only the approved spec and plan.
- Phase 0 is built on `phase-0`, and Phase 1 on `phase-1` (branched from `phase-0`).
- Each phase is merged into `main` only after you've reviewed it. Nothing is pushed.

**Existing code:** none. The repo held only the spec when the strategy changed, so no first-person code needed moving behind `FEATURE_WALKABLE` and nothing had to be adapted to the navigation stack.

---

## 1. Summary

- **One codebase.** A single Vite + React + TypeScript app.
- **2.5D is the game.** The main way to play, on every device, is the navigation stack: site map → room floor plan → row view → rack view (front/rear) → device close-up → port. Every Phase 1 mission is fully playable in it on desktop and phone.
- **One 3D scene, a camera per level.** Everything is drawn with React Three Fiber, using real 3D models at real-world scale. Each navigation level is a fixed or orthographic camera onto the same scene, so the walkable world (Phase 4) can reuse it later.
- **No first-person in Phases 0–1.** There is no walking controller and no physics engine yet.
- **Layers.** A pure-TS simulation engine sits at the bottom. Content, curriculum, game state, the 3D world and the UI sit on top, and imports only point down. Tooling enforces this.
- **One action layer.** Everything the player does, on any device and in any view, goes through the same typed actions (`connect`, `mount`, `moveTo` and so on). The tests use them too, and the walking controller will use them later.
- **Content is data.** Missions, codex pages, quiz items, the equipment catalogue and the site layout live in `/content`. Zod checks them with `npm run content:check` before every build, before tests and in CI.
- **Saves.** The game saves to IndexedDB after every action. The save schema is versioned and has migrations from the first day.

---

## 2. Architecture

### 2.1 Layers and what each may import

| Layer | May import |
|---|---|
| `src/engine` | Nothing outside itself. No npm dependencies at all. |
| `/content` | Engine types, zod |
| `src/curriculum` | Engine, content |
| `src/save` | Engine, curriculum types, idb-keyval, zod |
| `src/game` | Engine, curriculum, save, content, zustand |
| `src/world`, `src/ui` | `src/game` (store selectors and actions), `src/i18n`, React, three.js; engine *types* only |

Enforcement, all of it automatic:
- **Engine compiler settings.** `src/engine` compiles under its own `tsconfig` with `lib: ["ES2023"]` and no DOM types. Engine code therefore cannot use `window`, `document`, `localStorage` or browser timers, even by accident.
- **Lint rule.** An ESLint `no-restricted-imports` rule blocks `react`, `three`, `@react-three/*`, `zustand` and `idb-keyval` in the engine, plus any path outside `src/engine`. The same mechanism keeps React and three.js out of `src/curriculum` and `src/save`.
- **No `any`.** `@typescript-eslint/no-explicit-any` and the `no-unsafe-*` rules are errors in the engine, curriculum and save code.
- **Architecture test.** A Vitest test scans every engine import as a second guard.

### 2.2 Simulation engine (`src/engine`)

**State is plain, JSON-safe data.** One `EngineState` object holds devices, ports, cables, links, MAC tables, counters, test records, the clock and the PRNG state. It contains no Maps, Dates or class instances, so it can be saved as-is.
- An `Engine` class wraps the state, and every change goes through its methods.
- Each change increases a `revision` number and emits typed events, for example `linkUp`, `linkDown`, `macLearned`, `powerChanged`, `breakerTripped` and `certifierResult`.
- The 3D views and the UI re-read state when `revision` changes.

**Deterministic.** The engine never uses `Math.random` or `Date.now`.
- **Randomness** comes from a small seeded PRNG (sfc32, about 20 lines, written by us), and its state is part of `EngineState`.
- **Time** is a virtual clock that only moves when `engine.advance(ms)` is called.
- The same seed plus the same actions always gives the same result. Tests and replays rely on this.

**Results, not exceptions.** Every operation returns either `{ ok: true, … }` or `{ ok: false, reason, detail }`.
- `reason` is a code such as `connector-mismatch`, `cable-too-short`, `u-occupied` or `rails-missing`.
- The UI, the hints and the debrief turn those codes into words through i18n. The engine never contains English sentences.

**Folders.** The engine has the spec's folders (`l1`, `l2`, `l3`, `services`, `security`, `devices`, `cli`, `faults`, `trace`) plus three new ones:
- `core`: ids, PRNG, clock, events, results and serialisation.
- `physical`: racks, U positions, rails, mounting, orientation, port positions, cable managers, the overhead tray, cable routes and labels.
- `power`: PDUs, feeds, outlets, PSUs, load and breakers. UPS, ATS and generators are added in Phase 2.

Folders that later phases need are created now with only a README line.

**Phase 1 rules.** Each rule gets its own unit tests.
- **Physical**
  - Racks are 42U.
  - A device needs enough free, contiguous U and a rail kit at that position before it can be mounted.
  - The engine records which way a device faces (intake to the cold aisle or not).
  - A device must be mounted before it can be powered.
- **Cable routes**
  - For any two ports, the engine works out the route a cable must follow: out of the port, through the rack's horizontal and vertical cable managers, and, between racks, up into the overhead tray and back down.
  - The route gives both the **length needed**, which the engine uses for "too short" and tidiness, and the **waypoints**, which the 3D view uses to draw the curve.
  - One calculation therefore decides both the rules and the picture, so the two can't disagree.
- **Power**
  - Each PDU belongs to feed A or B and has outlets, a load meter and a breaker rating.
  - A device is on if at least one of its PSUs has live power.
  - Power is "redundant" when the PSUs are on different feeds.
  - Overloading a PDU trips its breaker.
  - Ratings are properties of the fictional equipment in the catalogue.
- **L1**
  - **Connectors:** a plug only fits a matching port (RJ45; C13/C14 power).
  - **Patch panels:** a panel passes a front port through to the permanent link behind it.
  - **Channels:** the engine walks port → lead → panel → permanent link → panel → lead → port to find the complete channel.
  - **Link up** needs all of these:
    - both ends are powered and administratively up;
    - the channel is complete and within the length limit;
    - there is a common speed. The link runs at the highest speed both ends and the cable category support.
  - **Faults** change behaviour. With a split pair the link comes up, but it generates CRC errors and packet loss, drawn from the seeded PRNG.
- **Certifier**
  - **Two tests:** a patch-lead test (both ends of the lead into the tester) and a link test (main unit at one end, remote unit at the other).
  - **Output:** a wire map, a length, and pass or fail with a reason.
  - **Records:** results are stored as test records, as real certifiers do, so missions can check them.
- **L2**
  - MAC learning, with ageing on the virtual clock.
  - Flooding of broadcast and unknown-unicast frames.
  - One VLAN (VLAN 1) and per-port counters.
- **L3, only what ping needs**
  - Hosts with one IPv4 address and mask, an ARP cache and ICMP echo.
  - Ping walks frames through the real forwarding path and applies L1 errors, so a bad lead shows up as packet loss.

**CLI (`src/engine/cli`).** The CLI is part of the engine, so it can be unit-tested and has no UI code.
- **Command tree.** A declarative tree (keywords, argument types, help-text keys and a handler for each command) drives parsing, unique-prefix abbreviations (`sh int stat`), `?` help and completion.
- **Shared completion.** One `complete(input)` call feeds both tab completion in xterm and the chips on the phone command bar.
- **Switch commands in Phase 1:**
  - modes and navigation: `enable`, `disable`, `configure terminal`, `exit`, `end`;
  - configuration: `interface <id>`, `description`, `shutdown` / `no shutdown`, `hostname`;
  - show commands: `show interfaces status`, `show interfaces <id>` (with CRC and input-error counters), `show mac address-table`, `show vlan brief`, `show running-config`, `show version`;
  - other: `clear counters`, `ping`, `copy running-config startup-config` and `write memory`.
- **Linux host commands in Phase 1:** `ip a`, `ip link`, `ip neigh`, `ping` (with `-c`), `ethtool <if>`.
- **No silent failure.** Unknown or ambiguous input always gets a specific message, for example `% Ambiguous command: "sh i"` or `% Invalid input detected at '^' marker`.
- **Language.** Device output stays in English, as on real equipment. Help text goes through i18n keys.

### 2.3 Action layer (`src/game/actions`)

Every way of playing calls the same typed actions:

`moveTo(anchor)` · `pickUp(item)` · `drop(item, place)` · `moveCart(position)` · `installRails(rack, u)` · `mount(device, rack, u, orientation)` · `connect(portA, portB, cable)` · `disconnect(cableEnd)` · `powerOn(device)` · `printLabel(text)` · `applyLabel(label, target)` · `useTool(tool, target)` · `inspect(target)` · `openTerminal(device)` · `runCommand(session, line)`

**Where the player is vs what they're looking at.** Two kinds of navigation behave differently:
- **Going into a room, row or rack is a real move.** It calls `moveTo(anchor)`, so location rules (you must be at a rack to work on it; later, badges, the mantrap and locked cages) work exactly the same when the walking controller arrives in Phase 4.
- **Zooming into a device or port only changes the view.** It doesn't touch the action layer.

Each action does five things:
1. Checks the player's own preconditions, for example "is the item in hand?" and "is the player at this rack?".
2. Calls the engine.
3. Writes an evidence-log entry.
4. Schedules an autosave.
5. Returns a result that the UI turns into feedback, for example "Too short: this 1 m lead needs about 1.6 m".

Callers:
- every 2.5D view, with mouse, keyboard or touch;
- the Vitest "headless mission" tests;
- the walking controller, from Phase 4.

### 2.4 Curriculum and content format

**Mission runner (`src/curriculum`).** Each mission is a state machine, `briefing → learn → do → verify → debrief`, saved after every step.

**Checks are data.** A mission lists its checks, and each check uses one predicate type from a fixed library:
- `deviceMounted`, `psusOnDistinctFeeds`, `linkUp`, `channelComplete`;
- `certifierPassed`, `cableLabelled`, `leadLengthTidy`;
- `pingSucceeds`, `countersClean`, `commandRun`;
- the combiners `all`, `any` and `not`.

Each predicate type is a pure function over engine state with its own tests. React components contain no mission logic, and no check can see the camera, the current view or the input type.

One exception: **method checks** read the evidence log instead of engine state. An example is "ran `show interfaces` before swapping the lead". This keeps the spirit of "checks never read world state" and matches how Act 8 will score method (see section 9).

**Hints.** Each check has three hint levels: nudge → method → exact step. Each level used lowers the score by an amount set in `/content/scoring.ts`.

**Scoring.** Proposed default:
- 70%: weighted checks;
- 20%: quiz;
- 10%: tidiness (lead lengths and labelling);
- minus any hint penalties.

A mission is mastered at 80% or more. All these numbers live in content, so you can tune them without code changes.

**Quiz.** Each mission shows 2–3 items from `/content/quiz`, and each item is tagged with objective IDs and a difficulty. These are practice checks, so the answers ship with the game. The real exam (Phase 5) is scored on the server.

**Evidence log.**
- **Contents:** an append-only list of entries with real-world timestamps: actions, commands with their output, check results, hints and quiz answers.
- **Storage:** stored in IndexedDB for each mission attempt.
- **Export:** exported as JSON in Phase 1.
- **Format:** documented in `docs/POE_FORMAT.md` from the start.

**Mission file shape** (illustrative, not final):

```ts
// content/missions/act-1/m1-1-rack-and-stack.ts
export default defineMission({
  id: '1.1',
  act: 1,
  objectives: ['2.4', '3.1'],          // must exist in content/objectives/n10-009.ts
  codex: 'racking-and-power',          // the one Learn page; must exist
  briefing: { ticket: 'SR-1042', from: 'mentor', customer: 'retailer', context: '…', task: '…' },
  scenario: { site: 'jnb1', seed: 1101, setup: [{ op: 'onCart', device: 'srv-02' }], faults: [] },
  checks: [
    { id: 'mounted', type: 'deviceMounted', device: 'srv-02', rack: 'A02', u: 20, weight: 20,
      hints: ['…', '…', '…'], debrief: { pass: '…', fail: '…' } },
    { id: 'a-b-power', type: 'psusOnDistinctFeeds', device: 'srv-02', weight: 25 /* … */ },
  ],
  quiz: ['q.1-1.u-height', 'q.1-1.why-a-b', 'q.1-1.same-feed'],
  debrief: { realWorld: '…' },
  sources: [/* every factual claim in this file */],
});
```

**Validation.** The zod schemas live in `content/schema`. `npm run content:check` runs before every build, before tests and in CI. It validates every content file and checks that:
- every objective ID exists in the N10-009 map;
- every codex page and quiz item a mission refers to exists;
- every device, port, rack and anchor in a check exists in that mission's site;
- every check has exactly three hints;
- every codex page and debrief has a non-empty `sources` list;
- every codex page is under 400 words;
- every mission has 2–3 quiz items.

It also prints an **objective coverage report**: which N10-009 objectives have missions, codex pages and quiz items.

**Codex pages.**
- **Format:** Markdown with YAML front matter (`id`, `title`, `objectives`, `sources`, `diagram`), plus one SVG diagram each.
- **Build step:** pages are compiled to JSON at build time, using `marked` and `yaml` as build-only tools.
- **Result:** no Markdown parser is downloaded to phones.

### 2.5 World: the 2.5D navigation stack (`src/world`)

**One scene.**
- **What's in it:** one R3F `<Canvas>` holding the whole site:
  - the campus blocks;
  - Hall A with its two racks, overhead tray, cart and stock shelf;
  - all the devices, ports, LEDs and cables.
- **Scale:** 1 unit = 1 metre.
- **Ready for walking:** models are full 3D. They don't fake depth or leave out the faces the 2.5D cameras can't see, so the walkable world can reuse them unchanged.

**Model kit (procedural, from the catalogue).**
- **What it builds:** rack frames with U markings and cable managers, device chassis with real port layouts, vertical PDUs with outlets, the overhead tray, the cart and the shelf.
- **Instancing:** repeated parts (rack posts, ports, LEDs, outlets, blanking panels) are instanced meshes, so a 48-port switch costs a few draw calls, not 48.
- **LEDs:** all port and PSU LEDs are one instanced mesh. Its colours update whenever the engine `revision` changes.
- **Cables:** tubes along a smooth curve through the waypoints the engine's route gives, with computed slack. A cable is rebuilt only when it changes.

**Navigation stack.**

| Level | Camera | Phase |
|---|---|---|
| Site map | Orthographic, top-down over the campus | 0 |
| Room floor plan | Orthographic, top-down over the hall | 0 |
| Row view | Orthographic, side-on along the row, overhead tray visible | 0 |
| Rack view | Orthographic, square-on to the rack face, front or rear | 0 |
| Device close-up | Orthographic, tight on one device face | 1 |
| Port | Orthographic, tight on one port, with an info panel | 1 |

- **Level poses.** Each level's camera pose comes from the scene data: for example, rack A02's rear face, or Hall A's floor.
- **Camera control.** Pan, zoom and limits within a level, and the animated move between levels, use drei's `<CameraControls>` with rotation switched off. With reduced motion turned on, the camera cuts instead of moving.
- **Going deeper.** Tap or click a target.
- **Zoom and pan.** Pinch, scroll, on-screen +/− buttons, or double-tap; drag to pan.
- **Going back.** The back button, Esc, or the browser/Android back gesture goes up one level. Every level change adds a browser-history entry, so the system back gesture works as expected. At the site map, back leaves the game, and progress is already saved.
- **Breadcrumbs** (*Campus › Hall A › Row A › A02 rear › srv-02 › eth0*) jump up several levels at once.
- **Front/rear flip** in the Rack view: a button, or the F key. It is an animated half-turn around the rack.

**Picking, hit targets and information.**
- **Picking.** A raycast from the pointer or tap position finds targets. The hovered or selected object gets a highlight and a context prompt.
- **44 px targets.** A port is only a target once the current zoom makes its hit area at least 44×44 CSS px. Until then, tapping a device zooms to it (or goes to its close-up).
  - Each target gets an invisible hit area at least 44 px across, so the small physical port still gets a full-size target.
- **Info card.** Hover (mouse) or long-press (touch) opens a DOM info card next to the target. It shows the port name, its label, LED state and live engine state (link, speed, counters).
- **Text in the scene.** Printed labels and device markings are canvas textures drawn with the phone's own font. There is no font download, and drei's `<Text>` is not used because it fetches a font from the internet by default (see R4).

**Patching and carrying.**
- **Drag:** drag from one port to another when both are on screen. Dragging near the edge of the screen pans the view.
- **Tap-tap:** tap the first port, then the second. This works one-handed and is the most accessible way.
- **Carry the cable end.** When the second port isn't on screen, the player picks up a cable end and keeps it "in hand" while navigating: zoom out, go to another rack through the Row view, then tap the destination port. The held end shows in the HUD with the lead's type, length and label.
- **Between racks:** cables between racks are routed up into the overhead tray, which the Row view shows.

**Floor plan and site map in Phase 1.**
- **Floor plan:** rack positions with IDs, hot and cold aisles labelled, the cart and the stock shelf. The overlays (airflow and temperature, security zones, plant room) are Phase 2, with Act 0.
- **Site map:** Hall A is enabled. The other buildings are shown but locked until their Act.

**Keyboard and screen-reader layer.** A visually hidden DOM list mirrors every target on the current level, with its role, name and state.
- **Keyboard:** arrow keys move between targets, Enter goes deeper or acts, and Esc goes up.
- **Screen readers** announce each target by name.
- **Playwright** reads each target's on-screen rectangle from this list, then taps or clicks the real coordinates.

**Frame rate and battery.**
- **On-demand rendering.** The canvas renders only when something changes: a camera move, an engine update, a hover, or an LED blink, which runs on a slow timer rather than every frame.
- **Phone cap.** Phones cap rendering at 30 fps.
- **Pausing.** Rendering stops when the tab is hidden, or when a full-screen panel (tablet or terminal) covers the scene.
- **Graphics presets.** Low, Medium and High control pixel ratio, antialiasing, shadows (none on Low) and material detail.
- **Lighting.** Phases 0–1 use simple lights with no real-time shadows. Baked lightmaps arrive with real art later.

**Feature flag.**
- `FEATURE_WALKABLE` is a build-time constant, `false` by default.
- Code behind it is removed from the build entirely.
- No walkable code is written in Phases 0–1. The flag exists so Phase 4 has a place to go.

### 2.6 UI (`src/ui`)

General approach:
- React + Tailwind v4.
- Hand-built components with no component library, to keep the download small.
- The phone's own fonts, so there is no web-font download.

Areas:
- **Screens:**
  - title: Continue / New / Import, a private-window warning and an install hint;
  - settings;
  - mission select (Act 1);
  - the mission screens: briefing, learn (codex page), verify (checks and quiz) and debrief.
- **HUD, laid out for one-handed landscape use:**
  - Back button and breadcrumbs, top-left.
  - Within thumb reach, bottom corners:
    - zoom +/− and the front/rear flip;
    - the 6-slot tool belt;
    - the held item or cable end.
  - Objective messages and the mentor's lines as on-screen text.
- **Tablet:**
  - tickets, and a task checklist with hint buttons;
  - codex reader;
  - DCIM rack elevation (read-only; a flat drawing generated from engine state);
  - save export and import.
- **Cart and stock shelf panels:**
  - Tapping the cart or the shelf on the floor plan opens a panel listing what's on it.
  - In the Rack view, the cart's contents appear in a side tray.
- **Terminal:**
  - **Desktop:** xterm.js, loaded only when first opened.
  - **Phones:** the same output pane plus a command bar. The bar has completion chips, a history list and quick buttons for common commands, and typing still works.
- **Accessibility in Phases 0–1:**
  - remappable keys, toggle instead of hold, UI scale and reduced motion;
  - colour plus a printed label on every cable;
  - full keyboard use on every level and in every menu (2.5).

### 2.7 Save, offline and PWA

**Schema.** Save schema v1 (zod) carries a `schemaVersion`. `src/save/migrations/` holds the `v1 → v2 …` functions. Each migration has a unit test that loads a stored example of the old format.

**What is saved**
- Settings.
- Progress: best score and mastery for each mission.
- The active mission:
  - runner state, engine snapshot, inventory and cart position;
  - the current navigation level and target;
  - any cable end in hand;
  - hints used and elapsed time.
- The evidence log, written in separate append-only chunks so each autosave stays small.

**When it saves**
- About 300 ms after every action.
- Immediately when the tab is hidden or closed (`visibilitychange` and `pagehide`).
- Worst case after a power cut: the one action being saved at that moment is lost.

**Resume.** When a mission is in progress, the title screen shows **Continue**. It returns the player to the same mission step, the same view, and the same cable in hand.

**Protecting saves**
- **Persistent storage:** after the first completed mission, the game asks the browser to keep its storage (`navigator.storage.persist()`).
- **Install prompts:** Android gets the standard install prompt. iOS gets short "Add to Home Screen" instructions.
- **Private windows:** the game warns about them using a storage-quota check. This is a soft notice, never a block.

**Export and import**
- **Save file:** a `.coldaisle.json` file with everything in it.
- **Save code:** a short code with progress and settings only (see Q8). It is compressed with the browser's built-in `CompressionStream`, base64url-encoded and has a checksum.
- **Checking imports:** every import is validated with zod and migrated to the current version.

**PWA**
- **Precache.** `vite-plugin-pwa` (Workbox) precaches the app and Act 1, so the game works offline after the first load.
- **Manifest.** It allows any orientation.
- **Updates.** A "New version ready, reload" prompt. The game never reloads in the middle of a mission.
- **Act downloads.** The per-Act download manager ("Act 3 needs 8 MB…", Wi-Fi only) is designed now and built in Phase 2, when there are Act assets worth downloading separately.

### 2.8 Internationalisation

- **UI strings** live in `src/i18n/locales/en/*.json`. They are loaded with i18next and use typed keys.
- **Content text** is written in English inside the content files, which is natural for authors. Every text field has a stable key derived from its location, for example `mission.1-1.briefing.task`.
- **Translations:**
  - `npm run strings:extract` writes all content text to `content/locales/en.json`.
  - Translations later go in `zu.json`, `xh.json`, `af.json` and `st.json`, with the same keys.
  - Missing translations fall back to English.
- **Spelling.** All player-facing text uses SA English spelling. Our own code names use SA spelling too (`fibre`, `centre`). Library names keep their own spelling where an API requires it (`color`).

### 2.9 Testing

| Layer | Tool | What is tested |
|---|---|---|
| Engine | Vitest | At least one test per rule, including cable routes. Expected-output tests for every CLI command. Determinism (same seed and actions give identical state). Save and restore round trips. Minimum 90% line coverage for `src/engine`. |
| Content | Vitest + `content:check` | All content validates; every reference resolves; word limits; sources present. |
| Curriculum | Vitest | Each check type; scoring and hint penalties; mission-step changes. **Headless mission runs:** each mission has a scripted correct solution (all checks pass, mastered) and at least one wrong path (named checks fail with the expected debrief text), run through the action layer against the real engine, with no camera or renderer involved. |
| Save | Vitest + fake-indexeddb | Schema, migrations, autosave on hide/close, export/import, save-code round trip. |
| End-to-end | Playwright | Three Chromium set-ups: `desktop` (1366×768, mouse and keyboard), `phone-landscape` (844×390, touch, mobile) and `phone-portrait` (390×844, touch, mobile). There is also an `iphone-webkit` set-up (WebKit, 852×393, touch), because your test phone is an iPhone 15. It runs the Phase 0 route and Mission 1.1 to catch Safari-engine problems early. Real inputs only: taps, drags, pinches, clicks, scrolls and keys, aimed at the on-screen rectangles the keyboard/screen-reader layer reports. In the `e2e` build only, a read-only test hook (`window.__coldAisle`) lets tests *observe* state; it can't change anything. Desktop also runs one mission using only the keyboard. |
| Performance | Playwright, Chrome with a visible window | `npm run perf`. Desktop: Medium at 1920×1080. Phone: Low at 844×390 with 4× CPU throttling. Records fps during level changes and patching (median and 5th percentile), and JS memory over 20 s of scripted play. |

`npm run ci` runs, in order: lint → typecheck → `content:check` → unit tests with coverage → build → bundle-size check → all end-to-end tests. A GitHub Actions workflow runs the same script. It has no deploy step.

---

## 3. Folder layout

```
/
├─ Dockerfile, nginx.conf, .dockerignore   static build served by nginx (for Coolify)
├─ docs/            SPEC.md, PLAN.md, VERIFY.md, SOURCES.md, CONTENT_GUIDE.md, POE_FORMAT.md,
│                   LAUNCH_CHECKLIST.md (stub), PERF.md, screenshots/phase-0/, screenshots/phase-1/
├─ content/
│  ├─ schema/       zod schemas, defineMission/defineCodex helpers, cross-reference validator
│  ├─ objectives/   n10-009.ts
│  ├─ catalogue/    equipment models: U height, ports and positions, PSUs, power draw, airflow
│  ├─ sites/        jnb1/ (campus, Hall A, racks, cable managers, overhead tray, anchors,
│  │                camera poses per level, pre-installed permanent links)
│  ├─ cast/         names.ts (every fictional company, campus, customer and person, in one place)
│  ├─ missions/     act-1/m1-1-*.ts, m1-2-*.ts, m1-3-*.ts
│  ├─ codex/        act-1/*.md, general/getting-certified.md, diagrams/*.svg
│  ├─ quiz/         act-1.ts
│  ├─ scoring.ts
│  └─ locales/      en.json (generated); later zu.json, xh.json, af.json, st.json
├─ src/
│  ├─ engine/       core/ physical/ power/ l1/ l2/ l3/ services/ security/ devices/
│  │                cli/ faults/ trace/
│  ├─ curriculum/   runner/ checks/ hints/ scoring/ quiz/ evidence/
│  ├─ game/         store (Zustand), actions/, inventory/, mode/, settings/, session/,
│  │                features.ts (FEATURE_WALKABLE), test-hook.ts
│  ├─ save/         schema/ migrations/ storage/ autosave/ export-import/ save-code/ persistence/
│  ├─ world/        scene/ models/ nav/ (levels, cameras, transitions, history) picking/
│  │                a11y/ cables/ overlays/ presets/ audio/
│  │                (walkable/ arrives in Phase 4)
│  ├─ ui/           screens/ hud/ tablet/ terminal/ panels/ components/
│  ├─ i18n/         index.ts, locales/en/*.json
│  ├─ pwa/          service-worker registration, install prompt, private-window check
│  └─ main.tsx, App.tsx
├─ tests/
│  ├─ e2e/          phase-0.spec.ts, mission-1-1.spec.ts, …,
│  │                helpers/ (target, tap, drag, pinch, goTo, back)
│  └─ perf/         perf.spec.ts
├─ scripts/         validate-content.ts, extract-strings.ts, check-bundle-size.ts, make-icons.ts
├─ public/          icons, favicon
├─ .github/workflows/ci.yml
└─ package.json, tsconfig.*.json, eslint.config.js, vite.config.ts, vitest.config.ts,
   playwright.config.ts, .prettierrc, .editorconfig, .gitignore
```

`src/game` (the store and the action layer) is the only top-level folder that is not in the spec's section 3. Unit tests sit next to the code they test (`*.test.ts`).

---

## 4. Libraries and exact versions

I checked these against the npm registry on 2026-12-07.
- All versions are pinned exactly (no `^` or `~`), and the lockfile is committed.
- Node 24 LTS is required (`"engines": { "node": ">=24" }`). This machine has 24.16.0.

**Shipped to players**

| Package | Version | Why |
|---|---|---|
| react, react-dom | 19.3.1 | UI. R3F 9.8 requires React `>=19 <19.4`. |
| three | 0.187.0 | 3D |
| @react-three/fiber | 9.8.2 | React renderer for three.js |
| @react-three/drei | 10.7.9 | `<CameraControls>` (pan, zoom, animated level changes; uses camera-controls 3.x), orthographic camera helpers, `<Html>` for info cards. Imported per module so unused parts are dropped. |
| zustand | 5.1.0 | Game state store |
| zod | 4.6.7 | Content validation (build time) and save-import validation (run time) |
| @xterm/xterm | 6.0.0 | Terminal, loaded only when first opened |
| @xterm/addon-fit | 0.11.0 | Terminal sizing |
| idb-keyval | 6.3.0 | IndexedDB saves |
| i18next | 27.2.11 | Translations |
| react-i18next | 18.0.3 | React bindings for i18next |
| workbox-window | 7.4.1 | Service-worker updates (used by vite-plugin-pwa) |

**Build and test only**

| Package | Version | Note |
|---|---|---|
| typescript | **6.0.3** | Not 7.0.2: typescript-eslint 8.74 only supports TypeScript below 6.1. Move to 7 when typescript-eslint supports it. |
| vite | 8.4.1 | |
| @vitejs/plugin-react | 6.3.1 | Requires Vite 8 |
| tailwindcss, @tailwindcss/vite | 4.3.5 | |
| vite-plugin-pwa | 2.0.0 | With workbox-build 7.4.1 |
| vitest, @vitest/coverage-v8 | 5.1.2 | |
| @playwright/test | 1.65.2 | Matches the Chromium already installed on this machine |
| fake-indexeddb | 6.2.9 | Save tests in Node |
| eslint | 10.16.0 | Flat config |
| @eslint/js | 10.0.1 | |
| typescript-eslint | 8.74.0 | Type-aware strict rules in engine, curriculum and save |
| eslint-plugin-react-hooks | 7.1.1 | |
| eslint-plugin-react-refresh | 0.5.8 | |
| globals | 17.15.0 | |
| prettier | 3.10.2 | |
| tsx | 4.23.15 | Runs the TS scripts in `/scripts` |
| yaml | 2.9.1 | Codex front matter (build time only) |
| marked | 18.4.0 | Codex Markdown to HTML (build time only) |
| @types/react | 19.3.3 | |
| @types/react-dom | 19.3.0 | |
| @types/three | 0.187.0 | |
| @types/node | 24.19.4 | Matches Node 24 |

**Not before Phase 4:** `@react-three/rapier` (collisions for walking). Phones will never download it.

**Deliberately not used:**
- a random-number package (we write our own, so the engine has no dependencies);
- a UI component library;
- web fonts;
- a router;
- a Markdown parser in the shipped game;
- drei's `<Text>` and `useDetectGPU`, because both fetch files from the internet, which breaks offline play;
- analytics of any kind.

**Expected first download for Phase 1:** about 2–3.5 MB before compression. three.js, React and xterm make up most of it. `scripts/check-bundle-size.ts` checks the 15 MB budget against the full precache list, and I'll report the real figure at each milestone.

---

## 5. Reference devices and how performance will be measured

| Target | Reference device | How I measure it on this PC |
|---|---|---|
| Low-end laptop | Intel UHD 620 laptop (8th-gen Core i5 class, 8 GB RAM) | This PC has an Intel Arc iGPU (Core Ultra 7 155H), which is clearly faster than UHD 620. A pass here therefore needs headroom: 60 fps on Medium at 1920×1080 during level changes and patching, **with a median frame time of 8 ms or less**, about twice what the target needs. |
| Phone | Samsung Galaxy A15, 4 GB RAM, Mali-G57 MC2: a common budget-to-mid-range phone in SA, launched around December 2023. `VERIFY` which variant is sold locally. | 844×390 at device pixel ratio 3, Low preset, 4× CPU throttling in Chrome. The GPU can't be slowed down this way, so the real check is on the phone itself (see Q11). |

**Your iPhone 15** is the real-device check for touch, Safari behaviour and feel. It is far faster than the budget target, so the emulated numbers above remain the acceptance test for the low-end target (as agreed in Q11).

**Memory** is reported as JS memory plus three.js's own geometry and texture counts. Browsers don't report total GPU memory, so the 400 MB limit can only be confirmed on a real phone, through Chrome remote debugging.

**Battery.** On-demand rendering means an idle 2.5D view draws almost nothing. The perf run also records frames drawn per idle minute, to prove it.

---

## 6. Phase 0: Foundations — tasks

| # | Task | Done when |
|---|---|---|
| P0-01 | Repo set-up: `.gitignore`, `.gitattributes` (LF line endings), `.editorconfig`, a README (run, test, build), `package.json` with exact versions and scripts. Already done: repo moved to `C:\dev\cold-aisle`; original spec file removed. | `npm ci` works from a clean clone. |
| P0-02 | TypeScript configs (one per layer: engine with no DOM, app, content, scripts, tests). Settings: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `verbatimModuleSyntax`. | `npm run typecheck` passes. A browser call inside the engine fails to compile (tried once, then removed). |
| P0-03 | ESLint and Prettier, with the import rules from 2.1. | A file importing `three` into the engine fails lint. |
| P0-04 | Vitest (engine, content, curriculum and save, with coverage thresholds). Playwright (three device set-ups, `e2e` build, preview server). `npm run ci`. GitHub Actions workflow. | `npm test` and `npm run e2e` pass on the empty skeleton. |
| P0-05 | Content pipeline: zod schemas for objectives, sources, codex, quiz, catalogue, site (including anchors and camera poses), mission and scoring; reference checker; codex build step; coverage report; `content:check` wired into the build. Seed content: the N10-009 objective map, plus one sample mission, codex page and quiz set used only by tests. | Broken content (bad objective ID, missing source, over 400 words) stops the build with a readable message. This is tested. |
| P0-06 | Engine core: ids, PRNG, virtual clock, events, result codes, save and restore of `EngineState`; architecture test. | Determinism and round-trip tests pass. |
| P0-07 | Save skeleton: schema v1, migration runner, IndexedDB storage, autosave with flush on hide/close, Continue, file export/import, save code, persistent-storage request, private-window check. | Save tests pass in Node. Continue appears after a reload in the end-to-end test. |
| P0-08 | PWA: manifest, icons (rendered once from an SVG by a script), precaching, update prompt. | End-to-end: load once, go offline, reload, and the game still starts. |
| P0-09 | App shell: title screen; settings (mode switch, graphics preset, data saver, UI scale, reduced motion, toggle/hold, key remapping); i18n; automatic mode detection (pointer type and screen size); developer fps readout; `features.ts` with `FEATURE_WALKABLE = false`. | The mode is chosen automatically, can be changed, and the choice survives a reload. |
| P0-10 | Action layer with evidence-log and autosave hooks, and the `moveTo` location rules. | Unit tests: every action writes evidence and schedules a save; working on a rack you're not at is refused. |
| P0-11 | Shared scene and grey-box model kit: campus blocks, Hall A shell, Row A with two racks, cable managers and the overhead tray, one grey switch and one grey server with instanced ports and LEDs. Quality presets, on-demand rendering, pause when hidden, 30 fps cap on phones. | Renders at every viewport with no console errors; idle frames per minute are close to zero. |
| P0-12 | Navigation stack, levels 1–4: site map → floor plan → row → rack, with camera poses from the site data; animated transitions (cut with reduced motion); zoom and pan within limits (pinch, scroll, +/− buttons, double-tap); back button, Esc and browser/Android back through history; breadcrumbs; front/rear flip. | End-to-end in all three set-ups: go site map → rack A02, flip, then back up to the site map once with the back button and once with the browser back gesture. Desktop repeats the route with the keyboard only. |
| P0-13 | Picking and the keyboard/screen-reader layer: raycast picking, highlight and prompt, hover/long-press info card, zoom-dependent 44 px targets, the hidden DOM list of targets with their on-screen rectangles. | End-to-end: every target on each level reports a rectangle of at least 44×44 px; long-press (phone) and hover (desktop) show the info card. |
| P0-14 | Rack view patching prototype: connect two grey test ports by drag, by tap-tap and by carrying the end between the two racks; cable drawn along manager and tray waypoints (stub route); edge-pan while dragging; one-handed landscape layout. | End-to-end in all three set-ups: all three ways of connecting work. I'll check the phone screenshots for whether the ports are comfortable to hit (see R1). |
| P0-15 | Static deployment: multi-stage `Dockerfile` (Node build → nginx), with `nginx.conf` for the app fallback, service-worker caching headers and long-lived asset caching. | `docker build` succeeds and the container serves the game, which works offline after first load. |
| P0-16 | Bundle-size check, screenshots, starter docs (VERIFY, SOURCES, CONTENT_GUIDE, POE_FORMAT, LAUNCH_CHECKLIST). Commit **"Phase 0: foundations"** on branch `phase-0`. | The spec's Phase 0 ✅ criteria are met, and the size is reported. |

---

## 7. Phase 1: Vertical slice (Act 1, Missions 1.1–1.3), fully in 2.5D

### 7.1 The slice

**Place:** Hall A at the fictional Johannesburg campus (names to approve in Q9). Row A has two racks side by side, fronts to the cold aisle, with an overhead tray above them.

| Rack | Contents |
|---|---|
| A01 | ToR switch `A01-SW1` at U42: 48× 1/10GBASE-T ports plus 4 SFP+ cages (cages unused until Act 2). Patch panel `A01-PP1` at U41 (24× Cat6A). Server `srv-01` at U20–21 (2U, dual PSU, already running). Vertical PDUs A and B at the rear. Horizontal and vertical cable managers. |
| A02 | Patch panel `A02-PP1` at U42. U20–21 empty, reserved for `srv-02`. Vertical PDUs A and B at the rear. Cable managers. |

**Cabling already in place**
- **Between racks:** ports 1–24 on `A02-PP1` are permanently linked to ports 1–24 on `A01-PP1`. The link runs through the overhead tray (Cat6A, about 6 m), so it is visible in the Row view.
- **`srv-01`** connects straight to `A01-SW1` with a short lead, as servers in the switch's own rack usually do.
- **`srv-02`** will reach the switch through the two panels.

**Props on the floor plan**
- **Cart:** `srv-02` and its rail kit.
- **Stock shelf:** Cat6A leads (0.5, 1, 2, 3 and 5 m), spare Cat6 leads and power cords.

**Tool belt:** tablet, laptop, cable certifier and label maker.

**Simplification:** in Phase 1 the laptop reaches devices over an existing out-of-band management network, which the engine does not simulate yet. Physically connecting a console cable to a switch arrives in Act 3, as the spec plans.

### 7.2 Missions, as they play in 2.5D

**1.1 Rack and stack.** A fictional retailer's new order server must be live before their festive-season sale.
- **Play:**
  1. Read the ticket, and check free U in the tablet's DCIM.
  2. On the floor plan, move the cart to rack A02.
  3. Rack view, A02 front: take the rail kit from the cart tray and fit it at U20.
  4. Drag the server from the cart tray onto U20, choosing which way it faces.
  5. Flip to the rear and plug PSU1 into PDU A and PSU2 into PDU B.
  6. In the server's device close-up, press power.
  7. Print a label and stick it on the server.
- **Checks:**
  - rails present;
  - mounted at U20–21, facing the right way;
  - PSUs on different feeds;
  - powered, with both PSUs healthy;
  - label follows the scheme.
- **Quiz topics:** what a rack unit is; why A+B feeds; what happens if both PSUs share a feed.
- **Objectives:** 2.4, 3.1.

**1.2 Patch it through.** The new server needs its network connection.
- **Play:**
  1. Certify the permanent link A02-PP1:05 ↔ A01-PP1:05. Place the certifier's main unit at one panel, carry the remote unit through the Row view to the other panel, and run the test.
  2. Pick leads of a sensible length from the shelf.
  3. Patch `srv-02 eth0` to A02-PP1:05 in rack A02, and A01-PP1:05 to `A01-SW1 Ethernet1/5` in rack A01.
  4. Label both ends of both leads.
  5. On the laptop, confirm the link with `show interfaces status`.
  6. Ping `srv-01` from `srv-02`.
  7. Find both servers' MAC addresses in `show mac address-table`.
- **Checks:**
  - permanent link certified as a pass;
  - channel complete;
  - link up at 10 Gb/s;
  - labels on both ends;
  - lead lengths tidy;
  - ping succeeds.
- **Quiz topics:** channel vs permanent link; why certify instead of only testing continuity; how a switch learns MAC addresses.
- **Objectives:** 1.5, 2.4, 3.1, 5.5.

**1.3 It's up, but it's slow.** The customer reports slow, unreliable transfers to `srv-01`.
- **Set-up fault:** the lead from `srv-01` to `Ethernet1/1` has a split pair. The link is up, but CRC errors keep rising and pings drop packets.
- **Play:**
  1. In the port view, the long-press card for Ethernet1/1 shows its counters climbing. `show interfaces Ethernet1/1` shows the same.
  2. Ping.
  3. Unplug the lead and certify it: it fails with a split pair.
  4. Replace it with a good lead of the right length.
  5. Certify again.
  6. Label the new lead.
  7. Run `clear counters`.
  8. Confirm there are no new errors and the ping is clean.
- **Checks:**
  - faulty lead out of service;
  - replacement certified;
  - link up;
  - no new CRC errors over a set stretch of game time;
  - 0% ping loss;
  - labelled;
  - **method:** counters or ping were checked *before* the swap (read from the evidence log).
- **Quiz topics:** why a basic continuity tester misses split pairs; which counter points to a layer 1 problem; the first step of troubleshooting.
- **Objectives:** 5.2, 5.5, 5.1, 1.5.

All objective IDs above are subject to the check in R9.

Each mission has one Learn page (under 400 words, with an SVG diagram):
1. "Racking a server: U, rails, airflow and A+B power"
2. "Structured cabling: patch leads, panels, permanent links, channels and labels"
3. "Copper faults: wire maps, split pairs and error counters"

Phase 1 also adds the **"Getting certified"** codex page that the spec's section 10.3 requires: official links only, "checked on" dates, and no hard-coded prices.

### 7.3 Tasks

| # | Task | Done when |
|---|---|---|
| P1-01 | Engine `physical`: racks, U occupancy, rails, mounting, orientation, port positions, cable managers, overhead tray, cable routes (length and waypoints), labels. | Unit tests for every rule. A route between racks goes through the tray, and its length is right. |
| P1-02 | Engine `power`: PDUs, feeds, outlets, load, breaker trip, PSUs, power state, redundancy. | Unit tests for every rule. |
| P1-03 | Engine `l1`: connectors; cables (category, length, condition); patch panels and permanent links; channel finding; link rules; speed negotiation; split-pair errors; counters. | Unit tests for every rule, including the length limit and category vs speed (figures taken from VERIFY.md). |
| P1-04 | Engine certifier: lead test and link test, wire map, length, reasons, stored test records. | A good lead passes; a split pair fails with the right reason; an over-long link fails. |
| P1-05 | Engine `l2` and minimal `l3`: MAC learning, ageing and flooding; VLAN 1; hosts; ARP; ping with L1 packet loss. | Unit tests, including the same packet loss every time under a fixed seed. |
| P1-06 | CLI: parser, abbreviations, `?`, completion, the switch and Linux commands from 2.2, helpful errors. | Expected-output tests for every command, plus tests for ambiguous and unknown input. |
| P1-07 | Curriculum: runner, check library, hints, scoring, quiz, evidence log. | Unit tests; headless correct and wrong-path runs of 1.1–1.3. |
| P1-08 | Content: catalogue, the JNB1 site (Hall A, anchors, camera poses), cast names, Missions 1.1–1.3, codex pages with diagrams, Getting certified page, quiz items (at least 3 per mission, so the 2–3 shown can be drawn at random), full N10-009 objective map, scoring defaults. Fill in `docs/VERIFY.md`, `SOURCES.md`, `CONTENT_GUIDE.md` and `POE_FORMAT.md`. | `content:check` passes. Every figure is either sourced or listed in VERIFY.md. |
| P1-09 | 3D Hall A from the catalogue: real port layouts, PDUs with outlets, cable managers, overhead tray, cart, shelf; LEDs driven by engine state; cables drawn along engine routes with slack. | LEDs change in real time when links come up or go down (checked with an end-to-end screenshot). |
| P1-10 | Navigation stack complete: device close-up and port levels; the Row view showing cables in the tray; the floor plan with rack IDs, labelled aisles, cart and shelf; the site map with Hall A enabled. | Every level can be reached and left in all three set-ups. |
| P1-11 | Rack-view work: fitting rails, mounting from the cart tray with orientation, power cords, plug and unplug (drag, tap-tap, carry), "too short" feedback, labels, placing the certifier's main and remote units, a click when a plug seats (made with Web Audio, so there is no audio file to download). | Every hands-on step in 1.1–1.3 can be done this way in all three set-ups. |
| P1-12 | Inventory: 6-slot tool belt and the held item; moving the cart on the floor plan; the shelf panel. | Unit tests for the belt; cart moves are saved. |
| P1-13 | Tablet: tickets, checklist and hints, codex reader, DCIM elevation, export/import. | Each tablet section opens and closes in all three set-ups. |
| P1-14 | Terminal: xterm on desktop; on phones, the output pane, command bar, chips and history. Sessions to the switch and both servers. | The Mission 1.2 ping can be done on a phone without the on-screen keyboard. |
| P1-15 | Label maker: guided composition that follows the scheme, print, stick on a cable end or a device. | Unit test: a label that breaks the scheme is flagged. |
| P1-16 | Verify and debrief screens; mission select; mastery and unlock state; the export reminder when an Act is finished (unit-tested, because Act 1 isn't finished in Phase 1). | Unit tests for mastery and the export reminder. |
| P1-17 | Save integration: full snapshot after every action, including the view, the cart and any cable end in hand; exact resume; persistent-storage request after the first mission; install prompt. | End-to-end: reloading mid-mission resumes in the same view. "Power cut" test: close the browser mid-mission without giving the page a chance to save, open it again, and the mission resumes within one action of where it was. |
| P1-18 | End-to-end runs of 1.1, 1.2 and 1.3 at `desktop`, `phone-landscape` and `phone-portrait`, plus one keyboard-only desktop run; offline test; screenshots in `docs/screenshots/phase-1/`; performance runs written to `docs/PERF.md`. | All pass, and I've checked the screenshots for layout problems. |
| P1-19 | Web search that none of the approved names (Q9) belong to a real SA company; results recorded in `docs/VERIFY.md`, and a pre-publish name check added to `docs/LAUNCH_CHECKLIST.md`. Confirm the Docker image serves the Phase 1 slice. Commit **"Phase 1: Act 1 vertical slice"** on branch `phase-1`, then stop and report. | |

---

## 8. Out of scope for Phases 0–1 (planned for later phases)

- **Walking:** the walkable world (first-person controller, Rapier collisions). Phase 4, behind `FEATURE_WALKABLE`.
- **Floor-plan overlays:** airflow and temperature, security zones and the plant room. Phase 2, with Act 0.
- **Content:** Act 0 and Acts 2–9.
- **Network topics:** fibre and optics, VLAN configuration, STP and LACP, routing, the packet tracer screen.
- **Facility and props:** the facility power chain (UPS, ATS, generators), the torch, the toner.
- **Downloads and exports:** the per-Act download manager and the PDF portfolio export.
- **Accounts:** accounts and everything POPIA covers. Phases 0–4 collect no personal data.
- **Steam:** the Steam build.

The engine's data model leaves room for VLANs, transceivers and fibre, so Phase 2 won't need a rewrite.

---

## 9. Questions, decisions and risks

### 9.1 Your answers (2026-12-07)

- **Q1. Old spec file:** deleted, because the full spec is saved as `docs/SPEC.md`.
- **Q2. Repo location:** moved to `C:\dev\cold-aisle` before any build work. The old OneDrive folder is empty.
- **Q3. Git:** branches `phase-0`, then `phase-1`. Each is merged into `main` only after your review. `main` starts with one commit holding the approved spec and plan.
- **Q4. Portrait:** works everywhere, as planned. There is no "rotate your phone" screen.
- **Q5. Wireless:** a short wireless mission for objective 2.3 goes in Phase 3 (added to the spec under Act 5). Nothing in Phases 0–1.
- **Q6. Deployment:** a minimal static Dockerfile now (build, then serve the PWA with nginx), so you can deploy the Phase 1 slice on Coolify. The backend Dockerfile waits for Phase 5.
- **Q7. Licence:** none for now (all rights reserved).
- **Q8. Save code:** progress and settings only. The evidence log stays in the export file.
- **Q9. Names:** approved. Before anything is published, I'll check by web search that none of them belong to a real company (task P1-19).
- **Q10. Portfolio:** JSON export now, PDF later (Phase 5).
- **Q11. Real device:** you'll test on your iPhone 15. The emulated numbers count as acceptance for the low-end target.
- **Q12. Reference phone:** the Samsung Galaxy A15 stays.
- **TypeScript 6.0.3:** approved. The no-`any` lint rule stays.

### 9.2 Decisions I've made (tell me if you disagree)

- **D1. TypeScript 6.0.3, not 7.0.2.** typescript-eslint doesn't support 7 yet, and the spec's no-`any` rule needs typed linting.
- **D2. Two patch panels** (one per rack), joined by a permanent link that runs through the overhead tray. The spec's Phase 1 list says "a patch panel", but a panel needs something at the other end of its permanent link. This also gives the Row view something real to show.
- **D3. No console cable in Phase 1.** The laptop uses the out-of-band management network; the console cable arrives in Act 3 with the switch set-up missions.
- **D4. Method checks** (Mission 1.3) read the evidence log, not engine state.
- **D5. Act download manager** in Phase 2. Phase 1 precaches everything, because it is small.
- **D6. VLAN 1** for the single Phase 1 VLAN. The debrief notes that production networks avoid VLAN 1, and Act 3 teaches proper VLANs.
- **D7. One new folder, `src/game`**, which is not in the spec's section 3 list. It holds the store and the action layer, which need a home that is neither world nor UI.
- **D8. Going into a room, row or rack calls `moveTo`.** Zooming into a device or port is view-only. This lets location rules (and later badges, cages and locked racks) behave the same when walking arrives.
- **D9. Cable routes come from the engine.** The same route decides "too short", tidiness and the curve on screen.
- **D10. Camera control with drei's `<CameraControls>`**, with rotation off. It gives pan and zoom limits and smooth level changes without a new dependency.
- **D11. Text in the 3D scene is drawn with the phone's own fonts** (canvas textures), and info cards are HTML. drei's `<Text>` isn't used because it downloads a font from the internet.
- **D12. Additions to your wording in SPEC 4.1.** Neither changes what you asked for; both make the 44 px rule workable:
  - "carry the cable end" for ports that can't both be on screen;
  - "a port only becomes a target once the zoom makes it 44 px".

### 9.3 Risks

- **R1. 44 px targets vs real port sizes.** This is the biggest design risk of the new approach.
  - **The numbers:** ports on a 48-port switch sit roughly 14 mm apart. To give each a 44 px target, a 1U switch has to be drawn about 1,400 px wide, which is wider than a phone held sideways (844 px).
  - **What that means:** on a phone, port work always happens zoomed in (a zoomed Rack view or the device close-up). Patches between distant ports use "carry the cable end", not one long drag.
  - **What I'll do:** P0-14 tests exactly this at phone size, before Phase 1 is built on it. If it feels fiddly, we'll know in Phase 0.
- **R2. Real 3D on budget phones.** Thousands of ports and LEDs, plus readable text, on a Mali-G57-class GPU.
  - **What I'll do:** instancing, on-demand rendering, fewer details at the outer levels (ports drawn as simple shapes on the floor plan and in the Row view), and text as canvas textures or HTML.
  - Real proof needs a real phone (Q11).
- **R3. Accessibility in a 3D canvas** takes more work than plain HTML would. The hidden keyboard/screen-reader layer (P0-13) is how I'll handle it, and the end-to-end tests depend on it, so it can't quietly fall behind.
- **R4. Libraries that reach for the internet.** drei's `<Text>` fetches a font, and `useDetectGPU` fetches benchmark data, both from the internet. Either would break offline play. Neither is used, and the offline end-to-end test would catch any similar slip.
- **R5. The back gesture.** Every level change adds a browser-history entry, so Android back and the iOS edge swipe go up a level.
  - At the site map, back leaves the game. Progress is already saved, but players may still be surprised.
  - History and the in-game level can get out of step, so this is covered by end-to-end tests.
- **R6. Teaching space without walking.** Top-down views can feel abstract for lessons like airflow and security zones.
  - **What I'll do:** clear overlays, animated airflow and the mentor's lines in Phase 2.
  - Worth watching in playtests.
- **R7. Phase renumbering.** Backend, accounts, certificates and the POPIA work moved from Phase 4 to Phase 5, so certificates arrive one phase later than before.
- **R8. Paid standards.** TIA-942-C, TIA-568, TIA-606, ISO/IEC 11801, ISO/IEC 22237, EN 50600 and SANS 10142-1 are paid documents, and I can't read them.
  - Codex text describes the concepts from general knowledge.
  - Every figure goes into VERIFY.md with the clause I believe it comes from.
  - Have someone who knows the field check the content before learners see it.
- **R9. N10-009 objective map.** I'll write the objective IDs and paraphrased titles from what I know. Check them against CompTIA's official objectives PDF; this is listed in VERIFY.md.
- **R10. Very new releases.**
  - Vite 8.4.1 and @vitejs/plugin-react 6.3.1 came out on 2 December 2026.
  - Vitest 5 came out in September 2026, vite-plugin-pwa 2.0 in October 2026, and ESLint 10 earlier in 2026.
  - **What I'll do:** pin exact versions and commit the lockfile. If one of them breaks something, I'll drop to the previous patch release and note it here.
- **R11. 3D in automated tests.** Headless Chromium draws WebGL in software. That is slower, but the results are consistent.
  - Tests compare state and take screenshots for me to review. They don't compare images pixel by pixel.
  - fps numbers only come from runs with a visible window.
- **R12. iOS Safari.**
  - It has no install prompt.
  - It may clear storage for sites that aren't installed (the spec mentions this).
  - It doesn't report the connection type, so "Wi-Fi only" can't be detected and will be treated as unknown/metered.
  - It doesn't allow orientation lock.

  **What I'll do:** manual install instructions, export reminders, and never blocking the player. Because your test phone is an iPhone, I'm adding a WebKit set-up to the end-to-end tests (`iphone-webkit`).
- **R13. Private-window check.** It is a guess based on storage quota and will sometimes be wrong, which is why it is only a warning.
- **R14. Power-cut guarantee.** IndexedDB writes aren't instant, so the action being saved at the moment of a power cut can be lost. That is within the spec's "a few seconds", and the end-to-end test measures it.
- **R15. Phase 1 is large.** It includes engine L1/L2, the CLI, three missions, six navigation levels, touch and mouse/keyboard input, and the PWA. I'll put correctness and completeness ahead of looks: Phase 1 art stays at "grey-box plus" (clean shapes, real port layouts, working LEDs).
- **R16. Two different fps targets in the spec.** Section 2 says "60 fps at 1080p on Intel UHD"; the Phase 1 ✅ says "steady 60 fps on Medium in desktop profiling". I'll use "Medium at 1080p with 2× headroom on this PC" as the Phase 1 test, and leave the Intel UHD number to Q11.

### 9.4 How Phases 0–1 were built differently from this plan

These are the places where the build differs from the plan. Each one keeps the plan's goal; tell me if you'd rather any of them went back.

- **Camera: our own rig, not drei's `<CameraControls>`** (changes 2.5, D10).
  - `src/world/camera` is a small orthographic rig with pan and zoom limits and animated level moves; reduced motion cuts.
  - It was simpler to keep the zoom levels and the 44 px target rule in step without fighting a general orbit control.
  - drei is therefore not imported anywhere, and is removed from the dependencies.
- **Picking: a DOM target layer, not raycasting** (changes 2.5, P0-13).
  - Every target on the current level is a real, transparent `<button>`, laid over its 3D object from the projected bounding box.
  - Mouse and touch are hit-tested against the same rectangles. Keyboard, screen readers and Playwright use the buttons directly.
  - This merges the "hidden DOM list" and picking into one thing, so they can't disagree.
- **Port level is not used yet** (changes 2.5, P1-10).
  - Port work happens in the device close-up, zoomed until each port is a 44 px target. The info card (hover, long-press, or `i` / Shift+F10 on the keyboard) shows what the port level would have shown.
  - The `port` level stays in the save format, so it can be added later without a save migration.
- **The labelling scheme is a game convention** in the style of TIA-606 (`A02-U20-ETH0`, `A02-U20 SRV-02`, both ends on a lead). TIA-606 itself is a paid standard (R8). The codex presents it as this site's own convention ("On this site a port is written as…").
- **Verify fast-forwards game time.** Checks that need traffic (counters moving, a clean link) advance the engine's clock by the time needed, so the learner doesn't wait in real time. The results screen says how much time passed.
- **The ping check runs on a copy of the engine.** Checking "server A can ping server B" doesn't put traffic or ARP entries into the learner's real network.
- **Quiz options are shuffled in the UI** from a seed, so content can always list the right answer first.
- **The power-cut test** copies the browser's storage (IndexedDB included) with Playwright's `storageState` mid-mission and opens it in a new browser. Crashing the tab through DevTools broke the test browser itself.
- **The game clock** ticks once a second while the page is visible and doesn't redraw the scene; only state changes do.
- **iphone-webkit** can't run on this PC: Playwright's WebKit exits at launch (exit code 3236495362), even after reinstalling it. The other three set-ups run, and the iPhone 15 check is manual.
- **Phones draw the interface 1.15× larger** (branch `mobile-sizing`, after your iPhone playtest found it too small).
  - Text, buttons, the top bar and the camera's HUD margins all scale with it.
  - Port targets grow from 44 to 51 px and never drop below 44.
  - The "Text and button size" setting applies on top.
  - Below 520 px wide, the current location gets its own row under the top bar so it always shows in full.
