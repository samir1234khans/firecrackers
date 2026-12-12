# Waterfront light and controls

## Build under review

- The starting point is [main after PR #52](https://github.com/samir1234khans/firecrackers/commit/166ea51083fa91707ef5e2bff4bb965ca0184740), build `2026-12-11.1`. The merged tree matches the branch used for the initial comparisons.
- [Application changes](https://github.com/samir1234khans/firecrackers/commit/98cec4f1d06d60a7aef425bba57184976bde8479) identify as `2026-12-12.1`. The release generator reports 206 inputs and SHA-256 `7e53f07c1a9bc786fd9d922cbc7e1472bad6a3e6875172a524e2ddcb64c35792`.
- The public [release record](https://firecrackers.mainandmany.com/release.json) still identified `2026-10-12.1` during review on 12 December. This work leaves production, deployment settings and the deliberate update flow unchanged.

## Design decisions

The same screen serves someone launching one effect on a phone, a spectator watching a full show, and a creator placing and recording bursts. Retain the dark blue glass, gold accents, moon entrance, logo and uninterrupted waterfront. Give the brightest values to the aerial effects. Keep the launch area accessible while looking through the waterfront options. Show the selected family and shortcuts where width permits, then collapse the labels before reducing the touch areas.

The [City of Sydney harbour photographs](https://news.cityofsydney.nsw.gov.au/photos/in-pictures-sydney-welcomes-the-new-year) informed the local colour on moving water. The [Nagaoka festival material](https://nagaokamatsuri.com/img/img_faq_brochure.pdf) informed the scale and spacing of the light against a dark skyline. [Patatap](https://patatap.com/) provided a reference for direct interaction. The rendering uses the project's assets and original procedural work.

## Changes to inspect

- Watch Gold Willow fall against the sky. Trails taper, hot cores keep their colour and the strongest bursts cast a fading glow into the haze. Reduced flash and motion remain independent.
- Compare the moon path, pier lights and lamp reflections as the boats move. The two quay lamps light the wet foreground. Ten boats and 33 passengers remain in the scene.
- Launch Grand Finale, browse other effects during the flight and return to the stage. All 13 identities retain their original order. The selected launch stays committed. Closing Browse returns keyboard focus to the invoking button.
- Check a small landscape phone, the waterfront menu, Studio and Capture. The full app retains recipe sharing, sound opt-in, offline installation and explicit updates. No new dependency or service is required.

## Local checks

The production build, strict TypeScript lint and 470 automated tests passed. The new browser check passed in both Canvas and Chromium software WebGL at 320×480, 390×844, 844×390, 1024×660 and 1280×800. It checks stage geometry, unobstructed launch buttons, moon clearance, focus restoration and two live simulations. A final whitespace cleanup in CSS changed the input hash. The rebuilt output was byte-identical outside the generated release record.

The stage and upstream browser suites passed on an earlier iteration. The first combined Grand Collection run reached the mobile WebGL pause and settings check before its 620-second local wrapper expired. Some concurrent browser runs exceeded their startup time limits. These are partial results. See the pull request checks for the independent runs.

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
npm run test:viewability
GRAND_PROJECT=desktop npm run test:grand
GRAND_PROJECT=mobile npm run test:grand
VIDEO_FLOW_URL=http://127.0.0.1:4173/ npm run test:e2e
```

The new test writes PNGs to `test-results/waterfront-visual` with backend, resolution, seed `20260916` and family in the filename. The test freezes the simulation clock and advances it to specific phases. The separate 1200×800 comparison uses software WebGL, Ultra, the same seed, reduced motion and the ready scene, then Gold Willow at 6.15 seconds, Ruby Dahlia at 5.5 seconds and Grand Finale at 5.95 seconds with 12 seconds of simulation between captures.

Software rendering and emulated viewports do not qualify real phone input, Safari, hardware WebGPU, sustained frame pacing, temperature or battery use. Those checks remain open.
