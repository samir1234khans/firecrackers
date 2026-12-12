# Waterfront light and controls in production

[Firecrackers](https://firecrackers.mainandmany.com/) received **2026-12-12.1** on 12 December 2026. [PR #53](https://github.com/samir1234khans/firecrackers/pull/53) refines the trails and haze, adds local reflections from pier lights and moonlight, and improves the launch controls on small screens. The [design and test notes](REVIEW.md) record two layout issues fixed before promotion.

## Release identity

| Item | Verified value |
|---|---|
| [Main application merge](https://github.com/samir1234khans/firecrackers/commit/498ee5514a16c480ece677129d3b98265ff29966) | `498ee5514a16c480ece677129d3b98265ff29966` |
| Reviewed source | `abc787f24305a7eeb874345b6e8ca86072c8b2fe` with the same Git tree as the merge |
| [Public manifest](https://firecrackers.mainandmany.com/release.json) | `0c166a4f241838e08f68021846fb11b4e4f6ce3f7a301e5865d3c176c7006ad8` over 206 inputs |
| [Main build archive](https://github.com/samir1234khans/firecrackers/actions/runs/48994340079/artifacts/16624943433) | `grand-collection-build` with SHA-256 `97383c37531c33c377e1d134a509e83bee6d1131a96158cb3b13cd1f3f6430c3` |
| Cloudflare Worker | `firecrackers` version `31ea8c98-7cdf-4a93-bd57-530a1d9202bd` |
| Deployment | `b50a3430-26d5-4e4a-a976-5302a54588a8` at 2026-12-12 16:26:14 UTC, 100% traffic |
| [Previous release](../graphics-review-2026-12-11/PRODUCTION-2026-12-12.md) | `2026-12-11.1`, retained version `f378e256-e76d-45f1-b58c-ef89f33f535d` |

## Promotion

The seven workflows on the final review revision passed. All [17 main runtime jobs](https://github.com/samir1234khans/firecrackers/actions/runs/48994340079) and [main documentation validation](https://github.com/samir1234khans/firecrackers/actions/runs/48994340093) passed. The engine ran 470 tests, type checking, lint, build, logical soak and audit. The two CI archive checksums matched GitHub's recorded digests. The main build matched all 71 files in the [review build](https://github.com/samir1234khans/firecrackers/actions/runs/48987662467/artifacts/16622667210), including the hosting rules.

The Cloudflare API staged the main archive's static files on the existing Worker. All 70 served files and the root page matched the archive by SHA-256 on the version preview. The first desktop preview attempt dropped to Low on the software renderer. The repeat passed at Standard with the same checks. The staging step left traffic on the previous version until the main checks completed. Activation kept the domain, headers, compatibility date and bindings unchanged.

## Public verification

The public [release manifest](https://firecrackers.mainandmany.com/release.json) matched the main artifact at 16:26:31 UTC. A full public download matched all 70 files and the root page by SHA-256. A separate HEAD check returned 69 matching ETags. The host omitted the ETag on the redirected index response. Both `/` and `/index.html` returned the correct 5,938 bytes. The HTML entry, release manifest, service worker and cache update script use `no-store`. Content-hashed scripts remain immutable.

At Standard quality with seed 42, Imperial Crown produced three bursts on 390×844 Canvas and 1280×800 software WebGL. These checks used input followed by deterministic time advances. Both scenes showed ten boats, 33 people and all 13 launch targets. All nine authored assets activated on WebGL. A separate 680×800 touch test ran at real time without the QA interface. The opening guide left a 20px gap to the tray, Multicolor Peony launched, and the panel handle measured 48px high.

A fresh browser profile opened the public app before deployment. The original tab stayed on `2026-12-11.1` until **Settings → Device → Update app and restart**. The update retired old app caches and retained the selected firework, volume, sound setting, unrelated local data and an unrelated cache. A cold offline reload displayed the new release and launched Imperial Crown.

The public Grand Collection suite passed 19 desktop and 24 mobile checks. The original launch and platform suite passed 13 desktop and 16 mobile checks. All 15 viewability and recovery cases passed across the initial runs and retries. The first overlapping runs hit timeouts reading the interface after a settings reload on both desktop and mobile, waiting on the tablet layout and navigating on narrow landscape. Both full launch suites and the two affected layout cases passed on repeat with the original timeouts and assertions. The runs used the repository tests through the workspace network proxy.

WebGL logged a Three.js warning about a missing vertex normal, also present in [the previous release's WebGL evidence](../graphics-review-2026-12-11/webgl-entry.json). The scene rendered and the launch checks passed. The warning remains open.

The [verification record](verification.json) includes the release and observation times, file comparisons, browser checks and upgrade results. Browser tests used Chromium with software graphics. Physical phones, Safari, hardware WebGPU, sustained frame rates, thermals and battery use remain unverified.

## Rollback

For an authorized rollback, restore the retained version with `wrangler versions deploy f378e256-e76d-45f1-b58c-ef89f33f535d@100% --config wrangler.jsonc --name firecrackers`. Confirm the public release returns to `2026-12-11.1` and the fingerprint matches the previous record. Recheck the deliberate update and offline launch.
