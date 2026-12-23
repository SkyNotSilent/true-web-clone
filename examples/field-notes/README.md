# One page, two releases

Sideform is an original interactive record label page included in this repository. Use it to practice an authorized redesign, including an offline interaction check.

[Open the live source](https://skynotsilent.github.io/true-web-clone/demo/) · [Watch the walkthrough](https://skynotsilent.github.io/true-web-clone/#film) · [Read the edits](edits.json)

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

The [example runner](run.mjs) serves [the source](../../docs/demo/) on a random loopback port. It passes **only the URL** to the standard capture command. The browser finds Tracklist and opens it at both widths. The runner stops the source server and builds the variant from the captured files and four changes in `edits.json`.

| Target | Change |
| --- | --- |
| Release page | Set the paper, sleeve and accent variables to yellow, red and near-black |
| Title | Night Shift → Day Break |
| Artist | Kite Assembly → Sora Lane |
| Button | Tracklist → Explore tracks |

In the recorded run, the four source and replay pairs had 0% differing pixels. They cover initial and open states at 1440 × 900 and 390 × 844. The variant passed the edit checks and reopened the disclosure at both widths. Look at `original/comparison.html` and `variant/EDIT-REPORT.json`. Select **Explore tracks** and confirm that the record extends and the three track names appear. Mobile uses emulated touch.

## Make a third release

Start Studio, click the album title, try a new name, and select **Export edits**. Save that file as `third.json` in the repository root. Stop Studio with Ctrl+C. If you also want to keep the palette and artist changes, merge the desired rules into one file, with one entry per target.

![Studio showing the selected title and editable properties](../../docs/media/studio.jpg)

```sh
node skills/true-web-clone/scripts/edit.mjs --studio outputs/sideform/original
```

Then build a fresh candidate.

```sh
node skills/true-web-clone/scripts/edit.mjs outputs/sideform/original third.json --out outputs/third
node outputs/third/serve.mjs
```

The variant is an independent local preview. Use its server so the browser receives both URL mappings and edits. Change the original application if you want to ship a new production release.
