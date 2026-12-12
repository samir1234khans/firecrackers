# Directional burst light

The reflection shader directs a small source’s colour toward the water below it. Coarse swells shape a restrained fill where the mirror of a near launch falls behind the quay. A view-dependent glint uses the reflected eye ray and shared wave normals. On the bank, distant ridges have softer contrast and the existing occupied windows dim with depth. The damp coping picks up the colour of the strongest nearby burst.

The desktop comparison used headless installed Chrome, forced WebGL 2, Standard detail, 1280×800 and seed 42. The baseline was the archived production artifact for application source `607ac37`. The isolated candidate built the same source and applied the water, bank and coping edits with the same art and camera. The 26 deterministic captures had zero page errors and used one reflection target at 15 Hz. Fleet pose can differ slightly between runs. The candidate images precede the final cleanup that removed a mathematically redundant normalization and moved constant terrain grades outside the vertex loop.

| Matched instant | Baseline display luma, left / center / right | Candidate display luma, left / center / right |
| --- | --- | --- |
| Idle, 20.00 s | 11.0 / 10.0 / 13.7 | 11.0 / 10.0 / 13.7 |
| Sapphire Saturn center, 24.00 s | 58.4 / 81.7 / 46.4 | 11.8 / 44.2 / 10.0 |
| Gold Willow near-right, 55.45 s | 25.1 / 60.4 / 48.6 | 11.0 / 28.8 / 12.2 |
| Gold Willow near-left, 86.80 s | 56.9 / 43.0 / 29.7 | 18.2 / 9.2 / 13.7 |
| Gold Willow far-left, 119.32 s | 11.9 / 12.6 / 12.2 | 13.3 / 10.9 / 10.8 |

Luma is the median of `0.2126 R + 0.7152 G + 0.0722 B` in the original PNG on a 0–255 display scale. The three rectangles are 190×70 starting at y=610 and x=95, 665 and 1035. For near-left and near-right Willow, the candidate’s brightest 72-pixel strips are centered at x=412 and x=944. The broad rectangles intentionally sample beyond the hotspots. Far Willow reads as a smaller broken patch near the distant bank. [All phases and light anchors](captures.json)

| Scene | Baseline | Directional |
| --- | --- | --- |
| Center Saturn | [Before](baseline-saturn-center-open.webp) | [After](candidate-saturn-center-open.webp) |
| Near-left Willow | [Before](baseline-willow-left-open.webp) | [After](candidate-willow-left-open.webp) |
| Near-right Willow | [Before](baseline-willow-right-open.webp) | [After](candidate-willow-right-open.webp) |
| Far-left Willow | [Before](baseline-willow-far-left-open.webp) | [After](candidate-willow-far-left-open.webp) |

The focused wave, reflection, shoreline and lifecycle suites passed 46 tests, including coverage for bounded light packing, rejected invalid anchors, reduced flashes and switching to a view without water. The comparison establishes the shader’s visible behavior under these capture settings. App-frame timing and hardware GPU duration require separate measurements.
