**[Firecrackers](https://firecrackers.mainandmany.com/) runs `2026-12-12.1` from main application merge `498ee55`.** Firework trails taper into the haze, moonlight and pier lamps reflect on the water, and the launch controls stay clear on compact screens. [Release checks and rollback](evidence/waterfront-light-2026-12-12/PRODUCTION.md) · [Visual changes](evidence/waterfront-light-2026-12-12/REVIEW.md) · [PR #53](https://github.com/samir1234khans/firecrackers/pull/53)

**Previous release `2026-12-11.1` from main application merge `166ea51`.** The December release brings earlier play, localized water lighting, improved family views and lighter launch controls. [Release record, public checks and rollback](evidence/graphics-review-2026-12-11/PRODUCTION-2026-12-12.md) · [October release](evidence/spark-upstream-2026-10-12/PRODUCTION-2026-10-13.md). Earlier entries below are historical.

**Previous release: legacy launch and burst realism / `2026-10-04.1`.** [Verified promotion, exact source and PR/main CI](evidence/legacy-realism-2026-10-04/MAIN.md) · [comparison gallery](evidence/legacy-realism-2026-10-04/visual/comparisons.html). The ten older effects gain receding flights and finer, coherent bursts; all thirteen identities and existing features are preserved. Production is deployed and verified; [release and cache receipt](evidence/legacy-realism-2026-10-04/PRODUCTION.md). Older entries below retain their historical release states.

**Previous main and production: `2026-10-03.4`.** The owner authorized reconciliation and production deployment on 4 October. The tested main CI artifact is live at [Firecrackers](https://firecrackers.mainandmany.com/); [source, deployment, cache and public verification receipt](evidence/reconciliation-2026-10-04/PRODUCTION.md). The earlier production hold is superseded. Physical-device and sustained-performance qualification remains unverified. Entries below preserve earlier checkpoints.

**Promoted musical/V4 reconciliation:** [4 October main receipt](evidence/reconciliation-2026-10-04/MAIN.md), [scope and intentional supersessions](CINEMATIC-SHOWS-RECONCILIATION.md). Production deployment remains on hold. Earlier entries below are historical.

**Cinematic V4 candidate:** [CINEMATIC-V4.md](CINEMATIC-V4.md) records the realism/UX changes, deployment blocker and separate PR #33 hold. Candidate source is not a live-production receipt.

**Latest source work: richer night experience / `2026-10-03.2`, PR #45.** [Implementation, dependencies and qualification boundary](RICHER-NIGHT-EXPERIENCE.md). Combines #37â€“#44's main-compatible features with #36. Exact promotion/check results are in PR #45. Draft #33 and its musical-score release hold are unchanged; no deployment is implied. The production receipts below remain historical evidence of the last actual deployment.

Latest production: [Always Play / build `.3`](evidence/always-play-2026-10-02/PRODUCTION.md), [qualification](evidence/always-play-2026-10-02/IMPLEMENTATION.md), [public controls](evidence/always-play-2026-10-02/final/controls.html) and [PR #32](https://github.com/samir1234khans/firecrackers/pull/32). Four quantity levels, smooth immersive controls, main promotion and actual production verification are recorded. The original longer performance plan remains partially unqualified; earlier entries below preserve historical checkpoints.

Historical Always Play plan: [Always Play with four quantity levels](plans/ALWAYS-PLAY.md) defines Low, Medium, High and Super High endless playback, controls, bounded scheduling and qualification. This paragraph records the earlier planning checkpoint; implementation and production delivery are documented above.

Latest production: [moonlit water and immersive controls / build `.11`](evidence/moonlit-water-2026-10-01/PRODUCTION.md) records the owner-authorized main promotion, passed qualification, actual deployment and rollback. Earlier candidate/release entries below are historical.

Current water/immersion candidate: [build `.11` qualification](evidence/moonlit-water-2026-10-01/FINAL-QUALIFICATION.md), [matched captures](evidence/moonlit-water-2026-10-01/final/comparisons.html) and [isolated preview](https://firecrackers-moonlit-preview.allygym-api.workers.dev/). Production remains `.4` pending performance and CI.

Next graphics candidate: [moonlit water plan](evidence/moonlit-water-2026-10-01/PLAN.md), [implementation, measurements and preview](evidence/moonlit-water-2026-10-01/PREVIEW.md), [PR #31](https://github.com/samir1234khans/firecrackers/pull/31) and [isolated `.5` preview](https://firecrackers-moonlit-preview.allygym-api.workers.dev/). Production remains `.4`.

Owner-requested follow-up, implemented: [immersive automated-show controls](evidence/moonlit-water-2026-10-01/IMMERSIVE-UI-PLAN.md), with one persistent show/hide button and coordinated transitions.

Latest production: [build `.4`, all-branch reconciliation, public validation and rollback](evidence/latest-production-2026-10-01/PRODUCTION.md). The source includes the [burst-stall fix](evidence/burst-performance-2026-10-01/PREVIEW.md), [moon/water](evidence/moon-water-2026-10-01/PREVIEW.md), [signature fireworks](evidence/flagships-2026-10-01/PREVIEW.md) and [open-sky controls](evidence/control-layout-2026-10-01/MAIN.md).

Historical candidate records: [moon/water](evidence/moon-water-2026-10-01/PREVIEW.md), [three signatures](evidence/flagships-2026-10-01/PREVIEW.md) and [open-sky controls](evidence/control-layout-2026-10-01/PREVIEW.md).

# Previous production redesign

[Bottom collection production evidence](evidence/bottom-collection-2026-09-30/PRODUCTION.md) records verified build `.8`, exact source/deployment, passed PR/main CI, hosted checks, retained failures and remaining physical qualification. [Implementation](evidence/bottom-collection-2026-09-30/IMPLEMENTATION.md), [preview](evidence/bottom-collection-2026-09-30/PREVIEW.md) and [matched captures](evidence/bottom-collection-2026-09-30/comparison.html) are available. Waterfront `.7` remains historical and is retained for rollback.

# Documentation map

Baseline: 15 September 2026. Audience: Samir, designers, implementation agents, engineers, and testers.

## Current application and delivery

The active application is the ten-effect **Grand Collection**, currently deployed as bottom collection build `2026-09-30.8` at [Cloudflare production](https://firecrackers.mainandmany.com/). Following the owner's authorized promotion, **main is the canonical shipped baseline**; `feat/grand-collection` is retained as delivery history. Use the [waterfront production receipt](evidence/waterfront-realism-2026-09-30/PRODUCTION.md), [waterfront comparison gallery](evidence/waterfront-realism-2026-09-30/comparison.html), and the [current project status](../PROJECT_STATUS.md), [prior panel production receipt](evidence/transparent-panels-2026-09-30/PRODUCTION.md), [actual panel gallery](evidence/transparent-panels-2026-09-30/review.html), [WebGPU panels](evidence/transparent-panels-2026-09-30/hardware-captures/README.md), [prior galactic production receipt](evidence/interactive-galactic-sky-2026-09-30/PRODUCTION.md), [matched sky comparisons](evidence/interactive-galactic-sky-2026-09-30/comparison.html), [transparent-panel per-surface plan](evidence/transparent-panels-2026-09-30/PLAN.md), [prior river production receipt](evidence/living-river-2026-09-30/PRODUCTION.md), [river implementation](evidence/living-river-2026-09-30/IMPLEMENTATION.md), [matched river comparisons](evidence/living-river-2026-09-30/comparison.html), [prior cinematic receipt](evidence/cinematic-realism-2026-09-30/PRODUCTION.md), [previous WebGPU repair](evidence/webgpu-production-release-2026-09-30.md), [preview evidence](evidence/graphics-recovery-preview-2026-09-29.md), [prior `.5` receipt](evidence/pad-launch-production-release-2026-09-29.md), [realism production receipt](evidence/realism-production-release-2026-09-29.md), [image-guided comparison record](evidence/realism-refinement-2026-09-29.md), [earlier waterfront release evidence](evidence/waterfront-delivery-2026-09-29.md), [Cloudflare release evidence](evidence/cloudflare-production-2026-09-29.md), [main promotion audit](evidence/main-promotion.md), [Grand Collection plan](grand-collection/PLAN.md), [completion checklist](grand-collection/DELIVERY_CHECKLIST.md), [verified delivery](evidence/grand-collection-delivery.md) and [machine-readable results](evidence/grand-collection-results.json) before the historical baseline below.

The earlier [30 September branch reconciliation receipt](evidence/branch-reconciliation-2026-09-30.md) records the `.6` branch/Worker checkpoint and its public regression results. The living-river production receipt above supersedes that deployed version while retaining the historical audit.

The [retained `.5` preview](https://firecrackers-pad-preview.allygym-api.workers.dev/) remains available for comparison. [Candidate evidence](evidence/pad-launch-preview-2026-09-29.md) and [production evidence](evidence/pad-launch-production-release-2026-09-29.md) cover transparent icon controls, immediate next-launch readiness and positional drag-to-terrace rockets.

The shared [graphics preview](https://firecrackers-graphics-preview.allygym-api.workers.dev/), its [hosted checks](evidence/graphics-recovery-preview-2026-09-29.md), and the [production receipt](evidence/graphics-recovery-production-release-2026-09-29.md) cover independent art loading and sustained-renderer-stall recovery. The [public `.5` diagnosis](evidence/graphics-loading-diagnosis-2026-09-29.md) explains why particle budgets were kept bounded.

The original five effects remain under Classics; five newer effects are under Grand collection. The current interaction is single-press launch, not the earlier hold-only prototype. Public-site verification and qualification boundaries are recorded separately from planned acceptance criteria. Older V2/V3 and recovery evidence remains historical rather than proof of a later build.

## How to read the specification

**Confirmed** means explicitly requested or accepted in the planning conversation. **Proposed default** means a concrete implementation choice introduced to make the brief buildable. **Validation gate** means evidence is still required. **Deferred** means outside V1. Numbers in the effect and performance specifications are tuning targets, not measurements of a running application or instructions for real fireworks.

Authority order: later explicit owner decisions, then the decision register and requirements, then specialist specifications, then example configuration. Record conflicts before changing the product. A safety or browser limitation must be documented even when it qualifies earlier conversational shorthand.

## Product and experience

1. [Product brief](01-product-brief.md) â€” goal, audience, scope, and quality bar.
2. [Requirements and acceptance](02-requirements-and-acceptance.md) â€” testable V1 obligations.
3. [Decisions and open questions](03-decisions-and-open-questions.md) â€” confirmed direction, defaults, corrections, and remaining owner choices.
4. [Firework specifications](04-firework-specifications.md) â€” the five identities and their complete visual timelines.
5. [Interaction and user journeys](05-interaction-and-user-journeys.md) â€” picking, placement, ignition, interruption, and recovery.
6. [Art direction and realism](06-art-direction-and-realism.md) â€” scene, light, smoke, camera, and reference review.
7. [Design system and motion](07-design-system-and-motion.md) â€” responsive composition, controls, accessibility, and motion tokens.
8. [Audio and haptics](08-audio-and-haptics.md) â€” event-based sound, mixing, timing, and device limitations.
9. [Auto-show and display mode](09-auto-show-and-display-mode.md) â€” paced sequences, manual takeover, and decorative use.

## Engineering and delivery

10. [Technical architecture](10-technical-architecture.md) â€” modules, renderer selection, boundaries, and state.
11. [Simulation and rendering](11-simulation-and-rendering.md) â€” implementation algorithms and render pipeline.
12. [Performance and compatibility](12-performance-and-compatibility.md) â€” bounded resource budgets and quality management.
13. [PWA, offline, and lifecycle](13-pwa-offline-and-lifecycle.md) â€” installation, cache updates, suspend, and recovery.
14. [Accessibility, privacy, and safety](14-accessibility-privacy-and-safety.md) â€” operability, flash reduction, and public-data boundaries.
15. [Assets and licensing](15-assets-and-licensing.md) â€” original asset briefs, inventories, and provenance gates.
16. [Implementation roadmap](16-implementation-roadmap.md) â€” dependencies and independently reviewable milestones.
17. [Test and release plan](17-test-and-release-plan.md) â€” scenarios, evidence, and release blockers.
18. [Deployment and operations](18-deployment-and-operations.md) â€” static hosting, preview, release, rollback, and maintenance.
19. [Research and reuse](19-research-and-reuse.md) â€” verified primary sources, reusable components, and limits of evidence.
20. [Implementation handover](20-implementation-handover.md) â€” a ready-to-use development prompt and first milestone.
21. [Risk register](21-risk-register.md) â€” mitigations and triggers.
22. [Requirements traceability](22-requirements-traceability.md) â€” requirement-to-document, milestone, and test mapping.

The full baseline also includes machine-readable specifications under `specs/`, visual tokens under `design/`, and repository-level status and contributor instructions. Documents linked here are delivered as a coordinated baseline; consult Git history for the completed set.

## Fast reading paths

For the product owner: 01 â†’ 03 â†’ 04 â†’ 06 â†’ 16. For implementation: 02 â†’ 05 â†’ 10 â†’ 11 â†’ 12 â†’ 17 â†’ 20. For designers: 04 â†’ 06 â†’ 07 â†’ 08 â†’ 15. For release review: 14 â†’ 17 â†’ 18 â†’ 21 â†’ 22.

A planning document alone is not implementation evidence. Planned tests remain unrun until an evidence record identifies the build, environment, and results; current executed results are linked at the top of this index.

## Waterfront upgrade

The deployed `.3` build retains the open central stage and drag-to-burst, and refines the waterfront. See [its release receipt](evidence/realism-production-release-2026-09-29.md), [editable asset provenance](../assets-source/PROVENANCE.md), [concept review](../assets-source/DESIGN.md), and [three image studies with twelve browser comparisons](evidence/realism-refinement-2026-09-29.md). Earlier deck and hold-to-ignite documents describe historical decisions superseded by the approved implementation.

[WebGPU startup repair, hardware evidence and graphics roadmap](evidence/webgpu-startup-2026-09-30.md) records the deployed `2026-09-30.1` repair and supersedes the earlier uncertainty about the owner's WebGPU startup failure.

[Cinematic realism plan](evidence/cinematic-realism-2026-09-30/PLAN.md), [original scenery prompt/review](evidence/cinematic-realism-2026-09-30/PROMPTS.md), [implementation](evidence/cinematic-realism-2026-09-30/IMPLEMENTATION.md) and [production receipt](evidence/cinematic-realism-2026-09-30/PRODUCTION.md) document the `2026-09-30.2` release.

[Living-river plan](evidence/living-river-2026-09-30/PLAN.md), [implementation and licensed boat adaptation](evidence/living-river-2026-09-30/IMPLEMENTATION.md), [preview qualification](evidence/living-river-2026-09-30/PREVIEW.md) and [current production receipt](evidence/living-river-2026-09-30/PRODUCTION.md) document build `2026-09-30.4`. Actual Chrome PC hardware, software/headless emulation, Blender/concept art and unqualified physical-phone/thermal evidence remain distinct.
