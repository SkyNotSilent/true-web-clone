# One page, two releases

Sideform is an original interactive record label page included in this repository. Use it to practice an authorized redesign, including an offline interaction check.

[Open the live source](https://skynotsilent.github.io/true-web-clone/demo/) · [Scrub both animations](https://skynotsilent.github.io/true-web-clone/replay.html) · [Watch the walkthrough](https://skynotsilent.github.io/true-web-clone/#film) · [Read the edits](edits.json)

| Before | After |
| --- | --- |
| ![Night Shift, blue sleeve](../../docs/media/before.jpg) | ![Day Break, red sleeve](../../docs/media/after.jpg) |

## Run it locally

From the repository root with Node.js 20+ and npm, install the skill dependencies and Chromium once. Pick a new output folder for every run.

```sh
npm ci --prefix skills/true-web-clone
npm run browser --prefix skills/true-web-clone
node examples/field-notes/run.mjs outputs/sideform
node outputs/sideform/variant/serve.mjs
```

The [example runner](run.mjs) serves [the source](../../docs/demo/) on a random loopback port. It adds that URL to [a two-step plan](journey.json) and passes the plan to the standard capture command. Playwright opens the tracklist, checks that the songs are exposed, closes it and checks that the button has collapsed. The runner stops the source server before building the variant from the capture and four changes in `edits.json`.

| Target | Change |
| --- | --- |
| Release page | Set the paper, sleeve and accent variables to yellow, red and near-black |
| Title | Night Shift → Day Break |
| Artist | Kite Assembly → Sora Lane |
| Button | Tracklist → Explore tracks |

In the recorded run, six settled source and replay pairs had 0% differing pixels. They cover initial, open and closed states at 1440 × 900 and 390 × 844 with emulated touch. The edited page passed its separate checks. Open `original/comparison.html` for the stills, then `variant/experience.html` to compare the transition before and after editing. Scrub the timeline to see the vinyl slide out, the three song names appear and the sleeve rotate back. Exact intermediate frame times vary.

Select **Full path** to play all the steps in sequence. **Show input** toggles the recorded pointer position. In both directions the plan checks that the center of the disc travels at least 14 CSS pixels. In the published sample we measured about 54 px on desktop and 23 px on touch. The editor checks the new button label again after closing. Try the result in a fresh offline window with `node skills/true-web-clone/scripts/play.mjs outputs/sideform/variant --browser chrome` when Chrome is installed.

## Make a third release

Open [Studio in the browser](https://skynotsilent.github.io/true-web-clone/demo/?studio=1) or start it locally with the command below. Select **Night Shift** and type **First Light**. Choose **Preview page** and open and close the tracklist. Choose **Resume editing** and **Export edits**. Save the download as `third.json` in the repository root. If you started a local editor, stop it with Ctrl+C.

![Studio previewing First Light with the text, color and size controls open](../../docs/media/studio.jpg)

```sh
node skills/true-web-clone/scripts/edit.mjs --studio outputs/sideform/original
```

Apply the exported change to the original capture from the first step. This works with the file exported by the online editor too. To keep the palette or artist changes from Day Break, combine the desired rules first, with one entry per target.

```sh
node skills/true-web-clone/scripts/edit.mjs outputs/sideform/original third.json --out outputs/third
node outputs/third/serve.mjs
```

The variant is an independent local preview. Use its server so the browser receives both URL mappings and edits. Change the original application if you want to ship a new production release.
