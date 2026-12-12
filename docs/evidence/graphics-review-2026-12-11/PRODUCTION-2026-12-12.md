# Graphics and performance release, 12 December 2026

[Firecrackers](https://firecrackers.mainandmany.com/) runs **2026-12-11.1** from [PR #52](https://github.com/samir1234khans/firecrackers/pull/52). The build label comes from the application. This receipt and the status notices are documentation only.

| Release record | Verified value |
|---|---|
| [Application merge](https://github.com/samir1234khans/firecrackers/commit/166ea51083fa91707ef5e2bff4bb965ca0184740) | `166ea51083fa91707ef5e2bff4bb965ca0184740` |
| [Public fingerprint](https://firecrackers.mainandmany.com/release.json) | `c29d8f2ee71584f2d24bb758be95e343c3f176bbd976d1666f0d7b8a33f29f67` across 202 entries |
| [GitHub build](production/ci-artifact.json) | `grand-collection-build` artifact 16621155286 |
| Cloudflare Worker | `firecrackers` version `f378e256-e76d-45f1-b58c-ef89f33f535d` |
| Deployment | `83c1617f-8b49-4e30-9017-292385c461cc` at 2026-12-12 14:28:58 UTC, 100% of traffic |
| [Retained rollback version](production/rollback.json) | `04239f14-7971-4fd4-ab1a-894d2bbfe10e` from 2026-10-12.1 |

## What changed

The wide river asset shrank from 8.01 MB to 1.58 MB. Close-ups load detailed textures on demand. The first launch can proceed while optional scenery finishes. Local reflections keep the water dark away from a burst. Family views share a consistent waterfront projection on Canvas. The palette retains thirteen launch targets with a smaller SVG tree. The release also improves particle preparation, Studio framing, choreography and sound scheduling.

The [matched desktop measurements](IMPLEMENTATION.md) compared October with `f316a74` in desktop Chrome at Standard detail with seed 42. WebGL first play took 4.55 seconds, down from 9.83. WebGPU took 3.81 seconds, down from 5.67. Dense frame interval p95 held at 16.8 ms on both backends over four seconds with three launches and five bursts. The sole later change to application code keeps the guidance label clear of the launch controls on short screens. These measurements describe that desktop sample. Physical phones, Safari, battery, sustained temperatures and completed GPU time remain unqualified.

## Promotion

The [PR runtime checks](https://github.com/samir1234khans/firecrackers/actions/runs/48952369065) passed before the merge. On the exact application merge, [all 17 runtime jobs](https://github.com/samir1234khans/firecrackers/actions/runs/48983746741), [documentation](https://github.com/samir1234khans/firecrackers/actions/runs/48983746674) and [recording continuity](https://github.com/samir1234khans/firecrackers/actions/runs/48983746684) passed. The engine job passed 468 tests, type checking, lint, build, logical soak and audit. [Job record](production/ci.json)

Earlier checks exposed a browser installation failure, a stale release label comparison and an overlap at 320×480. Browser jobs now use Ubuntu 24.04. Runtime assertions follow the published version while Studio retains the existing recipe engine version. The short-screen guidance leaves the launch grid clear.

The GitHub archive checksum was verified. All 71 files matched the reviewed PR build. GitHub had no deployment credentials, so we used locally authenticated Wrangler 4.172.1 to upload that same main artifact. We verified [the staged release](production/preview.json) before activating it on the existing Worker. No local rebuild, domain change or GitHub release dispatch was used. [Preflight](production/publish.json)

## Live verification

All 19 new or changed files and 47 unchanged files matched the build byte for byte. Four unchanged files exceeded the download timeout. For those four the [public ETags](production/etag-checks.json) matched the first 32 hexadecimal digits of the BLAKE3 hash of the base64 file contents followed by the extension without its dot, as computed by Wrangler 4.172.1. Their build SHA-256 values also matched [the full October downloads](../spark-upstream-2026-10-12/production/public-bytes.json). The [file comparison](production/public-bytes.json) excludes `_headers`, which configures hosting. The [response headers](production/headers.json) set `no-store` for the entry page, release manifest and update scripts. Hashed assets remain immutable.

[Installed Chrome](production/hosted.json) showed ten boats, 33 passengers and thirteen launch targets on WebGPU and forced WebGL at 1280×800 and Canvas at 390×844. Each scene launched Imperial Crown and reached its burst without a page error. The captures use seed 42 at Standard, about 4.2 seconds after the burst. The GPU captures include 40 seconds of simulated idle time before launch and a settled presentation frame. [Desktop WebGPU](production/webgpu-signature.png) · [Desktop WebGL](production/webgl-signature.png) · [Portrait Canvas](production/canvas-signature.png)

[Five large transfers](production/transfers-initial.json) hit the 25-second verification timeout. The updated canoe map completed on retry. The remaining four files are covered by the ETag comparison above. The [first WebGPU attempt](production/hosted-first.json) and [follow-up](production/hosted-retry.json) reached the ready screen but timed out waiting for all optional artwork during file downloads. The isolated check on an NVIDIA Ampere adapter activated all nine assets and rendered the burst. These runs do not establish performance on slow networks.

The [upgrade test](production/cache-upgrade.json) started with a real October tab in an isolated browser profile on the production domain. It stayed on October until **Settings → Device → Update app and restart**. Activation removed obsolete Firecrackers caches and preserved unrelated storage and local data. The updated app then reloaded and launched a firework offline. No site-wide purge was needed.

For an authorized rollback, authenticated Wrangler can restore the retained version with `wrangler versions deploy 04239f14-7971-4fd4-ab1a-894d2bbfe10e@100% --config wrangler.jsonc --name firecrackers`. Verify the public fingerprint again after a rollback.
