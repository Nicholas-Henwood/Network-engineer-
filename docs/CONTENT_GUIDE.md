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

## Codex pages

Markdown in `content/codex/`, one page per topic, with front matter (id, title, objectives, sources). The schema enforces a word limit (400 words) so each page stays a quick read. Use diagrams (SVG in `content/codex/diagrams/`) where a picture explains better than words.

## Quiz items

Each item has an id, objective tags, a difficulty, a question, options, the answer and a short explanation of why it's right. These are practice checks: the answers ship with the game.

- Test understanding, not recall of trivia.
- Wrong options should be plausible mistakes a junior would make.
- Each mission needs at least 3 items, so the 2–3 shown can vary between attempts.

## Translation

`npm run strings:extract` writes all content text to `content/locales/en.json`. Translations (zu, xh, af, st) use the same keys. Codex pages are translated as whole Markdown files.
