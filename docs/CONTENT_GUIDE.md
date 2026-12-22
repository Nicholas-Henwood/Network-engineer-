# Content guide

How to write missions, codex pages and quiz items for Cold Aisle. All learning content is data in `/content`, checked by zod schemas before every build (`npm run content:check`).

## Voice and spelling

- **South African English.** Fibre, centre, colour, licence (noun), organisation. Prices in rand (R 1 250,00 in running text, `ZAR` in data).
- **Plain and direct.** Short sentences. Explain a term the first time it appears. Write to the learner as "you".
- **Our own words.** Never copy or closely paraphrase text from CompTIA, Cisco, TIA, vendors or study guides. Read the source, close it, then write.
- **No accreditation claims.** The game helps people prepare; it does not certify anyone, and it isn't endorsed by CompTIA or anyone else. Don't imply otherwise.
- **Fictional names only.** Companies, sites and people come from `content/cast/names.ts`. Add new ones there, then check them (see VERIFY V4).

## Facts and sources

- Every factual claim carries `sources: [...]` (see [SOURCES.md](SOURCES.md)).
- Never invent a figure. If you're unsure, mark it `verify: true` and add it to [VERIFY.md](VERIFY.md).
- Values invented for the simulation use `kind: 'game'`.

## Missions

A mission is one TypeScript file in `content/missions/act-N/`, built with `defineMission`. It has:

- **Briefing:** a ticket from a cast member. Say who asked, what they need, and why it matters to the customer.
- **Scenario:** the site, a seed, the starting setup and any faults.
- **Checks:** what "done" means, as predicates over the engine state (never over the camera, the view or the input type). Each check has a weight, three hint levels (nudge → method → exact step) and pass/fail debrief lines.
- **Quiz:** 2–3 item ids from the quiz bank.
- **Debrief:** how this work happens in a real data centre.

Every mission must be playable on a phone and with a keyboard alone. Don't write a check that depends on how the player reached the result.

Missions in an act build on each other, but each one starts from a fixed state (see `states.ts` in each act's folder), so any mission can be replayed on its own. Set-up steps can add devices, rails, cables, permanent links, fibre trunks, transceivers and labels, move a device defined earlier (`move`), set a host's address (`address`), configure a switch (`configure`), bond a server's ports (`bond`) and put in a fault from the fault library (`inject`). A switch marked `factory: true` starts with nothing saved.

The fault library (`inject`): `split-pair`, `dirty-end`, `polarity`, `failing-optic`, `wrong-vlan`, `loop`, `failed-psu`, `missing-blank`, `backwards`. Each one also tells the `faultCleared` check when it is fixed.

### Points

A **point** is a marked place on a room's floor plan with a question and options (`scenario.points`). Use them for judgement and knowledge on the floor: what to say at the security desk, which layer a ticket belongs to. Each option has a reply that explains why it is right or wrong. An option can `need` an earlier answer (the mantrap before the escort), and the plant room's options can make the utility fail or return (`effect`). Hidden points (`hidden: true`) keep their name until answered rightly, for naming games.

### Mentor lines

`scenario.mentor` lists lines Lerato says when an evidence entry matches a pattern, for example `^action answer crc l1$`. Use them to nudge at a common mistake, not to give the answer. Test that each one fires: commands are logged as typed (`interface vlan 99`), except interface names, which are expanded (`interface Ethernet1/49`).

### Review shifts

`content/reviews/index.ts` holds short jobs that bring a skill back in a new place: a different cable, rack or port from the mission that taught it. A review has a time box instead of a lesson and a quiz, and opens once its `after` mission is finished. Write one for each skill a player should keep.

### The check library

| Type | Passes when |
|---|---|
| `railsInstalled` | rails are fitted at that rack and U |
| `deviceMounted`, `deviceFacing` | the device is in that rack and U, facing that way |
| `psusOnDistinctFeeds` | every PSU is corded to a PDU, and no two share a feed |
| `devicePowered` | the device is on (with `allPsus`, every PSU is live) |
| `deviceLabelled` | the device carries a label that follows the scheme |
| `linkUp` | the port's link is up, at `minSpeed` Mb/s or more |
| `channelComplete` | the channel from `a` reaches `b` |
| `linkCertified` | the latest link test between `a` and `b` passed |
| `channelLeadsCertified`, `channelLabelled`, `channelTidy` | every lead in the port's channel passed a lead test / is labelled at both ends / has no more than `maxSlackM` of spare length |
| `pingSucceeds` | `count` pings from `from` to `to` (a device or address) get at least `minReplies` replies; it pings in a copy, so checking changes nothing |
| `pingFails` | no ping from `from` to `to` gets a reply (for proving separation) |
| `countersClean` | the port's counters were cleared, at least `forMs` of game time has passed, and there are no CRC or input errors. Verify lets that time pass if needed |
| `cableOutOfService` | the cable is unplugged at both ends |
| `commandRun` | a command starting with `command` (written in full, as the evidence log records it) ran on `device` |
| `methodBefore` | an evidence entry matching one of `evidence` comes before the first entry matching `before`. Patterns are regular expressions over `<kind> <what>`, for example `^command a01-sw1 show interfaces` |
| `happened` | evidence entries match each pattern in `evidence`, in that order |
| `answered`, `firstTry` | the latest answer at `point` is `option` / every point in `points` was answered rightly at the first try |
| `faultCleared` | the fault (as written in the set-up) is no longer present |
| `inletBelow`, `onUtility` | the rack's inlet is below `maxC` / the site is back on utility power with nothing on battery. Verify lets the time pass |
| `endsInspected` | the latest scope of every fibre lead end on the port's link passed |
| `fibreTested` | the latest light test (`loss` or `vfl`) on the port's fibre run passed |
| `opticHealthy` | the port's transceiver sends and receives within its range |
| `accessVlan`, `trunkCarries` | the port is an access port in `vlan` / a trunk carrying `vlans` (with `only`, nothing else) |
| `stpOn`, `noStorm` | spanning tree is on at every device / no loop is flooding |
| `bondUp` | the server's bond runs on at least `members` links |
| `configSaved`, `hostnameIs`, `managementIp` | the switch has no unsaved changes / has that name / has that address on that VLAN |
| `sshWorks` | an SSH session from `from` to `to` would open, and `to` has a local user. A login logs `note sshLogin <from> <to>` for `happened` |

`category: 'tidiness'` puts a check in the tidiness share of the score (labels, lead lengths); everything else is core. Weights count within their own share. A helper that builds checks for several missions (see `act-3/m3-2-three-tenants.ts`) should return `CheckInput`, the type before the category default is filled in.

## The labelling scheme

The site scheme is a game convention in the style of ANSI/TIA-606: location first, then the port.

- **Port:** rack, lowest U the device occupies (two digits), port label: `A02-U20-ETH0`, `A01-U42-ETH1-5`, `A02-U42-P05`.
- **Device:** rack and lowest U, a space, then the host name: `A02-U20 SRV-02`.
- **Patch lead:** the same label at both ends, naming both ports: `A02-U20-ETH0 / A02-U42-P05`. Either end may come first.

Case and extra spaces don't matter. The label maker composes labels to this scheme, and `src/curriculum/labels.ts` checks them.

## Codex pages

Markdown in `content/codex/`, one page per topic, with front matter (id, title, objectives, sources). The schema enforces a word limit (400 words) so each page stays a quick read. Use diagrams (SVG in `content/codex/diagrams/`) where a picture explains better than words.

## Quiz items

Each item has an id, objective tags, a difficulty, a question, options, the answer and a short explanation of why it's right. These are practice checks: the answers ship with the game.

- Test understanding, not recall of trivia.
- Wrong options should be plausible mistakes a junior would make.
- Each mission needs at least 3 items, so the 2–3 shown can vary between attempts.

## Translation

`npm run strings:extract` writes all content text to `content/locales/en.json`. Translations (zu, xh, af, st) use the same keys. Codex pages are translated as whole Markdown files.
