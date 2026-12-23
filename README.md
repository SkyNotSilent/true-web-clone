# True Web Clone

**Turn a public web page into an editable local prototype.** Keep an original, try a redesign and check that the interactions still work.

[Watch the 32-second film](https://skynotsilent.github.io/true-web-clone/#film) · [Download the skill](https://skynotsilent.github.io/true-web-clone/download/true-web-clone.zip) · [Live demo](https://skynotsilent.github.io/true-web-clone/demo/) · [简体中文](README.zh-CN.md)

[![Night Shift becomes Day Break in the True Web Clone walkthrough](docs/media/poster.jpg)](https://skynotsilent.github.io/true-web-clone/#film)

True Web Clone is an open-source **Codex skill** and a **Node.js command line tool**. It uses Playwright to save the HTML, styles, scripts and assets a page requests. It records interactions at two viewport sizes and replays them against the local copy. The same workflow runs on unfamiliar URLs. The case studies stay outside the skill.

- **Designers** can try new copy and brand colors on a working page before touching production.
- **Developers** can check a migration against a frozen reference, down to a menu, a lazy image or a missing font.
- **Teams** can build several options from one capture. An edits file records what changed and a browser report shows what was tested.

## Try it in Codex

You need Node.js 20+, npm and Chromium. [Download the ZIP](docs/download/true-web-clone.zip) and extract its `true-web-clone` folder into [a Codex skills directory](https://learn.chatgpt.com/docs/build-skills), such as `~/.agents/skills/`. Run these commands from inside the extracted folder.

```sh
npm ci
npm run browser
```

Start a new session and try this prompt with the included demo.

> Use $true-web-clone on https://skynotsilent.github.io/true-web-clone/demo/ . Keep an original and make another release called Day Break by Sora Lane. Change the sleeve to red and the paper to yellow. Open the tracklist on both versions at desktop and mobile widths and show me what changed.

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

Follow the printed address and select **Explore tracks**. Press Ctrl+C to stop the preview. [Compare both versions and see the four edits](examples/field-notes/).

| Original · Night Shift | Variant · Day Break |
| --- | --- |
| ![Blue record sleeve, Night Shift by Kite Assembly](docs/media/before.jpg) | ![Red record sleeve, Day Break by Sora Lane](docs/media/after.jpg) |

## Clone an unfamiliar page

From the checkout, replace `URL` with a page you have permission to reproduce. Every output directory must be new. Omit `--out` on capture to generate one.

```sh
SKILL=skills/true-web-clone
URL=https://skynotsilent.github.io/true-web-clone/demo/
node "$SKILL/scripts/clone.mjs" "$URL" --out outputs/original
node outputs/original/serve.mjs
```

Open `outputs/original/comparison.html` for source, replay and pixel differences. Read `BRIEF.json` for attempted and untested controls. If your mobile menu or second tab was missed, [target the observed control](skills/true-web-clone/references/runner.md) in a fresh capture. Recheck a repaired local copy with `node "$SKILL/scripts/clone.mjs" --verify outputs/original`.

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

## What did the skill change?

We gave independent, fresh agents the same tasks and browser tools, with or without the skill. Counts below are **paired screenshots with at most 2% different pixels**, using pixelmatch at sensitivity 0.1.

| Trial | Without skill | With skill | What we observed |
| --- | ---: | ---: | --- |
| GPT-6 · Bootstrap, Glide and Inkfish | 11/17 | 13/17 | Both extra matches came from Glide on mobile. Both agents missed the full Inkfish video experience. |
| GPT-5.6 · synthetic workshop, original and variant | 8/8 | 8/8 | Both loaded the schedule offline. The skill delivered a reusable command that built a third version from changed JSON. |

These are single runs with related frames. The public-page trial predates Studio. The synthetic task used the packaged editor. They cannot establish a general success rate. [Read the methods, gaps and per-frame results](examples/agent-trial/).

**More evidence** · [Awwwards case notes](examples/awwwards/) · [15 early URL trials, including failures](examples/generalization/) · [3D and WebGL troubleshooting](skills/true-web-clone/references/complex-motion-3d.md)

## Limits and responsible use

- **PASS** covers sampled states. **REVIEW** means inspect differences or missing requests. **BLOCKED** means verification could not finish. Exit codes are 0, 2 and 1 respectively. Input errors also exit 1.
- The runner captures one page. Private APIs, service workers, protected video, varying animation phases and 3D scenes can leave gaps. A local copy cannot reconstruct a backend or the original authoring project.
- Use only authorized pages. Avoid credentials, forms and transactions. Captured JavaScript still executes, so use disposable browser profiles and keep captures and request logs private. The MIT license covers this project. Other sites retain rights to their own materials.

## Development

Run `npm test --prefix skills/true-web-clone` from the checkout after installing Chromium. Run `python3 tests/package.py` to rebuild the distributable and `python3 tests/package.py --check` to compare every packaged file with its source. The ZIP excludes dependencies, trial inputs and captures.

[MIT License](LICENSE) · [Skill instructions](skills/true-web-clone/SKILL.md) · [Report a reproducible issue](https://github.com/SkyNotSilent/true-web-clone/issues)
