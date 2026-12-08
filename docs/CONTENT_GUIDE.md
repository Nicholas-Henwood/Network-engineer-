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

Missions in an act build on each other, but each one starts from a fixed state (see `content/missions/act-1/states.ts`), so any mission can be replayed on its own. Set-up steps can add devices, rails, cables, permanent links and labels, move a device defined earlier (`move`) and put a fault on a cable (`fault`).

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
| `countersClean` | the port's counters were cleared, at least `forMs` of game time has passed, and there are no CRC or input errors. Verify lets that time pass if needed |
| `cableOutOfService` | the cable is unplugged at both ends |
| `commandRun` | a command starting with `command` (written in full, as the evidence log records it) ran on `device` |
| `methodBefore` | an evidence entry matching one of `evidence` comes before the first entry matching `before`. Patterns are regular expressions over `<kind> <what>`, for example `^command a01-sw1 show interfaces` |

`category: 'tidiness'` puts a check in the tidiness share of the score (labels, lead lengths); everything else is core.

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
