# Awwwards homepage checks

These are snapshots from 2026-12-23. Awwwards supplies the [monthly selection](https://www.awwwards.com/websites/sites_of_the_month/) and [annual winners](https://www.awwwards.com/annual-awards/winners). The live sites can change after winning. We tested the current homepages, with no login, on Chromium at 1440 × 900 and an emulated touch viewport of 390 × 844. Source captures used the configured origins, with writes and analytics excluded. Inspect those exclusions alongside the images.

## Development history

The four captures below used hand-selected checks, asset origins or local changes. They informed reusable fixes and are excluded from the [URL-only evaluation](../generalization/). The installable skill has no per-domain routing or named commands. The [archived measurements](results.json) describe those earlier runs only.

For a current comparison, use the [same URL command](../../README.md#clone-an-unfamiliar-page) on any public page. Inspect the actions actually discovered at each width. A new run can cover different states than the original experiments.

## What we found

| Award entry | Capture | What the replay showed |
| --- | --- | --- |
| [Dropbox Brand](https://www.awwwards.com/sites/dropbox-brand) | 13 files, 7 frames | PASS. Two scroll stops and desktop Logo hover matched. Each side loaded five font faces. |
| [Anime.js](https://www.awwwards.com/sites/anime-js) | 70 files, 4 frames | REVIEW on replay. The initial run passed. A later mobile hero frame differed by 2.04%. Both copies animated and Learn more advanced on both widths. |
| [Oryzo AI](https://www.awwwards.com/sites/oryzo-ai) | 150 files, 4 frames | REVIEW. The loader exited and six canvases survived scrolling to 2,000 px. Typekit and Vimeo remained external. |
| [Lando Norris](https://www.awwwards.com/annual-awards/winners) | 89 files, 4 frames | REVIEW. The public CDN plan recovered Webflow, Rive and scene assets. Some 3D requests still failed during local playback. |

A frame counts one source/local pair. The 2% review threshold uses pixelmatch at sensitivity 0.1. A changed-pixel ratio can vary on animated content. A low value alone cannot establish complete motion or full-page coverage.

- **Dropbox Brand** exposed a loader that adds the protocol to a protocol-relative font URL. The first visually identical replay loaded only three font faces. Preserving the URL form restored both missing faces. Scroll to the end before hovering the Logo tile.
- **Anime.js** loads a GLB and a Draco decoder. The historical test checked those paths and samples a second frame around 450 ms after the first. The hero plays independently in each context. Compare the moving graph and the stable lettering separately. Both post-click frames differed by less than 1%.
- **Oryzo AI** marked the document ready while the preloader was still visible. The historical test waited for the overlay to hide. A later live attempt stalled after 105 files due to connection errors. Bounding concurrent requests and retrying connection resets once produced a complete capture. A buffered MP4 can cancel a range transfer. Both saved clips reached playback readiness. The external Vimeo player is separate.
- **Lando Norris** was first tried without a preset. That run captured only two files and produced zero changed pixels on all four pairs because both sides lacked the same CDN resources. The runner flagged the exclusions. The follow-up experiment added the public site assets and Rive runtime. We kept integrity-checked files byte-identical and added local font declarations, an image override and a first-party analytics exclusion to the local candidate. These manual corrections are outside the JSON plan. They restored two local fonts, but the original CSS still requested external fonts. The 3D scene needs visual review.
- **Grids** returned an HTTP 429 security check in an exploratory visit. No attempt was made to bypass it. It is excluded from the four comparisons.
