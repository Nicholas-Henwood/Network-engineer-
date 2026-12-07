# Figures to verify

Every figure in the game either carries a source or is listed here. A figure listed here was written from general knowledge and still needs a person to check it against the source named. In code and content such figures are marked `// VERIFY` or carry `verify: true` on their source.

When you check a figure, record the date and the exact document and clause, then move it to **Checked**.

## Open

| # | Figure | Where it is used | Check against | Status |
|---|---|---|---|---|
| V1 | N10-009 objective IDs (1.1–5.5), the scope of each objective, and the domain weights 23 / 20 / 19 / 14 / 24 % | `content/objectives/n10-009.ts`; every mission's objective tags | The official CompTIA Network+ N10-009 exam objectives PDF | Open. Written from general knowledge, 2026-12-07 |
| V2 | One rack unit (1U) = 1.75 in = 44.45 mm | `src/engine/physical/geometry.ts` (`RACK_UNIT_M`); all rack drawing and U positions | EIA-310 (and IEC 60297-3-100 for the metric equivalent) | Open |
| V3 | Reference phone: Samsung Galaxy A15, 4 GB RAM, Mali-G57 MC2 GPU, launched around December 2023 | `docs/PLAN.md` performance targets | Samsung's SA product page; which A15 variant (4G or 5G) is sold locally | Open |
| V4 | None of the fictional names belongs to a real company or person in a way that could confuse: Kestrel Colocation, JNB1 "Kestrel Park", Sunveld Outfitters, Lerato Mokoena, Pieter van der Merwe, Ayesha Patel | `content/cast/names.ts` | Web search and the CIPC company register, before anything is published | Open. Scheduled for Phase 1 (task P1-19) |

Phase 1 adds the cabling and power figures used by Missions 1.1–1.3 (channel length limits, cable category vs speed, PDU and PSU ratings). Each one will be listed here as it is written.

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

## Checked

None yet.
