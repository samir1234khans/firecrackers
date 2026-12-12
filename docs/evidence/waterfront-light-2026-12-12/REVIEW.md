# Waterfront light and controls

## Build under review

- The starting point is [main after PR #52](https://github.com/samir1234khans/firecrackers/commit/166ea51083fa91707ef5e2bff4bb965ca0184740), build `2026-12-11.1`. The merged tree matches the branch used for the initial comparisons.
- [Application changes](https://github.com/samir1234khans/firecrackers/commit/63fd2a6ef6a1f7d6bb8f75c0dd1f43e617b16696) identify as `2026-12-12.1`. The release generator reports 206 inputs and SHA-256 `0c166a4f241838e08f68021846fb11b4e4f6ce3f7a301e5865d3c176c7006ad8`.
- The [12 December release record](../graphics-review-2026-12-11/PRODUCTION-2026-12-12.md) arrived during review. The public [fingerprint](https://firecrackers.mainandmany.com/release.json) matched the `2026-12-11.1` baseline on recheck. This work leaves production, deployment settings and the deliberate update flow unchanged.

## Design decisions

The same screen serves someone launching one effect on a phone, a spectator watching a full show, and a creator placing and recording bursts. Retain the dark blue glass, gold accents, moon entrance, logo and uninterrupted waterfront. Give the brightest values to the aerial effects. Keep the launch area accessible while looking through the waterfront options. Show the selected family and shortcuts where width permits, then collapse the labels before reducing the touch areas.

The [City of Sydney harbour photographs](https://news.cityofsydney.nsw.gov.au/photos/in-pictures-sydney-welcomes-the-new-year) informed the local colour on moving water. The [Nagaoka festival material](https://nagaokamatsuri.com/img/img_faq_brochure.pdf) informed the scale and spacing of the light against a dark skyline. [Patatap](https://patatap.com/) provided a reference for direct interaction. The rendering uses the project's assets and original procedural work.

## Changes to inspect

- Watch Gold Willow fall against the sky. Trails taper, hot cores keep their colour and the strongest bursts cast a fading glow into the haze. Reduced flash and motion remain independent.
- Compare the moon path, pier lights and lamp reflections as the boats move. The two quay lamps light the wet foreground. Ten boats and 33 passengers remain in the scene.
- Launch Grand Finale, browse other effects during the flight and return to the stage. All 13 identities retain their original order. The selected launch stays committed. Closing Browse returns keyboard focus to the invoking button.
- Check a small landscape phone, the waterfront menu, Studio and Capture. The full app retains recipe sharing, sound opt-in, offline installation and explicit updates. No new dependency or service is required.

## Local checks

The first candidate passed the production build, TypeScript lint, 470 unit tests and the new visual checks in both Canvas and Chromium software WebGL at 320×480, 390×844, 844×390, 1024×660 and 1280×800. All 15 layout and recovery scenarios passed across the first run and a retry of five timeouts with the same time limits. Local combined Grand Collection and original launch runs hit a 620-second wrapper limit. The independent desktop and mobile jobs on GitHub subsequently passed those steps.

Two issues on the first PR revision needed corrections.

- At 680×800, the opening hint could cover Multicolor Peony until the guide faded. The full stage test originally passed under load. A faster standalone run reproduced the failure while the guide was present. The CSS now follows the measured column count. The new test opens directly at that width, checks for collisions before dismissal and checks the original targets.
- The resize control on compact panels measured 44px. The handle now inherits the same 48px target as the other panel controls.

The updated build passed strict TypeScript lint and production compilation with Node 22.16.0. An offline Chromium touch check at 680×800 reached all 13 buttons while the hint was visible, launched Multicolor Peony and measured the 48px handle. The standard stage suite passed 72 checks after the opening-hint fix. The updated handle passed the panel checks at 320×480, 375×667 and 393×851. All original visibility, hit testing and focus assertions remain in place. See [PR #53](https://github.com/samir1234khans/firecrackers/pull/53) for the latest workflow results.

### Reproduce

Use the pinned Node version and the lockfile. Run the following from the repository root.

```sh
npm ci
npx playwright install chromium
npm run lint
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

In a second terminal, with the preview running, execute the suites serially.

```sh
node tests/waterfront-visual-browser.mjs
npm run test:stage
node tests/transparent-panels-browser.mjs
npm run test:viewability
GRAND_PROJECT=desktop npm run test:grand
GRAND_PROJECT=mobile npm run test:grand
VIDEO_FLOW_URL=http://127.0.0.1:4173/ npm run test:e2e
```

The new test writes PNGs to `test-results/waterfront-visual` with backend, resolution, seed `20260916` and family in the filename. The test freezes the simulation clock and advances it to specific phases. The separate 1200×800 comparison used the first candidate before the two compact layout fixes. It uses software WebGL, Ultra, the same seed, reduced motion and the ready scene, then Gold Willow at 6.15 seconds, Ruby Dahlia at 5.5 seconds and Grand Finale at 5.95 seconds with 12 seconds of simulation between captures.

Software rendering and emulated viewports do not qualify real phone input, Safari, hardware WebGPU, sustained frame pacing, temperature or battery use. Those checks remain open.
