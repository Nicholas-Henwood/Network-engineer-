# Cold Aisle: build plan for Phase 2

**Status:** approved 2026-12-21. Your answers are in section 7.
**Covers:** Phase 2 from `docs/SPEC.md` section 8: Acts 0, 2 and 3, the packet tracer, the fault library, the facility power chain (UPS, generators, ATS) and the floor-plan overlays. Section 7 has one question about the rest of Act 1.
**Builds on:** `main` (Phases 0–1, merged 2026-12-21). Architecture, libraries and conventions are unchanged from `docs/PLAN.md`; this plan only lists what is new.
**Branch:** `phase-2`, from `main`.

---

## 1. Before Phase 2 starts

Both small branches were merged into `main` on 2026-12-21, before Phase 2 started.

| Branch | What it does | Checked |
|---|---|---|
| `mobile-sizing` | On phones the interface is drawn 1.15× larger: text, buttons, the top bar, the camera's HUD margins, and port targets (44 → 51 px, never below 44). The "Text and button size" setting still scales on top. | Unit tests; full e2e at all three set-ups |
| `android-apk` | `npm run apk` builds an installable APK with Capacitor | Installed on an Android emulator: title, free play, 3D campus, Hall A, and the back button |

---

## 2. What the player gets

Every mission follows the Phase 1 loop: briefing → learn → do → verify (checks plus 2–3 quiz items) → debrief. Every mission must be playable in 2.5D on desktop and on a phone in portrait and landscape.

### Act 0: Day One (orientation), played on the site map and the floor plan

Act 0 becomes the first Act. **Players who have already finished Act 1 keep it**: unlocking is per Act, and a finished mission never locks again.

| # | Mission | What the player does | Where |
|---|---|---|---|
| 0.1 | Badge in | Collect a visitor badge, sign the visitor log, go through the mantrap (one door at a time), meet the escort. A "tailgater" prompt: the right answer is to stop and report. | Site map: the "Security and mantrap" building |
| 0.2 | Safe hands | Put on an ESD strap before touching kit. Ask for a two-person lift for a heavy chassis. Respond to a fire-suppression alarm drill. Spot the coffee cup in the white space. | Floor plan, Hall A |
| 0.3 | The tour | Visit and identify the data-centre spaces of the TIA-942 model: entrance room, main distribution area, horizontal distribution area, equipment distribution area, and the NOC. Place labels on the floor plan. | Site map and floor plan, with the zones overlay |
| 0.4 | Hot and cold | Read the temperature overlay, find the hot spot, and fix its causes: a missing blanking panel and a server mounted backwards. Then watch the temperature settle. | Floor plan with the airflow overlay; rack view |
| 0.5 | Lights flicker | The grid fails. Watch the UPS take the load, the generators start and the ATS transfer, then the return to grid power. The mentor explains each step. Mark what an engineer may touch and what is electrician-only. | Plant room (new view) |

### Act 2: Fibre and optics

| # | Mission | What the player does |
|---|---|---|
| 2.1 | Light match | Fit the right transceiver and lead for a new uplink. Multimode or singlemode, connector type, and the reach the link needs. Wrong pairs don't link, and the reason is shown. |
| 2.2 | Clean, inspect, prove it | A fibre link has high loss. Inspect the end faces with the scope, clean them, re-inspect, then test loss with the light source and power meter against a loss budget. |
| 2.3 | Crossed wires | A new fibre run has no link: the polarity is reversed. Find it with the light source (or visual fault locator), fix it at the panel, and re-test. |
| 2.4 | Dying optic | The switch's optical readings show a transceiver failing. Read the levels on the CLI, swap the optic, and confirm the readings and the link. |

### Act 3: Switching

| # | Mission | What the player does |
|---|---|---|
| 3.1 | Out of the box | Connect a console cable to a new switch. Set the hostname, a management IP on a management VLAN, a user, SSH, and save the config. Then prove that SSH works from the laptop. |
| 3.2 | Three tenants | Create VLANs for three customers, set access ports, and trunk to the second switch. Check that each customer reaches only their own servers. |
| 3.3 | Storm | Someone patched a loop while spanning tree was off. Traffic floods, the counters race, and the NOC is shouting. Use the packet tracer and the counters to find the loop, remove it, turn STP back on, and prove the network is stable. |
| 3.4 | Two is one | Bond a server's two uplinks with LACP. Check that both members are active, then pull one lead and show the server stays up. |

### Shared systems the missions need

- **Packet tracer.** In the tablet and the laptop, step through one frame or packet hop by hop. At each hop it shows the switch's decision: learn, flood, forward, VLAN tag added or removed, blocked by STP. In the scene, the path lights up on the cables.
  - It shows the same engine decisions the simulation makes. It isn't a separate model.
- **Fault library.** Faults described as data (split pair, dirty end face, reversed polarity, failing optic, wrong VLAN, loop, a failed PSU, a missing blanking panel, a backwards server) that missions can inject.
  - **Review shifts** use the library to bring back earlier skills as short incidents (spec section 5). Phase 2 adds a basic version: an unlocked fault, a time box, and a score that doesn't affect mastery.
- **Facility power chain.** Utility → ATS → UPS → distribution → rack PDUs, with generator start and battery runtime. The Phase 1 power engine (PDUs, feeds, breakers) hangs off the new chain.
- **Floor-plan overlays:**
  - airflow and temperature (a heat map per rack, driven by load, blanking panels and orientation);
  - security zones (public, controlled, white space);
  - the plant room.

---

## 3. Engine additions (`src/engine`)

The engine stays pure TypeScript with no rendering imports, deterministic under a seed, and every rule gets unit tests. The figures below are game inputs. Any real-world value is sourced or goes into `docs/VERIFY.md` (section 6).

| Module | New rules |
|---|---|
| `l1/fibre` | Fibre types (multimode OM3/OM4, singlemode OS2); LC duplex connectors (MPO shown but not used in missions); polarity (A-to-B); end-face condition (clean, dust, oil, damaged), which raises loss; link loss = connectors + splices + length × attenuation; link comes up only if the received power is within the optic's range. |
| `l1/optics` | Transceivers as catalogue items: form factor, wavelength, fibre type, reach, transmit and receive power ranges. Compatibility rules. Optical readings for the CLI ("DOM"); a failing optic's transmit power drifts down over game time. |
| `l1/certifier` (extended) | Light source and power-meter loss test against a budget; inspection-scope result per end face; visual fault locator shows continuity and polarity. |
| `l2/vlan` | Many VLANs; access and 802.1Q trunk ports; native VLAN; allowed-VLAN lists; MAC tables per VLAN; a mismatch between the two ends is reported. |
| `l2/stp` | Simplified rapid spanning tree: root election by bridge priority and MAC, port roles and states (forwarding or blocking), convergence after a topology change. With STP off and a loop present, broadcasts multiply each tick until the counters saturate; links stay up but traffic fails. |
| `l2/lacp` | Link aggregation groups: both ends must agree; members join or drop; traffic spreads over active members; losing one member keeps the bond up. |
| `config` | Switch configuration: running vs startup (lost on reload unless saved); hostname; local user; management interface with an IP on a VLAN; SSH on or off; console line. The laptop can SSH to the management IP only if it is reachable and SSH is enabled. |
| `facility` | Utility supply, ATS, UPS (battery charge, runtime at the current load, bypass), generators (start delay, warm-up, load), the transfer sequence, return to utility. Rack PDU feeds draw from it. Scripted events: grid fails, grid returns. |
| `environment` | Rack inlet and exhaust temperatures from the IT load, a missing blanking panel (hot air recirculates) and a device mounted backwards (exhaust into the cold aisle). A simple per-rack model updated each game minute; the temperatures are game values, not a CFD claim. |
| `net/trace` | Records each forwarding decision as an event the packet tracer can step through. |
| `faults` | Fault definitions (data) plus `apply(fault, engine)` and `detect(fault, engine)`, so a check can ask whether the fault is still present. |

**CLI additions** (in our own output wording, as in Phase 1):
- Switch:
  - `configure terminal`, `hostname`, `username … secret`, `interface vlan`, `ip address`, `ip ssh`/`crypto key generate`, `line console`.
  - `vlan` and `name`; `switchport mode access|trunk`, `switchport access vlan`, `switchport trunk allowed vlan`.
  - `spanning-tree mode`, `spanning-tree enable|disable`; `channel-group … mode active`.
  - `show vlan brief`, `show interfaces trunk`, `show spanning-tree`, `show etherchannel summary`, `show interfaces transceiver`, `show running-config`, `show startup-config`.
  - `copy running-config startup-config` / `write memory`, `reload`.
- Laptop: `ssh`, `traceroute`.
- Servers: `ip link` bonding view, and `cat /proc/net/bonding/bond0` in our own layout.

---

## 4. World and UI additions

All new UI follows the larger phone sizing from `mobile-sizing`.

- **Site map:**
  - the "Security and mantrap" building becomes usable for 0.1: a badge reader, the visitor log as a form on the tablet, and mantrap doors as two targets that can't both be open;
  - the plant room becomes a new 2.5D level for 0.5.
- **Plant room view:** a single-line-style diagram drawn in 3D, with the utility, ATS, UPS, battery string, two generators and distribution. Live state from the `facility` engine (load, battery %, generator rpm, ATS position). The electrician-only parts are fenced off with a clear sign; trying to touch them gives the safety lesson, not an action.
- **Floor-plan overlays:**
  - an overlay switcher (none, airflow and temperature, security zones);
  - the heat map is colour plus numbers, so it doesn't rely on colour alone;
  - zone boundaries are drawn with labels.
- **New tools on the belt:** ESD strap (worn state), inspection scope (end-face image with zoom), fibre cleaner, light source and power meter (and visual fault locator), console cable. The belt has 6 slots, so missions load the tools they need and the cart holds the rest.
- **Fibre in the scene:**
  - LC duplex leads in aqua (multimode) or yellow (singlemode);
  - transceivers in SFP cages;
  - the inspection scope shows a generated end-face picture (clean, dust, oil, scratch), drawn with canvas and with no photos.
- **Packet tracer panel:** on the tablet and laptop. Step, play and reset; each hop's decision in words. It highlights the path on cables in the Row and Rack views.
- **Mentor lines:** short text from the mentor during scripted moments (0.5, 3.3). Text only, no voice.
- **Review shift:** a button on the title screen once two or more Acts are done.

---

## 5. Content

All teaching text is our own words, with no copied CompTIA, TIA, vendor or study-guide text.

- **Missions:** 13 (0.1–0.5, 2.1–2.4, 3.1–3.4), plus 3 more for Act 1 if Q1 is yes. Each has a briefing, checks, three hint levels, a debrief with "why" for each check, and a real-world note.
- **Codex:** one page per mission (under 400 words, with an SVG diagram):
  - fibre types and connectors, cleaning, loss budgets, polarity;
  - VLANs and trunks, spanning tree, LACP, console and SSH;
  - TIA-942 spaces, hot and cold aisles, the power chain;
  - site security, ESD and lifting.
- **Quiz:** at least 3 items per mission, mapped to N10-009 objectives.
- **Catalogue:**
  - fictional transceivers and fibre leads;
  - a second switch (A02-SW1) for trunking and the loop;
  - UPS, generators and ATS for JNB1 (fictional ratings).
- **Cast:** the mentor and a security officer, with fictional names checked the same way as Phase 1's (web search, plus CIPC before publishing).

---

## 6. Facts that need sources (go to `docs/VERIFY.md`)

I won't invent these. Each one is written from general knowledge, marked `// VERIFY`, and listed with the document it should be checked against:
- **Fibre:**
  - attenuation per km by fibre type and wavelength;
  - the maximum loss allowed for a mated connector pair and a splice in a loss budget;
  - reach of common 10G and 25G optics over OM3, OM4 and OS2 (IEEE 802.3 clauses);
  - transmit and receive power ranges (vendor datasheets, as typical ranges only).
- **Switching:**
  - default STP bridge priority;
  - RSTP port roles;
  - LACP behaviour (IEEE 802.1Q and 802.1AX).
- **Facility:**
  - the TIA-942 space names and what each one holds;
  - typical generator start-and-transfer times (left as a game value unless there's a source);
  - ASHRAE's recommended inlet temperature range, used only as a teaching reference.
- **Safety:** ESD and two-person lift guidance (an employer health-and-safety source, not a legal claim).

---

## 7. Questions, with your answers (2026-12-21)

You approved everything except deployment ("don't do any Coolify stuff yet, but you can do everything else"), so the suggested answers apply:

| # | Answer |
|---|---|
| 1 | Yes: missions 1.4–1.6 are part of Phase 2 (task P2-12). |
| 2 | Yes: Act 0 comes first for new players; finished missions never lock again. |
| 3 | A basic review shift now; spaced repetition is tuned later. |
| 4 | Yes: add A02-SW1 to rack A02. |
| 5 | **No Coolify deployment for now.** Test on the phone over Wi-Fi or with the APK. |

The questions as asked:

1. **The rest of Act 1.** The spec lists six topics for Act 1, and Phase 1 built three (1.1–1.3). The other three are the OSI/TCP-IP models through what you touched, the cable-management audit, and TIA vs ISO/IEC 11801 terms. Phase 2 in the spec doesn't mention them. **I suggest adding them to Phase 2**, because Act 1 isn't finished without them, and the end-of-Act export reminder only fires when an Act is complete. Yes or no?
2. **Act 0 order.** Act 0 becomes the first Act in the mission list. New players start there, and Act 1 unlocks after Act 0 is finished. Players with Act 1 progress keep it. Okay?
3. **Review shifts.** Is a basic version (section 2) enough for Phase 2, with spaced repetition tuned later? Or do you want it left out until more Acts exist?
4. **Second switch.** Act 3 needs two switches (a trunk, a loop and a second LACP partner). I'll add A02-SW1 to rack A02. Okay?
5. **Coolify.** Once `main` is deployed, should each later phase be deployed after you approve it, so you can test on the iPhone with offline play?

---

## 8. Risks

- **P2-R1. Size.** Phase 2 is bigger than Phase 1: 13–16 missions and five new engine areas. I'll build it in this order and commit at each step: engine → CLI → one Act at a time (0, then 2, then 3) → shared systems. You can review each Act on the branch as it lands.
- **P2-R2. STP and storms in a game engine.** A real storm grows until links saturate. The engine caps it at a "saturated" state and holds it, so the game stays deterministic and doesn't freeze the phone.
- **P2-R3. Facts in paid standards.** As R8 in Phase 1: fibre loss limits and TIA-942 details are in paid documents. They'll be marked `VERIFY` until checked.
- **P2-R4. Phone performance.** The heat map and packet animation add drawing work. Overlays use one texture per floor and update once per game minute. `npm run perf` gains an overlay run.
- **P2-R5. Belt space.** Six slots won't hold every tool in Act 2. Missions load only the tools they use, and the cart carries the spares.
- **P2-R6. WebKit tests.** Playwright's WebKit still won't launch on this PC, so iPhone checks stay manual. Your iPhone 15 runs are the real test.

---

## 9. Tasks

| # | Task | Done when |
|---|---|---|
| P2-01 | Engine `facility` and `environment`; hook PDUs to the facility chain | Unit tests: grid fail → UPS → generator → ATS → return; temperature rises with a missing blank or a backwards server and falls when fixed |
| P2-02 | Engine `l1/fibre`, `l1/optics`, certifier extensions | Unit tests: wrong optic or fibre won't link; dirty end face raises loss; reversed polarity, no link; failing optic drifts |
| P2-03 | Engine `l2/vlan`, `l2/stp`, `l2/lacp`, `config`, `net/trace` | Unit tests for every rule, including storm with STP off, convergence with it on, LACP member loss |
| P2-04 | Fault library and review-shift picker | Unit tests: each fault applies and is detected; fix clears it |
| P2-05 | CLI additions (section 3) | Expected-output tests for every new command, plus abbreviations and errors |
| P2-06 | Plant room level, floor-plan overlays, security building | Every new view can be reached and left in all three set-ups |
| P2-07 | New tools: ESD strap, scope, cleaner, light source and meter, VFL, console cable | Each tool's panel opens and works in all three set-ups |
| P2-08 | Packet tracer panel and path highlight | Steps through a flood, a forward, a trunk tag and an STP block |
| P2-09 | Content: Act 0 (missions, codex, quiz, cast); VERIFY rows | `content:check` passes; headless correct and wrong-path runs |
| P2-10 | Content: Act 2 | As above |
| P2-11 | Content: Act 3 | As above |
| P2-12 | (If Q1 is yes) Act 1 missions 1.4–1.6 | As above |
| P2-13 | End-to-end: each new mission start to finish at desktop, phone-landscape and phone-portrait; keyboard-only run of one mission per Act; screenshots in `docs/screenshots/phase-2/`; perf run with overlays | All pass; screenshots checked for layout problems |
| P2-14 | Name check for new names; docs (README, CONTENT_GUIDE, VERIFY, PERF); commit **"Phase 2: Acts 0, 2 and 3"**; stop and report | |

**Estimate:** 4–6 sessions, about two thirds of the remaining 8–12.
