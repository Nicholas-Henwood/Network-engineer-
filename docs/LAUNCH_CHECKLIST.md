# Launch checklist (stub)

Work through this before anything is published (a public URL, an app store, or sharing a build outside the team). Later phases add to it.

## Names and claims

- [x] Web search of every name in `content/cast/names.ts` (2026-12-21, results in `docs/VERIFY.md` V4).
- [ ] CIPC company-register name search for the company names (Kestrel Colocation, Sunveld Outfitters) on the BizPortal or CIPC site.
- [ ] Repeat the web search for any name added since, and once more in the week before publishing (new companies register all the time).
- [ ] No text claims accreditation, endorsement or a guaranteed exam pass.
- [ ] No CompTIA, Cisco, TIA or vendor text is copied anywhere in the game.
- [ ] Trademarks (e.g. CompTIA, Network+) are used only to describe what the game helps with, with the usual ownership notice.

## Facts

- [ ] Every row in `docs/VERIFY.md` is checked, or the figure is removed.
- [ ] `npm run content:check` passes.

## Privacy and data

- [ ] No analytics, trackers or third-party requests (check the Network panel on a full play-through).
- [ ] A privacy notice explains that progress stays on the device unless the learner exports it (POPIA).

## Quality

- [ ] `npm run ci` passes.
- [ ] Performance targets met on the reference phone and a low-end laptop (`docs/PERF.md`).
- [ ] Played start to finish on a real iPhone and a real Android phone.
- [ ] Works offline after the first load, from the deployed URL.

## Deployment

- [ ] The Docker image builds from a clean clone and serves the game (`/healthz` returns ok).
- [ ] HTTPS is on, and the security headers in `nginx.conf` are present on the live site.
- [ ] Licence position decided (currently all rights reserved).
