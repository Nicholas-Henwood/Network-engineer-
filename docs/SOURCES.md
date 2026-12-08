# Sources

Every factual claim in `/content` carries `sources: [...]`. This page lists the sources the game relies on and explains how to cite them.

## How to cite

A source entry has a `kind`, a `ref`, and optionally a `url`, a `note` and `verify`:

| kind | Use it for | `ref` example |
|---|---|---|
| `standard` | A published standard, cited by number and clause | `TIA-568.2-D, channel length` |
| `rfc` | An IETF RFC | `RFC 791, section 3.1` |
| `objectives` | The CompTIA exam objectives | `N10-009 objective 2.4` |
| `url` | Vendor documentation or another public page | `Vendor X installation guide, rail kit` (with `url`) |
| `game` | A value we invented for the simulation | `Fictional KS-220 server` |

Rules:

- Cite the clause or section, not just the document.
- We don't copy text from standards, CompTIA material, vendor guides or study guides. Teaching text is written in our own words; sources back up the facts, not the wording.
- If you can't check a figure now, set `verify: true` and add it to [VERIFY.md](VERIFY.md).
- Standards documents are often paywalled. Record which edition was checked and when.

## Sources in use

| Source | Edition / date | Used for | Checked |
|---|---|---|---|
| CompTIA Network+ exam objectives | N10-009 | Objective map (`content/objectives/n10-009.ts`) | No (see VERIFY V1) |
| EIA-310 | Revision E | Rack unit height | No (see VERIFY V2) |
| ANSI/TIA-568.2-D | 2018 | Channel and permanent-link lengths, pin and pair assignments | No (see VERIFY V5, V6, V9) |
| ISO/IEC 11801-1 | 2017 | Channel model (international equivalent) | No (see VERIFY V5) |
| IEEE 802.3 | 2022, clauses 40 and 55 | 1000BASE-T and 10GBASE-T reach | No (see VERIFY V7) |
| TIA TSB-155 | 2007 | 10GBASE-T over Cat6 | No (see VERIFY V7) |
| IEEE 802.1Q | 2022 | Default MAC address ageing time | No (see VERIFY V8) |
| NRS 048-2 / SANS 10142-1 | Current editions | South African supply voltage | No (see VERIFY V10) |

Labelling practice in Act 1 follows our own site scheme (see `content/sites/jnb1.ts`); it is a game convention inspired by ANSI/TIA-606, and the codex says so rather than quoting the standard.
