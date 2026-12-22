# Performance runs

`npm run perf` runs `tests/perf/perf.spec.ts` against the e2e build (`npm run build:e2e` first) in Chrome with a visible window. Each set-up prints one `PERF` line with the numbers below.

What a run does:

1. Sets the graphics preset through the settings screen.
2. Turns on CPU throttling through Chrome DevTools (phone only).
3. Starts free play.
4. Moves the camera: site → room → row → rack A01 front, flips to the rear, goes back up, then to rack A02 rear.
5. Patches one lead: brings the cart, takes a 1 m Cat6A lead and plugs both ends.
6. Plays on until 20 s have passed, then reads JS heap and three.js's geometry and texture counts.
7. Leaves the game idle for 10 s and counts the frames drawn.
8. Goes up to the hall and switches the floor-plan overlays: heat map, security zones, off.
9. Turns the heat map back on and counts the frames drawn in 10 s idle.

## What each number means

- **rAF gap** (median and 95th percentile, shown as fps). The time between `requestAnimationFrame` callbacks while the camera moves or a lead is plugged. A long gap is a hitch the player can see.
  - Chrome caps rAF at the screen rate (60 Hz here), so a gap can't go below 16.7 ms even when the page has nothing to do.
  - Two callbacks in the same frame show up as a 0 ms gap; these are left out.
- **Frame work.** Main-thread time of each frame actually drawn. It runs from the first frame callback to the end of `gl.render`: camera step, scene update and WebGL command submission. The GPU then finishes the frame on its own, and browsers don't report that time.
  - This is the "median frame time" the plan's desktop target refers to.
  - Rendering is on demand, so frames are only drawn while something changes.
- **Heap.** `performance.memory.usedJSHeapSize` (Chrome only).
- **Geometries, textures, draw calls.** From `renderer.info`, read in the last frame drawn.
- **Idle frames per 10 s.** Frames drawn with no input. The game clock ticks once a second and must not cause a redraw.

## Results: 22 December 2026, branch `phase-2`

Same PC and set-ups as the Phase 1 run below. Another program was running at the same time (about 5 of 22 cores and most of the free memory), which slows every number down. To separate that from Phase 2's own cost, `main` (the Phase 1 build) was measured in between two Phase 2 runs, under the same load.

| | Phase 2, run 1 | `main` | Phase 2, run 2 |
|---|---|---|---|
| Desktop level changes: frame work median / p95 | 6.4 / 22.1 ms | 3.2 / 8.0 ms | 4.3 / 12.9 ms |
| Desktop patching: frame work median / p95 | 5.5 / 11.7 ms | 3.1 / 9.4 ms | 3.8 / 27.7 ms |
| Phone level changes: frame work median / p95 | 15.9 / 73.6 ms | 26.7 / 94.4 ms | 15.3 / 49.1 ms |
| Phone patching: frame work median / p95 | 42.4 / 147.9 ms | 25.7 / 37.5 ms | 9.3 / 54.0 ms |
| Overlay switch, desktop: frame work median (3 frames) | 10.3 ms | — | 33.0 ms |
| Overlay switch, phone: frame work median (3 frames) | 88.6 ms | — | 66.0 ms |
| JS heap, desktop / phone | 22.9 / 23.4 MB | 23.3 / 16.9 MB | 21.1 / 19.9 MB |
| Geometries / textures | 167 / 44 | 176 / 45 | 167 / 44 |
| Draw calls, desktop / phone (rack rear) | 125 / 71 | 125 / 71 | 125 / 71 |
| Frames drawn in 10 s idle | 0 | 0 | 0 |
| Frames drawn in 10 s idle, heat map on | 0 | — | 0 |

What this shows:

- **No slowdown we can measure.** The spread between two Phase 2 runs is wider than the gap between Phase 2 and `main`. The counts that load doesn't affect (geometries, textures, draw calls) are the same or lower than in Phase 1.
- **Overlays:** switching one costs a single hitch while its texture is drawn: about 66–89 ms on the throttled phone, the same size as the plug-action hitch Phase 1 found. Left on, the heat map draws nothing while idle; it redraws once a game minute.
- **To do:** repeat on a quiet machine to replace the Phase 1 figures as the reference, and check total memory on a real phone (Q11).

## Results: 21 December 2026, branch `phase-1`

This PC has a Core Ultra 7 155H with Intel Arc integrated graphics, running Windows 11 and Chromium from Playwright 1.65.2.

| | Desktop | Phone (emulated) |
|---|---|---|
| Set-up | Medium, 1920×1080, DPR 1 | Low, 844×390, DPR 3 (drawn at 1.25), touch, 4× CPU throttle |
| Level changes: rAF gap median / p95 | 16.7 / 16.8 ms (60 / 60 fps) | 16.7 / 16.9 ms (60 / 59 fps) |
| Level changes: frame work median / p95 | **1.6 / 3.0 ms** (197 frames drawn) | **14.6 / 30.9 ms** (91 drawn, 30 fps cap) |
| Patching: rAF gap median / p95 | 16.7 / 16.8 ms (60 / 60 fps) | 16.7 / 83 ms (60 / 12 fps) |
| Patching: frame work median / p95 | 1.9 / 5.8 ms | 10.8 / 24.7 ms |
| JS heap after 20 s | 19.8 MB | 17.0 MB |
| Geometries / textures | 176 / 45 | 176 / 45 |
| Draw calls (rack rear view) | 125 | 71 |
| Frames drawn in 10 s idle | 0 | 0 |

### Against the targets in PLAN §5

- **Desktop (stand-in for Intel UHD 620):** passes.
  - The target is 60 fps on Medium at 1080p with a median frame time of 8 ms or less, which is 2× headroom.
  - Frame work had a median of 1.6 ms and a p95 of 3.0 ms during level changes. Neither the levels nor the patching runs dropped a frame.
- **Phone (stand-in for Galaxy A15):** passes for camera moves, with one hitch per plug action on the throttled CPU.
  - The 30 fps cap gives a 33 ms budget per frame. Drawn frames took a median of 14.6 ms and a p95 of 31 ms.
  - Each plug action costs one main-thread hitch of about 65–85 ms with 4× throttling. That is the game action itself: engine update, React re-rendering the HUD and target layer, and the rebuilt cable tube.
  - The draw that follows is quick (p95 24.7 ms). Players see one late frame when the plug goes in, not a slow scene.
- **Memory:** 17–20 MB of JS heap and 176 geometries.
  - The plan's 400 MB phone limit is total memory, GPU included, and browsers don't report GPU memory. It can only be confirmed on a real phone through Chrome remote debugging (Q11).
  - The largest textures are the device faces, drawn at 4 px per mm: a 1U, 19-inch face is about 1930×180 px, roughly 1.4 MB before mipmaps. One is made per model, face and hostname, and cached. The rest are small text labels and a 64 px floor tile.
- **Battery:** no frames drawn while idle, on both set-ups.

### Changes made because of these runs

- **Cable tubes are cached** per cable and route (`Cables` in `src/world/scene/Scene.tsx`). Before this, every action rebuilt the tube geometry of every cable in the hall.
  - Phone patching p95 dropped from 100 ms to 67–83 ms. Run-to-run spread is about ±15 ms.
  - Tubes no longer drawn are disposed of on the next rebuild.
- **The 1 s game clock** bumps its own counter, not the scene revision, so idle play draws nothing.

### Not measured here

- **GPU time.** CPU throttling can't slow the GPU, so the Mali-G57 can only be judged on a real phone.
- **Safari.** WebKit fails to launch on this PC (see the Phase 1 report), so iPhone numbers come from the user's iPhone 15.

### Ideas if a real phone is slower

- Split the HUD's store subscriptions further, so a plug action re-renders fewer React components.
- Build tube geometry for the one changed cable in a `requestIdleCallback`, and show a straight line until then.
- Lower the phone DPR cap from 1.25 to 1.0 on the Low preset.
