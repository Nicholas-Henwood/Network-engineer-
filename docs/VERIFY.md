# Figures to verify

Every figure in the game either carries a source or is listed here. A figure listed here was written from general knowledge and still needs a person to check it against the source named. In code and content such figures are marked `// VERIFY` or carry `verify: true` on their source.

When you check a figure, record the date and the exact document and clause, then move it to **Checked**.

## Open

| # | Figure | Where it is used | Check against | Status |
|---|---|---|---|---|
| V1 | N10-009 objective IDs (1.1–5.5), the scope of each objective, and the domain weights 23 / 20 / 19 / 14 / 24 % | `content/objectives/n10-009.ts`; every mission's objective tags | The official CompTIA Network+ N10-009 exam objectives PDF | Open. Written from general knowledge, 2026-12-07 |
| V2 | One rack unit (1U) = 1.75 in = 44.45 mm | `src/engine/physical/geometry.ts` (`RACK_UNIT_M`); all rack drawing and U positions | EIA-310 (and IEC 60297-3-100 for the metric equivalent) | Open |
| V3 | Reference phone: Samsung Galaxy A15, 4 GB RAM, Mali-G57 MC2 GPU, launched around December 2023 | `docs/PLAN.md` performance targets | Samsung's SA product page; which A15 variant (4G or 5G) is sold locally | Open |
| V4 | None of the fictional names belongs to a real company or person in a way that could confuse: Kestrel Colocation, JNB1 "Kestrel Park", Sunveld Outfitters, Lerato Mokoena, Pieter van der Merwe, Ayesha Patel | `content/cast/names.ts` | Web search and the CIPC company register, before anything is published | **Web search done 2026-12-21; CIPC check still open.** No company called Kestrel Colocation or Sunveld Outfitters found, no SA hosting company called Kestrel, no suburb or estate called Kestrel Park in Midrand. Unrelated uses of "Kestrel": Redcentric's data centre on Kestrel Way, Woking (UK) and Google's planned "Project Kestrel" campus in Kansas City (US). These are a different country and a road or project name, so there's low risk of confusion. The three person names are common SA names: no public figure in data centres or networking found under them. Added in Phase 2: Marula Ledger, Tolbos Freight and Thandeka Mabuza; a web search on 2026-12-21 found no company or public figure under these names. Still to do: a CIPC name search for "Kestrel Colocation", "Sunveld Outfitters", "Marula Ledger" and "Tolbos Freight" (needs a person on the BizPortal or CIPC site) |
| V5 | A twisted-pair channel (port to port, patch leads included) is at most 100 m | `src/engine/l1/links.ts` (`CHANNEL_MAX_M`); links refuse to come up beyond it | ANSI/TIA-568.2-D, channel configuration; ISO/IEC 11801-1 channel | Open |
| V6 | A permanent link (panel to panel, the installed cable) is at most 90 m | `src/engine/l1/links.ts` (`PERMANENT_LINK_MAX_M`); the certifier fails longer links | ANSI/TIA-568.2-D, permanent link configuration | Open |
| V7 | Reach by category: Cat5e carries 1000BASE-T to 100 m; Cat6 carries 10GBASE-T to about 55 m (37–55 m depending on alien crosstalk); Cat6A carries 10GBASE-T to 100 m | `src/engine/l1/links.ts` (`CATEGORY_REACH`); link speed negotiation | IEEE 802.3 clause 40 (1000BASE-T) and clause 55 (10GBASE-T); TIA TSB-155 for Cat6 at 10G | Open. The game uses the 55 m upper figure |
| V8 | Switches age out a learned MAC address after 300 s without traffic from it (a common default) | `src/engine/l1/traffic.ts` (`MAC_AGEING_MS`) | IEEE 802.1Q (default ageing time); one or two vendors' switch documentation | Open |
| V9 | T568A and T568B both pair pins 1-2, 3-6, 4-5 and 7-8; a split pair keeps a straight pin-to-pin map but twists the wrong wires together, so continuity testers pass it while a certifier fails it | `src/engine/l1/certifier.ts` (`GOOD_PAIRS`, `SPLIT_PAIRS`); Mission 1.3; codex "Copper faults" | ANSI/TIA-568.2-D connector pin and pair assignments; a certifier vendor's description of split-pair detection | Open |
| V10 | South African low-voltage supply is nominally 230 V single phase | `content/catalogue/index.ts` (PDU `voltageV`); breaker load = A × V | NRS 048-2 (voltage characteristics); SANS 10142-1 | Open |
| V11 | The official CompTIA Network+ page is https://www.comptia.org/certifications/network, and N10-009 is the current exam version | `content/codex/act-1/getting-certified.md` (link, "checked on" date) | Open the page and confirm both; update the date on the page | Open. Web search 2026-12-21: comptia.org still serves the Network+ page at that path (and locale variants such as /en-us/certifications/network/), and CompTIA's blog gives N10-009 a launch of 20 June 2024, with N10-008 (English) retired in December 2024. Nothing in the search shows a successor exam. A person still needs to open the page before release |
| V12 | Typical installed fibre loss: 3.0 dB/km for OM3 and OM4 at 850 nm, 0.4 dB/km for OS2 at 1310 nm | `src/engine/l1/optics.ts` (`ATTENUATION_DB_KM`) | Fibre manufacturers' cable datasheets; IEC 60793-2-10 and 60793-2-50 | Open |
| V13 | Typical loss of a clean mated LC pair (0.3 dB) and of a fusion splice (0.1 dB) | `src/engine/l1/optics.ts` (`CONNECTOR_DB`, `SPLICE_DB`) | Connector and splicer manufacturers' datasheets | Open |
| V14 | Loss a budget allows: 0.75 dB per mated pair, 0.3 dB per splice, 3.5 dB/km multimode at 850 nm, 1.0 dB/km singlemode (indoor) | `src/engine/l1/optics.ts` (`ALLOWED_*`); Mission 2.2; codex | ANSI/TIA-568.3-D (or its current revision) and ISO/IEC 11801-1 link loss tables | Open. Newer revisions may allow less |
| V15 | Spanning tree's default bridge priority is 32768, set in steps of 4096; the lowest bridge ID becomes root | `src/engine/l2/config.ts` (`DEFAULT_PRIORITY`, `PRIORITY_STEP`) | IEEE 802.1Q (spanning tree clauses) | Open |
| V16 | Recommended spanning tree path costs: 200 000 at 100 Mb/s, 20 000 at 1 Gb/s, 2 000 at 10 Gb/s | `src/engine/l2/fabric.ts` (`PATH_COST`) | IEEE 802.1Q (recommended path cost table) | Open |
| V17 | The smallest Ethernet frame is 64 bytes, with 20 bytes of preamble and gap between frames, so 10 Gb/s carries about 14.88 million a second | `src/engine/l1/traffic.ts` (`lineRateFps`) | IEEE 802.3 (frame format and interframe gap) | Open |
| V18 | VLAN IDs run from 1 to 4094 | `src/engine/l2/config.ts` (`VLAN_MAX`) | IEEE 802.1Q | Open |
| V19 | Reach of the Ethernet types the fictional transceivers are named for: 10GBASE-SR 300 m on OM3 and 400 m on OM4 at 850 nm; 10GBASE-LR 10 km on singlemode at 1310 nm. The light levels (SR: send −4 dBm, lowest send −7.3, lowest receive −9.9; LR: −3, −8.2, −14.4) are ratings of our fictional parts, chosen close to the clause 52 tables | `content/catalogue/index.ts` (`optics`); Act 2 missions and codex | IEEE 802.3 clause 52 (10GBASE-S and -L), operating range and transmit/receive tables | Open |
| V20 | Data centre space names: entrance room, main distribution area (MDA), horizontal distribution area (HDA), equipment distribution area (EDA), and what each holds | Mission 0.3; codex "Data centre spaces"; quiz q.0-3.* | ANSI/TIA-942 (current revision), spaces and topology clause | Open |
| V21 | Fibre end faces are inspected before every connection, cleaned if dirty, and inspected again; pass and fail zones on the face | Mission 2.2; codex "Cleaning fibre"; quiz q.2-2.* | IEC 61300-3-35 (end-face visual inspection) | Open |
| V22 | Digital optical monitoring reports temperature, supply voltage, laser bias current, transmitted and received power | Mission 2.4; codex "Reading a transceiver’s health"; quiz q.2-4.dom | SFF-8472 (diagnostic monitoring interface) | Open |
| V23 | Duplex fibre polarity: an end-to-end run must cross an odd number of times so transmit reaches receive; A-to-B patch cords; the named polarity methods | Mission 2.3; codex "Fibre polarity"; quiz q.2-3.* | ANSI/TIA-568.3-D, polarity clause and annex | Open |
| V24 | Common jacket colours: aqua for OM3/OM4 multimode (OM4 sometimes violet), yellow for singlemode, orange for older OM1/OM2 | Quiz q.2-1.colour; codex "Fibre and optics" | ANSI/TIA-598-D (colour coding) | Open |
| V25 | In South Africa only a registered person may do electrical installation work, such as on a distribution board; a technician reports and waits | Mission 0.5 (point "allowed"); codex "The power chain" | Electrical Installation Regulations, 2009, under the Occupational Health and Safety Act 85 of 1993; SANS 10142-1 | Open |
| V26 | Switching facts in Act 3: the 802.1Q tag is 4 bytes and the native VLAN goes untagged; spanning tree elects the lowest bridge ID as root and blocks spare paths; LACP sends one conversation over one member link; SSH encrypts the whole session and Telnet does not | Act 3 missions, codex pages and quiz | IEEE 802.1Q; IEEE 802.1AX; IETF RFC 4253 and RFC 854 | Open |
| V27 | OSI facts in Mission 1.4: the seven layers in order, what each layer's unit of data is called, and that the TCP/IP model folds the top three into one application layer | Mission 1.4 (NOC points); codex "The OSI model"; quiz q.1-4.* | ISO/IEC 7498-1; IETF RFC 1122 (layers of the Internet model) | Open |
| V28 | Labelling and records: a label at both ends of every cable, an identifier that ties the cable to its record, and that unknown cables are traced before removal | Mission 1.5; codex "The cable audit"; quiz q.1-5.* | ANSI/TIA-606-C (or its current revision) | Open |
| V29 | The two cabling standards compared: TIA's ENI/MDA/HDA/EDA spaces and the ISO/IEC 11801-5 names that match them; Category 6A components making a Class EA channel; that a permanent link is built the same way under both | Mission 1.6 (hall points); codex "Standards on site"; quiz q.1-6.* | ANSI/TIA-942-B; ISO/IEC 11801-1 and 11801-5 | Open. The term mapping is ours and may be looser than the standards |

## Game values (not factual claims)

These numbers shape the simulation and the drawings. They describe our fictional equipment and hall, not the real world, so they need no source. They are listed so nobody mistakes them for facts.

| Value | Where | Why this number |
|---|---|---|
| Rail inset 0.08 m from the rack's front and rear | `RAIL_INSET_M` | Places the mounting rails inside the doors |
| Vertical cable managers 0.275 m either side of the rack's centre | `MANAGER_OFFSET_M` | Just outside the 19-inch rails of a 600 mm rack |
| Zero-U PDUs 0.262 m either side of the rack's centre | `PDU_OFFSET_M` | Inside the rear of a 600 mm rack |
| Cable stand-off 0.06 m in front of a port | `STANDOFF_M` | Room for the plug and bend before a lead turns |
| 0.1 m of service slack added to every route | `SERVICE_SLACK_M` | So a lead that exactly matches the straight route is still judged long enough |
| Fictional equipment sizes and port positions (KS-220 server, A01-SW1 switch, patch panels, PDUs) | `content/catalogue/index.ts` | Invented models, sized to look like typical 1U and 2U equipment |
| Patch lead lengths stocked: 0.5, 1, 2, 3, 5 m | `content/catalogue/index.ts` | Common stock lengths for a game; not a claim about any supplier |
| PDU breaker 16 A; switch draw 260 W; server draw 380 W | `content/catalogue/index.ts` | Fictional equipment ratings, chosen so one feed can carry a rack's load on its own |
| A split pair damages 6% of frames | `SPLIT_PAIR_ERROR_RATE` | Enough to show in counters and lost pings within a minute of game time |
| End-face loss: dust 1.6 dB, oil 3.2 dB, a scratch 5 dB; one cleaning pass clears dust, two clear oil | `src/engine/l1/optics.ts`, `src/engine/l1/fibre.ts` | Large enough that a dirty connector visibly breaks a loss budget |
| Frames are damaged (up to 8%) within 1 dB of the receiver's lowest level | `MARGIN_DB`, `LOW_LIGHT_ERROR_RATE` | Gives a failing link a "bad before dead" stage |
| Generator start, UPS size, transfer times, rack air coefficients | Mission and site data (`FacilitySpec`, `EnvSpec`) | Shortened so a whole power failure or cool-down plays out in a few minutes |
| Every linked port carries at least 1 frame a second | `KEEPALIVE_FPS` | So counters move on idle links |
| ARP entries last 20 minutes; a Linux neighbour entry shows REACHABLE for 30 s, then STALE | `ARP_TIMEOUT_MS`, `NEIGH_REACHABLE_MS` | Simplified; real timers vary by system and are randomised |
| Ping round-trip times of 0.1–0.4 ms, one probe a second, at most 100 probes | `src/engine/net/ping.ts`, `src/engine/cli/shared.ts` | Plausible for one switch hop; the limit keeps game time sensible |
| Switch software "KX switch software 4.2.1" and its output layouts | `src/engine/cli/switch.ts` | Invented; the command syntax follows the common style so the skills carry over, but the output wording is our own |
| Frames lost at a switch in a broadcast storm: 85% each time (`STORM_LOSS`) | `src/engine/net/ping.ts` | Traffic nearly stops but a few pings still get through, as in a real storm |
| Spanning tree settles at once, with no waiting states | `src/engine/l2/fabric.ts` | Players see the result of a change straight away |
| A switch keeps one management address | `src/engine/l2/apply.ts` | Enough for a layer 2 switch, and simpler to read |
| Passwords need at least 8 characters (`SECRET_MIN`) | `src/engine/l2/apply.ts` | Stops empty passwords in the exercise; not a security recommendation |
| Fibre trunks between A01 and A02 are 8 m; F01–F04 OM4, F05–F08 OS2 | `content/missions/act-2/states.ts` | A short run inside one row, with both fibre types to choose from |
| A failing transceiver starts 4.5 dB down and fades 0.5 dB an hour | Mission 2.4 (`failing-optic`) | Low enough to flag, high enough that the link is still up |
| The 48 kg chassis in Mission 0.2, and the lab server lab-01 in Mission 0.4 | Act 0 missions | Invented, to set up the two-person lift and the backwards-server problem |
| The site's VLAN plan (20 Sunveld, 30 Marula, 40 Tolbos, 99 management), its addresses and the jump host jump-01 | `content/missions/act-3/states.ts` | A fictional site plan; any numbers would do |
| The training password of the scenario's switch user | `content/missions/act-3/states.ts` (`OPS_USER`) | A scenario value, never shown to the player; not a password to use anywhere |

## Checked

None yet.
