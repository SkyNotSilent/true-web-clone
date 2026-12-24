# True Web Clone

**Turn a public web page into an editable local prototype.** Keep an original, try a redesign and check that the interactions still work.

[Try four live sites](https://skynotsilent.github.io/true-web-clone/play/) · [Watch 24s](https://skynotsilent.github.io/true-web-clone/#film) · [Download the skill](https://skynotsilent.github.io/true-web-clone/download/true-web-clone.zip) · [Motion tests](https://skynotsilent.github.io/true-web-clone/trials.html) · [简体中文](README.zh-CN.md)

<a href="https://skynotsilent.github.io/true-web-clone/#film">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/media/preview.webp">
    <img src="docs/media/poster.jpg" width="960" alt="Watch True Web Clone in action with a WebGL sculpture, kinetic type, a photo carousel and a record sleeve">
  </picture>
</a>

True Web Clone is an open-source **Codex skill** and a **Node.js command line tool**. It uses Playwright to save the HTML, styles, scripts and assets a page requests. It records interactions at two viewport sizes and replays them against the local copy. The same workflow runs on unfamiliar URLs. The case studies stay outside the skill.

- **Designers** can try new copy and brand colors on a working page before touching production.
- **Developers** can check a migration against a frozen reference, down to a menu, a lazy image or a missing font.
- **Teams** can build several options from one capture. An edits file records what changed and a browser report shows what was tested.

## Try the same gesture after a redesign

Open any example. Change a headline or color and switch between **Original** and **Edited** during the interaction. The [playground](https://skynotsilent.github.io/true-web-clone/play/) previews edits on bundled sites in your browser. Save `edits.json` and [apply it to a local capture](examples/playground/).

| Live example | What to change | What to try |
| --- | --- | --- |
| [3D sculpture](https://skynotsilent.github.io/true-web-clone/play/#alloy) | Metal finish and title | Drag to rotate. Switch shapes and return. |
| [Kinetic type](https://skynotsilent.github.io/true-web-clone/play/#pulse) | Letters and ink | Hold, move and release. Switch from dots to lines. |
| [Photo carousel](https://skynotsilent.github.io/true-web-clone/play/#trail) | Upload a new cover locally | Swipe to the snow story and return. Save the cover beside the JSON. |
| [Record sleeve](https://skynotsilent.github.io/true-web-clone/play/#vinyl) | Album name and palette | Open and close the tracks. Watch the record slide back. |

**[Pick an element in Studio](https://skynotsilent.github.io/true-web-clone/demo/?studio=1)**. Select **Night Shift**, type a new album title, choose **Preview page** and open **Tracklist**. Choose **Export edits** to keep your changes. The [original demo](https://skynotsilent.github.io/true-web-clone/demo/) stays intact.

## Try it in Codex

You need Node.js 20+, npm and Chromium. [Download the ZIP](docs/download/true-web-clone.zip) and extract its `true-web-clone` folder into [a Codex skills directory](https://learn.chatgpt.com/docs/build-skills), such as `~/.agents/skills/`. Run these commands from inside the extracted folder.

```sh
npm ci
npm run browser
```

Start a new session and try this prompt with the included demo.

> Use $true-web-clone on https://skynotsilent.github.io/true-web-clone/demo/ . Keep an original and make another release called Day Break by Sora Lane. Change the sleeve to red and the paper to yellow. Open and close the tracklist on both versions with desktop and touch input. Show me the record sliding out and back in experience.html.

## Reproduce the demo from a checkout

The example starts its own local source and shuts it down before creating the edited page. You can run it without a coding agent or an API key. After installing dependencies it needs no external website.

```sh
git clone https://github.com/SkyNotSilent/true-web-clone.git
cd true-web-clone
npm ci --prefix skills/true-web-clone
npm run browser --prefix skills/true-web-clone
node examples/field-notes/run.mjs outputs/sideform
node outputs/sideform/variant/serve.mjs
```

Follow the printed address and select **Explore tracks**. Press Ctrl+C to stop the preview. Open `outputs/sideform/variant/experience.html` or [scrub the recorded transitions online](https://skynotsilent.github.io/true-web-clone/replay.html). [See the two actions and four edits](examples/field-notes/).

| Original · Night Shift | Variant · Day Break |
| --- | --- |
| ![Blue record sleeve, Night Shift by Kite Assembly](docs/media/before.jpg) | ![Red record sleeve, Day Break by Sora Lane](docs/media/after.jpg) |

## Clone an unfamiliar page

From the checkout, replace `URL` with a page you have permission to reproduce. Every output directory must be new. Omit `--out` on capture to generate one.

```sh
SKILL=skills/true-web-clone
URL=https://skynotsilent.github.io/true-web-clone/demo/
node "$SKILL/scripts/clone.mjs" "$URL" --experience --out outputs/original
node outputs/original/serve.mjs
```

Open `outputs/original/comparison.html` for source, replay and pixel differences. Read `BRIEF.json` for attempted and untested controls. If your mobile menu or second tab was missed, [target the observed control](skills/true-web-clone/references/runner.md) in a fresh capture. Recheck a repaired local copy with `node "$SKILL/scripts/clone.mjs" --verify outputs/original`.

### How much of the page works?

Treat a clone as verified for **specific actions on specific screens**. Test the source, repeat offline and try again after editing.

| Question | Evidence to check |
| --- | --- |
| Does it look right? | Compare both layouts, assets, fonts and missing requests in `comparison.html`. |
| Does the input work? | Drag, wheel or swipe in both directions. In `experience.html` inspect the transition, the destination and the way back. A moving background can mask a frozen control. |
| Does media actually play? | Check the visible content and advancing video clocks. An empty 3D grid can still react to a drag. |
| Can the animation stop? | Watch the same region while playing, paused and playing again. Check a transient label during the action and the settled state after release. |
| Did the edit survive? | Inspect real text color, adjacent elements, the open panel and its return state. Edit checks keep the original result separate. |

For a named interaction, start with `node "$SKILL/scripts/clone.mjs" "$URL" --inspect --out outputs/scout`. Use `TARGETS.json` to fill in the steps in `outputs/scout/plan.json` and capture it into a new folder. The [plan guide](skills/true-web-clone/references/runner.md) covers entrance sampling, signed movement, touch gestures and checking several videos. Add `--browser chrome` for an installed Google Chrome when the page needs WebGPU or additional codecs.

## Edit the copy

```sh
node "$SKILL/scripts/edit.mjs" --studio outputs/original
```

In the printed local preview, select a heading, change its text or style, then choose **Export edits**. Move the downloaded `edits.json` into the checkout, stop Studio with Ctrl+C and run the next commands.

```sh
node "$SKILL/scripts/edit.mjs" outputs/original edits.json --out outputs/variant
node outputs/variant/serve.mjs
```

The variant has its own assets, change list and server. Changes apply in the browser, so use `serve.mjs` for the preview. The [editing guide](skills/true-web-clone/references/editing.md) covers JSON for image replacements, typography and CSS variables. Edit the JSON and choose a new destination to try another direction. `EDIT-REPORT.json` checks the requested changes and replays the captured steps. Inspect the screenshots for wrapping and contrast.

**Try an unrecorded path.** With Chrome installed, open an isolated window and go one step past the captured sequence. The page can make GET requests only to the local replay. Close the window for HTTP error, blocked request and script exception counts. Repeat with `outputs/original`.

```sh
node "$SKILL/scripts/play.mjs" outputs/variant --browser chrome
node "$SKILL/scripts/play.mjs" outputs/variant --browser chrome --touch
```

Images missing on a phone? The same width can request different files at 1×, 2× and 3×. Include `"extraMobileDpr":[2,3]` in your [capture plan](skills/true-web-clone/references/runner.md#check-responsive-images-on-a-phone) and try `--touch --dpr 2` on both copies.

For a title that animates word by word, [preserve its layers and limit color to a theme](skills/true-web-clone/references/editing.md#change-an-animated-title-in-one-theme). The JSON can change the label in both modes and leave the site's own light-mode color intact.

## What did the skill change?

[Ten Awwwards sites tested with GPT-5.6 sol](examples/motion-trial/) cover a WebGPU gallery, a video panel, rotating headlines, an immersive exhibition, virtual scrolling, a press-and-hold scene, two spinning wheels, generative art, a 3D story with chapter jumps and a live clock with a swipeable portfolio. We used fresh contexts with and without the skill. We exercised each source in Chrome, blocked outside requests for the copies and repeated the journey after editing.

**[What happens after you close the panel?](https://skynotsilent.github.io/true-web-clone/trials.html)** On Baseline Studio, both follow-up runs got three videos playing. The unaided redesign briefly returned home and then showed an error. The assisted redesign kept playing. Three more runs at normal browser speed reproduced this difference. Two recordings with controlled animation timing missed the error. The [case notes and measurements](examples/motion-trial/) separate the original trial from these rechecks.

**[Can a paused page still react?](https://skynotsilent.github.io/true-web-clone/trials.html#pulse)** Both booleanSequence redesigns produced a ripple when tapped during Pause. Switch the symbol set and the difference becomes visible. The unaided edit changed the whole blue theme. The assisted one kept the yellow confined to the requested sentence. We used a second JSON file to improve its readability on white.

**What can still break?** On Griflan Labs the unaided redesign in the follow-up lost the artwork after scrolling. The assisted one kept a curved wall and 11 advancing video textures during the drag, with some files still missing. On Fine Acts both redesigns spun the wheels twice. Only the unaided one changed the rotating phrase correctly. [Inspect the data locally](examples/motion-trial/method.md) with `python3 examples/motion-trial/compare.py griflan drag --delivery both`.

[Try a third design](https://skynotsilent.github.io/true-web-clone/trials.html#handoff) by editing the artist credit in the record shop example. Compare the two backgrounds and download an edit file that also checks the credit after you close the tracklist.

### Earlier screenshot tests

We gave independent, fresh agents the same tasks and browser tools, with or without the skill. Counts below are **paired screenshots with at most 2% different pixels**, using pixelmatch at sensitivity 0.1.

| Trial | Without skill | With skill | What we observed |
| --- | ---: | ---: | --- |
| GPT-6 · Bootstrap, Glide and Inkfish | 11/17 | 13/17 | Both extra matches came from Glide on mobile. Both agents missed the full Inkfish video experience. |
| GPT-5.6 · synthetic workshop, original and variant | 8/8 | 8/8 | Both loaded the schedule offline. The skill delivered a reusable command that built a third version from changed JSON. |

These are single runs with related frames. The public-page trial predates Studio. The synthetic task used an earlier packaged editor. They cannot establish a general success rate. [Read the methods, gaps and per-frame results](examples/agent-trial/).

**More evidence** · [Awwwards case notes](examples/awwwards/) · [15 early URL trials, including failures](examples/generalization/) · [3D and WebGL troubleshooting](skills/true-web-clone/references/complex-motion-3d.md)

## Limits and responsible use

- **PASS** covers sampled states. **REVIEW** means inspect differences or missing requests. **BLOCKED** means verification could not finish. Exit codes are 0, 2 and 1 respectively. Input errors also exit 1.
- The runner captures one page. Private APIs, service workers, protected video, varying animation phases and 3D scenes can leave gaps. A local copy cannot reconstruct a backend or the original authoring project.
- Use only authorized pages. Avoid credentials, forms and transactions. Captured JavaScript still executes, so use disposable browser profiles and keep captures and request logs private. The MIT license covers this project. Other sites retain rights to their own materials.

## Development

Run `npm test --prefix skills/true-web-clone` from the checkout after installing Chromium. Run `python3 tests/package.py` to rebuild the distributable and `python3 tests/package.py --check` to compare every packaged file with its source. The ZIP excludes dependencies, trial inputs and captures.

[MIT License](LICENSE) · [Skill instructions](skills/true-web-clone/SKILL.md) · [Report a reproducible issue](https://github.com/SkyNotSilent/true-web-clone/issues)
