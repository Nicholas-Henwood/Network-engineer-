# COLD AISLE — Build Spec for Claude Code

> A data centre simulator, played in a zoomable 2.5D view on phones and computers, that takes a complete beginner to job-ready junior network engineer, through a structured course with a defined start, a capstone and a verifiable certificate.

---

## 0. How to use this file (instructions for Claude Code)

Save this file as `docs/SPEC.md` in an empty repo. Then give Claude Code this kickoff message:

```
Read docs/SPEC.md completely before doing anything.
Then:
1. Write docs/PLAN.md: your architecture, folder layout, the libraries and exact versions
   you'll use, and the task breakdown for Phase 0 and Phase 1 only.
2. List any questions or risks you see in the spec.
3. Stop and wait for my approval before writing code.
After I approve, build Phase 0 and Phase 1, run all tests, run the game in a browser
(desktop viewport AND a phone viewport), take screenshots and check that Mission 1.1 can be
played start to finish on both. Then stop and report.
Never start the next phase without my go-ahead.
```

Work rules for every phase:
- TypeScript `strict`. No `any` in the simulation engine.
- The network simulation engine must have **no imports from rendering code**. It gets unit tests (Vitest) for every rule it enforces.
- All learning content (missions, codex pages, quiz items) is **data** in `/content`, validated with `zod` at build time. No hard-coded mission logic in React components.
- Every factual claim in codex or debrief text carries a `sources: []` field (standard, RFC or URL). If you cannot source a number (for example a fibre distance limit), mark it `// VERIFY` and list it in `docs/VERIFY.md` for me to check. Do not invent figures.
- Write all teaching text yourself. **Never copy text from CompTIA, Cisco, TIA, vendor docs or study guides.** Objective IDs may be referenced; wording may not be copied.
- Playwright smoke test for each milestone, run twice: once at a desktop viewport with keyboard/mouse, once at a phone viewport (e.g. 390×844, touch emulation). Load the game, finish the milestone's first mission with scripted inputs.
- Read "Design principle: 2.5D first" (below) and section 10 (South Africa requirements) before designing anything. Those rules apply to every phase.
- Commit at the end of each milestone with a clear message.

---

## Design principle: 2.5D first

The 2.5D view is the game. This principle applies to every phase.

- **The core of the game is a zoomable 2.5D navigation stack:** site map → room floor plan → row view → rack view → device close-up → port (section 4.1). It is the main play space on every device, not a sub-mode you enter from somewhere else.
- **Every mission must be fully playable in 2.5D**, on a phone and on a computer. That covers every lesson, check, incident, quiz and assessment, from Act 0 to the capstone.
- **First-person walking is a later, desktop-only layer** (Phase 4, "Walkable world"). It adds immersion on top of the same scene. It must never be required, and it must never unlock missions, content, scores or achievements that 2.5D players can't reach.
- **One scene, many cameras.** Racks, devices, ports and cables are real 3D models built with React Three Fiber, at real-world scale. Each navigation level is a fixed or orthographic camera looking at that one scene, so the walkable layer can reuse the same models and scene later.
- **One action layer.** All interaction goes through input-agnostic actions (`pickUp`, `connect`, `inspect`, `moveTo` and so on). The 2.5D views, both input types and the future first-person controller all call the same actions, so no mission logic depends on the camera or the input type.

---

## 1. Product vision

**Audience:** South African school leavers, TVET and university IT students, and career changers. Most of them have a phone; fewer have a laptop. Many have capped mobile data and live with power cuts. Design for them first.

**Player fantasy:** you are a new hire at a colocation data centre in Johannesburg (a fictional company and campus; see section 10). You start on day one with a visitor badge and finish as the engineer they call at 2 a.m. when a customer's racks go dark.

**Learning promise:** by the end, a learner can rack and power equipment safely, cable and test copper and fibre, configure switches and routers, build and troubleshoot VLANs, subnets and routing, secure and monitor a network, follow change management, and use a structured troubleshooting method under time pressure.

**Alignment target:** the curriculum maps to the **CompTIA Network+ (N10-009)** objectives, so a finished learner is ready to sit that exam. N10-009 has five domains: Networking Concepts (23%), Network Implementation (20%), Network Operations (19%), Network Security (14%), Network Troubleshooting (24%). The objective map must live in a data file (`/content/objectives/n10-009.ts`) so it can be replaced when CompTIA releases the next version (expected around 2027).

**Physical-infrastructure alignment:** spaces, cabling and labelling follow the concepts of **ANSI/TIA-942-C** (data centre infrastructure, 2024), **TIA-568** (structured cabling), **TIA-606** (administration/labelling) and **Uptime Institute tiers** (redundancy). Because South African projects often specify the international standards instead of, or alongside, the American ones, the codex also teaches **ISO/IEC 11801** (generic cabling) and **ISO/IEC 22237 / EN 50600** (data centre facilities) side by side with TIA, with a short "what you'll see on a SA site" note. We teach the concepts in our own words; we do not reproduce the standards.

---

## 2. Platform and stack (decided, do not change without asking)

**Platform: browser game (installable PWA), one codebase, played in 2.5D on every device.** Reasons: no install, one link to share, runs on school and work laptops and on phones, deploys to my own server, and you (Claude Code) can run it, test it and screenshot it. Steam comes later as a wrapped desktop build of the same code.

Every device plays the same 2.5D navigation stack (see "Design principle: 2.5D first" and section 4.1), with the *same missions, same engine, same scoring*. Only the input differs:

- **Computer mode (keyboard + mouse):** click to go deeper, scroll to zoom, hover for info, keyboard shortcuts, and a full typed terminal.
- **Phone mode (touch; landscape first, portrait works everywhere too):** tap to go deeper, pinch to zoom, long-press for info, big hit targets (minimum 44×44 CSS px), and controls you can reach one-handed.
  - Terminal uses an on-screen command bar with tab-completion chips and a history list, so learners don't have to type every character on a phone keyboard.
  - Subnetting trainer, codex, quizzes and review shifts are fully playable on phones.
  - The only parts that may require computer mode are the capstone build and Act 9 lab, and even those must be completable in phone mode if the device meets the minimum spec. Never block a learner purely because of device type.
- **Walkable world (desktop only, Phase 4):** an optional first-person layer on top of the same scene. It adds immersion only (see section 8).
- The mode is picked automatically (pointer type + screen size) and can be switched in settings.

The mission content format must not care which mode or view is used. Interaction goes through an input-agnostic action layer (`pickUp`, `connect(portA, portB)`, `inspect`, `moveTo(anchor)`). Both input modes and the future first-person controller call the same actions.

| Layer | Choice |
|---|---|
| Build | Vite + TypeScript (strict) |
| 3D | three.js through **React Three Fiber** + `@react-three/drei`; one shared scene, a fixed or orthographic camera per navigation level |
| Physics / collisions (Walkable world, Phase 4 only) | `@react-three/rapier` |
| State | Zustand (game state), separate pure-TS simulation engine |
| UI / HUD | React + Tailwind |
| Terminal | `xterm.js` connected to our own CLI emulator |
| Content validation | zod |
| Tests | Vitest (engine, content), Playwright (end-to-end) |
| Save (Phase 1–4) | IndexedDB via `idb-keyval`, versioned save schema with migrations |
| Static hosting (Phase 0+) | Dockerfile: build, then serve the PWA with nginx; deployable on Coolify |
| Backend (Phase 5+) | Postgres + small Node API (Hono or Fastify), Docker, deployable on Coolify |
| Certificates | Open Badges 3.0 / W3C Verifiable Credential JSON + generated PDF with QR verification link |
| Desktop / Steam (Phase 7) | Electron + `steamworks.js` (achievements, cloud saves) |

**Performance budget (South African learners on low-end laptops, budget Android phones and capped data):**
- Laptop: 60 fps at 1080p on Intel UHD integrated graphics; 30 fps minimum at "Low".
- Phone: 30 fps on a mid-range Android phone that's about three years old (test target: a Mali or Adreno GPU with 3–4 GB RAM; list the reference device in PLAN.md). Keep memory under 400 MB.
- Initial download under 15 MB; each Act's assets loaded lazily and shown with their size before download ("Act 3 needs 8 MB. Download now / on Wi-Fi only").
- A **data saver** setting: low-res textures, no ambient audio streaming, downloads on Wi-Fi only.
- Graphics presets: Low / Medium / High. Instanced meshes for repeated rack gear, baked lighting, no real-time shadows on Low. Phones default to Low.
- Battery: cap frame rate at 30 fps in phone mode and pause rendering when the tab is hidden. Because the 2.5D cameras are fixed, render a new frame only when something changes (camera move, engine update, hover, LED activity).

**Offline-first (power cuts and patchy signal):**
- Installable PWA. Once an Act is downloaded, it plays fully offline.
- Progress is saved locally after every meaningful action (not only at mission end), so a power cut or a dead phone loses at most a few seconds of work. Closing the tab or app and opening it again resumes exactly where the learner left off, with a "Continue" button on the title screen.
- Protect local saves from being wiped by the browser: call `navigator.storage.persist()` after the first mission, and prompt learners to "Add to Home Screen" (some mobile browsers, iOS Safari in particular, may clear storage for sites that are not installed and not visited for a while).
- Before accounts exist (Phases 0–4), add **Export / Import progress**: a downloadable save file plus a short copyable save code (progress and settings only; the evidence log stays in the file), so learners can back up or move to another device. Show a gentle reminder to export after each Act.
- Warn on the title screen if the game is running in a private/incognito window, because nothing will be kept after it closes.
- When the backend exists (Phase 5), progress syncs in the background when the connection returns, with conflict handling (latest timestamp per mission wins; the evidence log is append-only and merged).
- Only the final theory exam and certificate issuing need to be online.

---

## 3. Architecture

```
/src
  /engine        Pure TS network simulator. No React, no three.js.
    /l1          cables, connectors, transceivers, link negotiation, faults
    /l2          MAC tables, VLANs, trunks, STP, LACP
    /l3          IPv4/IPv6, ARP/ND, routing table, static, OSPF (simplified), BGP (simplified, Act 9)
    /services    DHCP, DNS, NTP, NAT, syslog, SNMP, flow export
    /security    ACLs, port security, 802.1X (simplified), firewall zones
    /devices     Switch, Router, Firewall, Server, PDU, Patch panel, Console server
    /cli         Command parser, vendor-neutral IOS-style syntax, Linux host shell
    /faults      Fault injection (dirty fibre, bad crimp, wrong VLAN, duplex mismatch, loop, failed PSU...)
    /trace       Packet tracer: step-by-step path of a packet, with the reason for each hop or drop
  /world         R3F scene shared by every view, 2.5D navigation stack and per-level cameras,
                 interaction, cables, racks, tools
    /walkable    (Phase 4) first-person controller; behind FEATURE_WALKABLE, left out of the default build
  /ui            HUD, tablet, terminal, codex, mission briefing/debrief, menus
  /curriculum    Mission runner, objective checks, scoring, hints, evidence log
  /save          Save schema and migrations
/content
  /objectives    n10-009.ts (objective IDs + short descriptions in our own words)
  /missions      act-0/..., act-1/... (one file per mission)
  /codex         Reference pages (markdown + diagrams), each with sources
  /quiz          Item bank, each item tagged to objective IDs and difficulty
/server          (Phase 5) accounts, progress sync, exam, credential issuing, verification page
/docs            SPEC.md, PLAN.md, VERIFY.md, SOURCES.md, CONTENT_GUIDE.md
```

**Key rule:** the world is a *view* of the engine. Plugging a cable in any view calls `engine.connect(portA, portB, cable)`. The engine decides if the link comes up, at what speed, with what errors. The world shows the port LEDs from engine state. Every mission check reads engine state, never world state.

---

## 4. Core systems

### 4.1 Navigation and interaction (2.5D)

On every device, the main way to play is a **zoomable navigation stack**. Each level is the same 3D scene seen through its own fixed or orthographic camera:

| Level | What you see | What you do there |
|---|---|---|
| 1. Site map | The campus from above: buildings, entrances, the plant room, the NOC, the loading bay | Choose where to go; see site-wide alerts (grid status, open tickets) |
| 2. Room floor plan | One room seen from directly above | See rack positions, aisles, zones and overlays; move the cart; choose a row |
| 3. Row view | A row of racks side-on, with the overhead cable tray above them | Follow cables between racks; choose a rack |
| 4. Rack view | One rack, front or rear | Mount and power equipment, patch cables, apply labels, attach tools |
| 5. Device close-up | One face of one device | Read ports, labels and LEDs; seat transceivers; use console ports and PSUs |
| 6. Port | One port and whatever is plugged into it | Read live state; plug, unplug, inspect, clean and test |

**Controls**
- **Going deeper.** Tap or click to go one level deeper.
- **Zoom and pan.** Pinch or scroll to zoom within a level, and drag to pan. On-screen zoom buttons and double-tap to zoom mean no essential action needs two hands.
- **Going back.** The back button, the back gesture (Android back, iOS edge swipe, browser back) or Esc goes up one level. A breadcrumb trail (for example *Campus › Hall A › Row A › A02 rear › srv-02 › eth0*) jumps straight up several levels.
- **Transitions.** Moving between levels animates the camera. With reduced motion turned on, it cuts instead.

**Rack view requirements**
- **Front and rear.** Front and rear views, with a flip toggle. Most patching happens at the rear.
- **Patching.**
  - Drag a cable end from one port to another.
  - Cables are drawn as smooth curves with slack, routed through the rack's cable managers.
  - When the two ports are too far apart to show both at a usable zoom, the player carries the cable end: pick it up, navigate (zoom out, or go to another rack through the Row view), then place it. Dragging to the edge of the screen pans the view.
- **Between racks.** Cables between racks run through an overhead tray shown in the Row view.
- **Port information.** Hover (mouse) or long-press (touch) shows the port's info, its label, its link LEDs and live engine state.
- **Touch-first.**
  - Minimum hit targets of 44×44 CSS px.
  - Works one-handed in landscape, and is fully usable in portrait. There is no "rotate your phone" screen.
  - A port becomes a target only once the zoom makes its hit area that large; tapping a device before then zooms to it.

**Room floor plan requirements.** This view covers the spatial lessons that first-person walking was going to teach:
- **Airflow.** Hot and cold aisles, with an airflow and temperature overlay driven by the engine. A device mounted backwards shows up as a hot spot in the cold aisle.
- **Racks.** Rack positions, with their IDs.
- **Security zones.** The mantrap, customer cages and locked racks, and who may enter each.
- **Plant room.** UPS, generators and ATS, with live status during power events.
- **Used by:** Act 0 orientation and the Act 6 physical security missions are played in this view.

**Rendering**
- **One scene.** Everything is built with React Three Fiber, using real 3D models of racks, devices, ports and cables at real-world scale (1 unit = 1 metre), in one shared scene.
- **Cameras.** Each level is a fixed or orthographic camera looking at that scene, not a separate 2D drawing. This lets the walkable layer (Phase 4) reuse the same models and scene later.
- **Ready for walking later.** Models must not rely on being seen only from the 2.5D camera angles (no missing back faces or fake depth), so they still look right when someone walks around them.

**Interaction**
- **One action layer.** Interaction goes through the input-agnostic action layer (`pickUp`, `connect(portA, portB)`, `inspect`, `moveTo(anchor)` and so on). The 2.5D views, both input modes and the future first-person controller call the same actions, so no mission logic depends on the camera or the input type.
- **Feedback.** The selected object gets a clear highlight and a context prompt ("Pick up Cat6A patch lead, 2 m").
- **Inventory.** A tool belt (6 slots), plus a cart for bulky items (servers, switches, cable boxes).
  - The cart is moved on the Room floor plan: tap the cart, then a rack position.
  - Its contents appear beside the Rack view.

**Accessibility**
- Remappable keys, toggle instead of hold, subtitles, UI scale and reduced motion.
- Cable colours *always* paired with printed labels, so colour-blind players can play.
- Every level can be used from the keyboard: arrow keys move between targets, Enter goes deeper, Esc goes up.
- Every target has a name that screen readers announce.

First-person walking is not part of this section. It is the Walkable world phase (Phase 4, section 8).

### 4.2 Racks and hardware
- 42U racks with numbered U positions. Equipment snaps to rails, needs the right number of free U, and must be mounted before it can be powered.
- Equipment set: top-of-rack switches (48× 1/10G + 4–8 uplink cages), spine switches, routers, firewall, 1U/2U servers with dual PSUs, storage shelf, patch panels (copper and fibre), console server, KVM, PDUs.
- Power: A and B feeds, PDUs per side, redundant PSUs. Plug both PSUs into the same feed and the mission flags it. Each PDU has a load meter; overload trips a breaker.
- Facility power chain (simulated, visible on the DCIM and in the plant room): utility supply → automatic transfer switch (ATS) → UPS (battery runtime in minutes) → PDUs, with standby diesel generators (start-up delay, fuel level, refuelling) feeding the ATS. Grid failures are a normal event in this game, not a rare one.
- **Electrical boundary:** the player can plug equipment into PDUs, read meters and follow the facility's power procedures. Anything beyond that (opening distribution boards, wiring, breaker panels) is shown as "Electrician only". The player must raise a ticket for the facilities electrician. The debrief explains that in South Africa this work is reserved for qualified, registered electricians under the wiring code (SANS 10142-1).
- Airflow: hot/cold aisle. Mounting a device backwards (exhaust into the cold aisle) raises inlet temperature on the monitoring dashboard and on the Room floor plan's temperature overlay.

### 4.3 Cables, connectors and optics
- Copper: Cat6, Cat6A patch leads with RJ45; console cable (RJ45 to USB).
- Fibre: multimode (OM3/OM4) and singlemode (OS2) with LC connectors; MPO trunks in Act 9.
- Direct attach copper (DAC) and active optical cables.
- Transceivers (SFP+, SFP28, QSFP28) that must match speed, fibre type and wavelength at both ends. Mismatches keep the link down and the debrief explains why.
- Fibre faults: dirty end-faces (must be inspected with the fibre scope and cleaned), wrong polarity, too many connections for the loss budget.
- Copper faults: bad termination, split pairs, length over the channel limit.
- Cables are physical objects with real lengths. Too short and you cannot reach; too long and messy cabling lowers your "tidiness" score.
- Labelling with the label maker using a TIA-606-style scheme the game teaches (rack-U-port). Unlabelled cables cost points in audits.

### 4.4 Tools
| Tool | Use |
|---|---|
| Tablet | Tickets, mission briefings, site map, DCIM (rack elevations), monitoring dashboard, codex |
| Laptop | Console and SSH terminal (xterm.js) into devices |
| Cable certifier / tester | Wire map, length, pass/fail for copper |
| Fibre scope + cleaner | Inspect and clean LC end-faces |
| Light source + power meter | Measure loss in dB against the budget |
| Label maker | Print labels |
| Torch | Read labels in dark areas (night-shift missions) |
| Toner and probe | Trace unknown cables in a messy legacy room |

### 4.5 Network simulation engine
Must be deterministic (seeded random for fault injection) so missions and tests can be replayed.

- **L1:** link up/down rules, auto-negotiation, speed/duplex, error counters, optical receive levels.
- **L2:** MAC learning and ageing, VLANs and 802.1Q trunks, native VLAN, STP (root election, blocking ports, a broadcast storm when STP is off and a loop exists), LACP port-channels.
- **L3:** IPv4 and IPv6 addressing, subnet masks / prefixes, ARP and neighbour discovery, default gateways, static routes, simplified OSPF (single area first), inter-VLAN routing (router-on-a-stick and SVIs).
- **Services:** DHCP (with relay), DNS, NTP, NAT/PAT, syslog, SNMPv3 counters, flow records.
- **Security:** standard and extended ACLs, port security, simplified 802.1X, firewall zones, management-plane hardening (disable telnet, use SSH).
- **Packet tracer view:** pick a source and destination, watch the packet hop through devices with the reason at each step ("dropped: ACL 110 line 20 denies tcp/22"). This is the main teaching tool for anything invisible.

### 4.6 CLI emulator
- Vendor-neutral syntax modelled on the common IOS style so skills transfer: modes (`>` / `#` / `(config)#`), tab completion, `?` help, abbreviations (`sh int status`), `show running-config`, `show interfaces`, `show vlan`, `show ip route`, `show mac address-table`, `show spanning-tree`, `ping`, `traceroute`, `copy run start`.
- Linux hosts: `ip a`, `ip route`, `ping`, `traceroute`, `dig`, `nslookup`, `curl`, `ss`, `ethtool`.
- Every command and its output is written to the evidence log (see 6.2).
- Unknown commands give helpful errors, never silent failure.

---

## 5. Curriculum (structured start and finish)

Each mission follows the same loop:
1. **Briefing:** a ticket on the tablet. Business context first ("Customer X is moving in tomorrow"), then the task.
2. **Learn:** one short codex page (under 400 words, with a diagram) unlocked for this mission. The player can skip it.
3. **Do:** hands-on work in the world and terminal.
4. **Verify:** automatic checks against engine state, plus 2–3 knowledge-check questions tied to the same objectives.
5. **Debrief:** what was right, what was wrong and *why*, time taken, hints used, the objective IDs covered, and a "real-world note" (how this looks on the job).

Hints come in three levels (nudge → method → exact step) and each one lowers the mission score. A mission is **mastered** at 80%+; Acts unlock when their missions are mastered. A spaced-repetition "review shift" brings back earlier skills as quick incidents.

### Act 0 — Day One (orientation)
Played on the Site map and the Room floor plan (section 4.1).
- Site access: badge, mantrap, visitor log, escort rules. Why physical security is part of networking.
- Safety: ESD strap, lifting heavy kit (two-person lift for big chassis), fire suppression alarm drill, no food in the white space.
- Guided tour of the data centre spaces in the TIA-942 model: entrance room, main distribution area, horizontal distribution areas, equipment distribution area, plus the NOC.
- Hot aisle / cold aisle and why it matters.
- Electrical safety and the "electrician only" boundary. What you may and may not touch.
- Your first grid failure: you are on the floor when the lights flicker. Watch the UPS take the load and the generators start, while your mentor explains what just happened.

### Act 1 — Physical layer
- Rack and stack a server: check U space, mount rails, install, A+B power, label.
- Patch a server to a top-of-rack switch through a patch panel. Test with the certifier.
- Find and fix a bad copper patch lead (certifier shows a split pair).
- OSI and TCP/IP models taught through what you just touched.
- Cable management audit: tidy, labelled, correct lengths.
- Standards on site: the same patch job described in TIA terms and in ISO/IEC 11801 terms, and how to read a SA cabling spec that uses either.

### Act 2 — Fibre and optics
- Multimode vs singlemode, connector types, transceiver matching.
- Inspect, clean, re-test. Measure loss against a budget.
- Fix polarity on a fibre run. Replace a failed optic.

### Act 3 — Switching
- Console into a new switch, set hostname, management IP, SSH, save config.
- VLANs for three customers; access ports and trunks.
- Incident: someone patched a loop and STP was disabled → broadcast storm. Find and fix it.
- Bond two server uplinks with LACP.

### Act 4 — IP addressing and routing
- Subnetting trainer (built as a mini-game at the NOC whiteboard), IPv4 then IPv6.
- Inter-VLAN routing. Default gateways. Static routes.
- OSPF between two routers; read the routing table.
- Incident: a server can reach its gateway but not the internet. Use ping, traceroute and the packet tracer.

### Act 5 — Network services
- DHCP with a relay across VLANs, DNS records, NTP sync.
- NAT/PAT on the edge. Port numbers and common protocols.
- Short wireless mission (objective 2.3): Wi-Fi for the NOC and office area. Choose bands and non-overlapping channels, set SSIDs and WPA3, and place access points on the Room floor plan.
- Incident: "the website is down" turns out to be DNS.

### Act 6 — Security
- Physical security audit (tailgating, unlocked rack, unlabelled cable to nowhere), played on the Room floor plan with its security-zone overlay.
- ACLs between customer VLANs, management network separation, SSH only, SNMPv3.
- Port security and 802.1X on an access switch.
- Concepts lesson: defence in depth, zero trust, SASE/SSE (concept only; these are in N10-009).
- Incident: an unknown device appears on a switch port at 3 a.m.

### Act 7 — Operations
- Monitoring dashboard: interface utilisation, errors, temperatures, PDU load, syslog.
- Change management: write a method of procedure (MOP), get approval, work in a maintenance window, roll back if checks fail.
- Documentation: update rack elevations and the IP plan in the DCIM.
- High availability and disaster recovery concepts; Uptime tiers and what "N+1" means in the room you are standing in.
- Power event: lose feed A during maintenance; prove the redundancy works.
- **Grid failure drill (multi-part mission):**
  1. Utility supply drops. The UPS carries the load; check runtime against generator start time.
  2. One generator fails to start. Follow the emergency procedure, tell the NOC, update the customer status page.
  3. A long outage: fuel runs low. Prioritise loads, shed non-critical equipment in the agreed order, request a fuel delivery.
  4. Utility returns. Watch the ATS transfer back, check every device came back cleanly, find the switch that didn't (its config was never saved), and write the incident report.
- Planning for scheduled outages: read a load-shedding-style outage schedule, plan maintenance windows around it, and pre-check fuel and UPS health before each block.

### Act 8 — Troubleshooting under pressure
- Teach the structured troubleshooting method (identify the problem, form a theory, test it, plan, implement, verify, document).
- Night shift: a series of randomised incidents drawn from the fault library, with an SLA timer. Score counts method, not only the fix (did you document? did you verify?).
- The fault library must include power-related incidents (failed UPS battery string, generator fault, devices that don't come back after a power event, a PSU plugged into the wrong feed), not only network faults.

### Act 9 — Modern data centre (advanced)
- Leaf-spine design, ECMP, why we stopped building three-tier networks.
- VXLAN/EVPN at concept level with a small working lab.
- Cloud on-ramp: a private connection from a customer cage to a public cloud provider, VPN backup.
- AI cluster hall: high-density GPU racks, 400G optics, power and cooling limits.

### Optional side track — Industrial / OT field assignment
- A mine or substation control network: the Purdue model, segmentation between IT and OT, why you never "just reboot" a PLC network, ruggedised switches, ring redundancy.

### Capstone — "Go-Live"
1. **Build:** a customer contract (randomised from templates) asks for a small pod: 2 racks, redundant power, ToR switches, routed uplinks, VLAN and IP plan, ACLs, monitoring, full labelling and documentation. The player designs and builds it from an empty cage.
2. **Defend:** a 30-minute on-call shift against that pod with 4 injected faults, one of which is always a grid failure.
3. **Theory exam:** 60 randomised questions from the item bank, weighted by the five N10-009 domains, timed, plus 3 simulation tasks.
Pass = capstone build 80%+, at least 3 of 4 incidents resolved and documented, theory 75%+.

---

## 6. Assessment, evidence and certificates

### 6.1 Honesty rule (important)
The game **does not** call its certificate "accredited". It issues a **Certificate of Completion** and states that the course is aligned to CompTIA Network+ N10-009 objectives. It must never use CompTIA's, Cisco's, TIA's or any other organisation's logos or imply endorsement.

### 6.2 Evidence log
Every mission records a timestamped log: actions in the world, commands typed, checks passed or failed, hints used, quiz answers. The learner can export it as a **portfolio of evidence** (JSON from Phase 1; PDF is added with the certificate work in Phase 5). This matters because South African accredited training providers assess learners through portfolios of evidence, so this export is what would let a provider use Cold Aisle as the practical component of an accredited programme later.

### 6.3 Certificate
- Issued only after the capstone passes, to a verified account (email or cellphone number + name confirmation).
- Open Badges 3.0 credential (JSON, signed) + PDF certificate with unique ID, date, objectives covered, final scores, and a QR code to a public verification page `/verify/:id`.
- Shareable to LinkedIn.

### 6.4 Exam integrity (Phase 5)
- Item bank of at least 400 original questions, at least 3 versions of every objective, randomised order and options.
- Server-side scoring only; the client never receives answer keys.
- Rate limits and retake cooldown (48 hours).

---

## 7. Art, audio and feel
- Realistic proportions, clean stylised look (think "tidy hyper-real" rather than gritty). Mostly procedural geometry for racks, rails, cables and panels; CC0 assets (Poly Haven, Kenney) for props.
- Cables are rendered as smooth tubes along a curve with slack and gravity sag, not physics ropes (performance).
- Port LEDs (link/activity), PSU LEDs and switch status lights must reflect engine state in real time. These are a teaching tool.
- Ambient fan hum that changes per room, door hiss at the mantrap, a satisfying click when an RJ45 or LC seats, a warning beep for wrong transceivers.
- The NOC has big screens showing the live monitoring dashboard from the engine.

---

## 8. Build phases and acceptance criteria

**Phase 0 — Foundations**
Repo, tooling, lint, tests, CI script, content schema with zod, offline-first save system skeleton, PWA setup, a static Dockerfile (nginx) for Coolify, and the input-agnostic action layer. The shared R3F scene with grey-box models, and the touch-first 2.5D navigation stack from site map to rack view: a camera per level, zoom and pan, back button and gesture, front/rear flip. No first-person controller.
✅ `npm test` and `npm run e2e` pass at desktop and phone viewports. On both, the player can go site map → room floor plan → row view → rack view, flip the rack between front and rear, and go back up with the back button or gesture, using touch on the phone viewport and mouse and keyboard on desktop. Initial bundle under 15 MB.

**Phase 1 — Vertical slice (Act 1, missions 1.1–1.3)**
One room, two racks, a ToR switch, a patch panel, two servers, PDUs A/B, patch leads, cable certifier, label maker, laptop terminal with basic switch CLI (with the phone command bar), tablet with tickets and codex. The full navigation stack, including the device close-up and port levels, and the overhead tray in the Row view.
Engine: L1 links, basic L2 (MAC learning, one VLAN), ping between servers.
✅ A new player can finish Missions 1.1–1.3 start to finish, **fully in 2.5D**, on **both** desktop and phone viewports, with briefing, learn, do, verify and debrief. The save survives a reload and a simulated power cut (kill the tab mid-mission, reopen, resume within a few seconds of where they were). The game works offline after first load. Steady 60 fps on Medium in desktop profiling; 30 fps on Low with 4× CPU throttling in a phone viewport.

**Phase 2 — Acts 0, 2, 3** plus the packet tracer, the fault library, the facility power chain (UPS, generators, ATS) needed for Act 0's first grid failure, and the Room floor plan overlays Act 0 uses (airflow and temperature, security zones, plant room).

**Phase 3 — Acts 4–6** plus the subnetting mini-game, full ACL support and the short wireless mission (Act 5, objective 2.3).

**Phase 4 — Walkable world (desktop)**
An optional first-person layer for desktop, built on the same scene, models and action layer:
- **Controller:** WASD and mouse look, crouch (to reach low rack units), sprint in corridors only, collisions with `@react-three/rapier`.
- **Movement:** walking between the same rooms and racks the 2.5D views show.
- **Into the rack view:** facing a rack and pressing a key enters the 2.5D rack view.

It adds immersion only. It must not unlock missions, content, scores or achievements that 2.5D players can't reach. Until this phase is accepted, its code stays behind the build flag `FEATURE_WALKABLE` (default `false`) and is left out of the default build. Phones never download it.
✅ On desktop, a player can walk between every room used in Acts 0–6 and finish any of those missions by walking to racks and entering the rack view. The same missions still pass in 2.5D alone, with identical checks and scores. Phone builds contain no walkable code.

**Phase 5 — Backend:** accounts, background progress sync with conflict handling, server-side exam, certificate issuing, verification page, admin view for instructors (class progress, export portfolios). All POPIA requirements in section 10 must be in place before any real learner data is collected.

**Phase 6 — Acts 7–9, OT side track, capstone, full item bank.**

**Phase 7 — Steam build:** Electron wrapper (including the walkable world), Steam achievements per Act, cloud saves, controller-free check, store page assets.

---

## 9. Reference sources for content (use to write original material, cite in `sources`)
- CompTIA Network+ N10-009 exam objectives (comptia.org): objective IDs and scope only.
- ANSI/TIA-942-C (2024), TIA-568, TIA-606: concepts for spaces, cabling, labelling.
- ISO/IEC 11801 (generic cabling) and ISO/IEC 22237 / EN 50600 (data centre facilities): the international equivalents often used on South African projects.
- SANS 10142-1 (South African wiring code): only to explain why electrical work is reserved for registered electricians. Do not teach electrical installation.
- Protection of Personal Information Act 4 of 2013 (POPIA) and the Information Regulator's guidance: for the data-handling rules in section 10.
- Uptime Institute tier classification (concept level).
- IEEE 802.3 (Ethernet), 802.1Q (VLANs), 802.1D/802.1w (STP/RSTP), 802.1AX (LACP), 802.1X.
- RFC 791 (IPv4), RFC 8200 (IPv6), RFC 826 (ARP), RFC 4861 (ND), RFC 2131 (DHCP), RFC 1034/1035 (DNS), RFC 5905 (NTP), RFC 2328 (OSPFv2), RFC 4271 (BGP), RFC 7348 (VXLAN), RFC 7432 (EVPN), RFC 3411–3418 (SNMP).
- Vendor-neutral free learning to link from the codex as "further study" (links only, no copied text): Professor Messer's free N10-009 course, Cisco Networking Academy free courses, the Fluke Networks learning pages on cabling and fibre testing.

Keep `docs/SOURCES.md` up to date with every source used.

---

## 10. South Africa requirements (apply to every phase)

### 10.1 Devices, data and power
Covered in section 2: phone mode, the performance budget for budget Android phones, data saver, download sizes shown up front, offline-first saves. These are requirements, not nice-to-haves.

### 10.2 Privacy (POPIA)
From Phase 5 the game stores personal information (names, emails or cellphone numbers, progress, evidence logs, exam results). Before collecting any real learner data:
- Collect only what is needed. Phases 0–4 need **no account at all**; everything is stored locally.
- Clear consent screen at sign-up, in plain English, saying what is collected, why, how long it is kept and who can see it (the learner, and their instructor if they join a class).
- A privacy policy page and a named information officer (I'll fill in the details; leave a `TODO` and list it in `docs/LAUNCH_CHECKLIST.md`).
- Learners can download all their data and delete their account from settings.
- Instructors see only learners who joined their class.
- Host the database and learner data in South Africa (my Coolify server in SA, or a SA cloud region). Document where data lives in `docs/PRIVACY.md`.
- No third-party analytics or ad trackers. If usage stats are needed, use self-hosted, cookie-free analytics.
- Passwords hashed with a modern algorithm (argon2id); sessions over HTTPS only.
- Learners under 18 need parental consent: ask for date of birth at sign-up and, if under 18, require a parent or guardian's consent before the account is created.

### 10.3 Money and the real exam
- Any prices shown in the game are in **rand (ZAR)**.
- The codex has a "Getting certified" page explaining the CompTIA Network+ exam in plain terms, and that the exam is expensive in rand. It lists realistic ways to pay for it: employer sponsorship, SETA-funded learnerships, bursaries, and CompTIA's own discount/voucher programmes (link to official pages only; do not hard-code prices, which change). Mark any figure with a "checked on" date.
- The course itself must be fully usable without paying for anything else.

### 10.4 Names, places and tone
- All companies, data centre campuses, customers and people in the game are **fictional**. Do not use the names, logos or branding of real South African operators, ISPs, cloud providers or vendors.
- Settings and situations should feel local: Johannesburg (Gauteng) campus, a Cape Town site for one Act, customers like a fictional bank, retailer, mining company and municipality. Use SA English spelling (centre, fibre, organise) throughout.
- Characters reflect South Africa's people. Names, voices and portraits are diverse and treated with respect; no stereotypes or accent jokes.
- English is the teaching language for v1. Keep all UI and content strings in translation files (i18n-ready) so isiZulu, isiXhosa, Afrikaans and Sesotho glossaries or subtitles can be added later.

### 10.5 Local accreditation readiness
- The portfolio-of-evidence export (section 6.2) is the bridge to QCTO / MICT SETA accredited providers. Keep its format documented in `docs/POE_FORMAT.md` so a provider can map it to their own assessment criteria.
- Never state or imply that Cold Aisle is QCTO-, SETA- or SAQA-accredited unless I add an accreditation agreement to the repo.

---

## 11. Out of scope for now
- Multiplayer.
- VR.
- Real vendor operating systems (we emulate behaviour, we do not run real images).
- Teaching electrical installation work.
