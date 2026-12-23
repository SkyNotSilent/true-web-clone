# How well does this transfer to a new page?

The unit of work is a user request on a previously unseen page. A successful response should preserve the requested behavior in an editable, local candidate and show evidence for it. A tool can reproduce a viewport while missing the one interaction the user cares about.

## Keep the evaluation separate

The installable skill is self-contained. All URL lists, expected answers, model weights and benchmark output belong outside it. The [earlier four sites](../awwwards/) informed development and never count toward a new-site score.

For each round we froze a copy of the skill, installed its dependencies independently and supplied an ordered JSON array of public URLs. Each entry gets the same command, anonymous browser, action discovery, budgets and thresholds. No site plan, model advice, manual fixes or second attempt enters the first-run numbers. The runner records a fingerprint before the first request. A site becomes a development example as soon as we inspect its results. For a new estimate, assemble another list before visiting the targets.

```sh
node tests/holdout.mjs skills/true-web-clone outputs/new-run path/to/urls.json
```

The parent directory must exist and the run directory must be new. See [the input format](final-urls.json). The suite writes `results.json` with per-frame percentages and source/local offsets. `comparison.html` covers runs that reached comparison. Failed starts stay in the denominator. Exit 2 means at least one page did not pass. Inspect every issue, especially a matching splash screen, an untested interaction or a dependency refused by the source.

## Pilot and follow-up

Measurements below come from 23 December 2026 on Chromium, Node 22.23.1, 1440 × 900 and 390 × 844 emulated touch. An issue is a distinct diagnostic message. Different missing file paths count separately. Issue counts describe individual runs and cannot rank sites. Each capture uses the public page at test time, which may differ from the award submission.

| Round | Site | Paired frames | Verdict | Finding |
| --- | --- | ---: | --- | --- |
| [First](pilot.json) | [Terminal Industries](https://www.awwwards.com/sites/terminal-industries) | 0 | BLOCKED | A 500-file limit prevented even the second visit to the same document. |
| First | [Tracing Art](https://www.awwwards.com/sites/tracing-art) | 6 | REVIEW | 403 font responses and missing image variants. The intro obscured several frames. |
| First | [MindMarket](https://www.awwwards.com/sites/mindmarket) | 7 | REVIEW | External images missing. |
| First | [Montfort](https://www.awwwards.com/sites/montfort) | 7 | REVIEW | A hover timed out and a texture decoder was missing despite low pixel differences. |
| First | [W3C disclosure navigation](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/) | 11 | REVIEW | The sampler opened a notice. That does not establish that the navigation example worked. An embedded frame was excluded. |
| [Second](holdout-results.json) | [Lama Lama](https://www.awwwards.com/sites/lama-lama-2) | 3 | REVIEW | An intro matched on mobile. A hover target disappeared and streaming playlists were excluded. |
| Second | [Siena Film Foundation](https://www.awwwards.com/sites/siena-film-foundation) | 2 | REVIEW | A video request timed out and playback differed. |
| Second | [The Line Studio](https://www.awwwards.com/sites/thelinestudio-com) | 7 | REVIEW | A protected video request was omitted. Overlay checks and visual differences need inspection. |
| Second | [Python](https://www.python.org/) | 7 | REVIEW | Seven identical pairs. The online console status endpoint was excluded. |

In the [separate regression runs](regression.json), the same general changes let Terminal Industries reach both widths. Hundreds of late frame requests still failed as the capture closed. MindMarket went from 75 to 128 recorded files and 74 to 3 issues. The remaining issues were changed pixels on animated frames. Neither run passed. These two sites must not be added to the unseen denominator a second time.

The next iteration waits for chained requests, checks sparse canvas intros, separates attempted controls from untested controls and keeps actions fixed during replay. The [offline tests](../../tests/clone.test.mjs) cover the specific failures with disposable pages and random ports or IDs.

## Third round and offline checks

First attempts on [three more URLs](final-results.json) and [three ordinary pages](ordinary-results.json) used the same build. The [mixed list](final-urls.json) and [ordinary page list](ordinary-urls.json) contain URLs only. Across all three builds there were 15 different first attempts, 13 reviews, two blocked runs and no strict passes. These were development iterations. Pooling different builds does not give a release pass rate.

| Third-round page | Pairs | First result | Evidence |
| --- | ---: | --- | --- |
| [htmx](https://htmx.org/) | 7 | REVIEW | The GitHub frame and API are unavailable offline. |
| [Era Residence](https://www.awwwards.com/sites/era-residence) | 6 | REVIEW | A redirected library was missing. The intro remained visible and the frames differed substantially. |
| [Why Zero](https://www.awwwards.com/sites/why-zero) | 2 | REVIEW | The initial scene and fonts diverged. |
| [SQLite](https://www.sqlite.org/index.html) | 0 | BLOCKED | The initial navigation timed out. |
| [Go documentation](https://go.dev/doc/) | 7 | REVIEW | Both sides excluded the same analytics service. |
| [Dan Luu](https://danluu.com/) | 7 | REVIEW | Both sides excluded the same analytics service. |

The [offline retest](offline.json) used copies with byte-identical source screenshots, source JSON and manifests. The verification fix records a failed analytics request as an exclusion only if the source also intentionally excluded that tracker origin. No image threshold changed. Go and Dan Luu passed seven sampled states each, with zero changed pixels. The htmx comparison also had zero changed pixels and correctly remained in review because the GitHub integration was missing. These are three rechecks, not fresh URLs.

## Agent comparison

See [independent trials with and without the skill](../agent-trial/) for the separate task-level evaluation.

## How to turn a failure into a reusable improvement

1. Keep the first attempt unchanged. Identify the earliest missing observation, such as a still-visible intro, an unrequested viewport or a lost follow-up request.
2. Reproduce that mechanism on a disposable page with different markup and generated control IDs. Include a negative control where screenshots agree but behavior is broken.
3. Change the shared capture, decision or verification logic. Run offline tests and replay the old capture when applicable. Keep hand corrections out of the distribution.
4. Freeze the package and measure it on new URLs and new requests. Count a task as completed only when the requested transition and its visible result were actually verified.
