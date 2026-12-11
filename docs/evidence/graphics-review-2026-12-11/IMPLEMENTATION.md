# Graphics implementation and qualification

The December candidate makes the waterfront playable before optional scenery finishes. WebGL and WebGPU warm the first-launch pipelines and submit two frames before entering. The wide river asset shrank from 8.01 MB to 1.58 MB. Canoe close-ups request the three original 2K maps on demand and apply the set in a quiet frame. Canvas can launch with its procedural moon while the authored image is pending.

Burst light follows the source and water angle. The existing planar pass carries the soft silhouettes. The shoreline has more depth separation, with local colour on the damp coping. In the isolated Sapphire Saturn comparison, the left/center/right water luma medians moved from 58.4/81.7/46.4 to 11.8/44.2/10.0. Idle medians were identical in that comparison. [Matched water images and methods](water/README.md)

Canvas now uses one projection for the bank, water, boats and wakes in the family views. WebGL and WebGPU keep the launcher and terrace clear of spectator shots. The focused family updates at 60 Hz and the rest of the fleet at 30 Hz, with occupied buffer ranges uploaded as needed. All four views were exercised on portrait Canvas and desktop WebGL. [Family check report](fleet/report.json) · [Canvas family](fleet/canvas-0.png) · [WebGL family](fleet/webgl-1.png)

The launch palette uses a cacheable sprite built from the original thirteen illustrations. The timing run measured **2,155 → 51** SVG descendants with the original launch targets. Transient guidance has its own space and dismisses when the waterfront tools open. Studio fits lettering and drawing in a clear sky rectangle when each cue starts. Particle preparation uses shared segment midpoints and cheaper bounded distance and smoke transmittance calculations. Older tails taper and cool at different rates. Frames without smoke bypass the soft-particle depth pass after warm-up. The adaptive resolution budget follows actual 30/60 Hz app cadence. Lively Celebration gives featured signatures an extra beat. Audience sound reduces work between cues and retains master consent.

## Matched desktop probe

Baseline was the archived production CI artifact for source `607ac37`. Candidate was `f316a74`, release `2026-12-11.1`, fingerprint `1e2a6b10d32cdb711e8c1ccc27c6798e3fc51191d9368648bb0c278446f2ca9c`. Both artifacts used loopback HTTP, new headless installed Chrome contexts, seed 42, Standard detail and scale 1. Resource results count completed same-origin subresource bodies before the app presented. The dense test advanced the approach, then ran four seconds at normal speed across a real mirrored burst. Each 3D before/after workload submitted three launches and five bursts. [Raw timing and startup observations](qualification/timing.json)

| Observation | Baseline | Candidate |
|---|---:|---:|
| WebGL first play | 9.83 s | 4.55 s |
| WebGPU first play | 5.67 s | 3.81 s |
| Canvas first play, 390×844 | 2.11 s | 1.90 s |
| WebGL/WebGPU bytes completed before play | 12.37 MB | 5.97 MB |
| WebGL dense app frame interval p95 | 16.8 ms | 16.8 ms |
| WebGPU dense app frame interval p95 | 16.8 ms | 16.8 ms |
| WebGL dense CPU submission p95 | 7.7 ms | 7.5 ms |
| WebGPU idle CPU submission p95 | 8.9 ms | 7.0 ms |
| Canvas family view CPU submission p95 | 1.0 ms | 0.6 ms |

The local sample supports earlier entry and comparable dense frame cadence. Small CPU differences warrant repeat measurements on additional hardware. In an earlier paired run, WebGL entry was 14.01 → 9.04 s and pre-play subresources were 12.37 → 2.16 MB. Concurrent checks can affect those numbers. The earlier WebGPU baseline fell back to WebGL, so it is excluded from WebGPU performance conclusions. Completed GPU time, sustained device temperature, battery and Safari remain unqualified. [Earlier probe](qualification/earlier-timing.json)

[Dense WebGL capture](qualification/candidate-webgl-dense.png) · [Portrait Canvas launch screen](qualification/candidate-canvas-ready.png)

## Verification

- Lint, production build and a clean dependency audit. Updated Vite and Wrangler within their existing majors and patched transitive dependencies flagged by CI.
- Eight startup scenarios and seven asset lifecycle checks on the startup implementation. Final integrated build verified Canvas play during a held moon request, late moon activation, and loading the original canoe maps only for a canoe view. [Startup](qualification/startup.json) · [Asset lifecycle](qualification/assets.json) · [Integrated held moon and canoe](qualification/held-assets.json)
- An installed October release retained its active worker until **Update app and restart**. The candidate removed obsolete app-owned caches, preserved separate storage and launched a Signature after offline reload. The recipe engine version remains compatible with October saves. [Cache upgrade](qualification/cache.json)
- Pointer and keyboard drawing, import/export, lettering formation and cooling, all four family blends, forced colours, reduced motion and ambient audio controls passed. The first probe read playback state before Web Audio applied the scheduled rate. The confirmation polls for the same pause and resume values. [Passing browser report](qualification/creative.json) · [First attempt](qualification/creative-first-attempt.json) · [Lettering capture](qualification/formed-lettering.png)
- Source and evidence are on [PR #52](https://github.com/samir1234khans/firecrackers/pull/52). [Runtime CI](https://github.com/samir1234khans/firecrackers/actions/runs/48843256832)
