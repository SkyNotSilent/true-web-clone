# Four websites to clone, change and try again

[Open the playground](https://skynotsilent.github.io/true-web-clone/play/) · [Watch 30 seconds](https://skynotsilent.github.io/true-web-clone/#film) · [Read the motion tests](../motion-trial/)

Drag the sculpture, then choose **Original** while the second shape is on screen. The finish and title change without resetting the shape. Type your own title, adjust the colors and save `edits.json`. Try a local image in Photos. Save the replacement image next to the JSON so it travels with the edit.

The browser playground applies a few editable fields to the bundled examples in memory. No site or photo is uploaded. The four references, interaction plans and sample edits are available below. Use the command line to make a separate local copy and compare its behavior. On a different website, inspect the available controls and choose new selectors.

| Live example | Try this | Files in the repository |
| --- | --- | --- |
| [Forma](https://skynotsilent.github.io/true-web-clone/play/#alloy) | Pause auto-rotation, drag the metal sculpture, change forms and resume. | [Source](../../docs/play/alloy/) · [Plan](../../docs/play/alloy/journey.json) · [Edit](../../docs/play/alloy/edits.json) |
| [Phase](https://skynotsilent.github.io/true-web-clone/play/#pulse) | Hold down on the letters. Check the effect during the hold, release it, then switch to lines. | [Source](../../docs/play/pulse/) · [Plan](../../docs/play/pulse/journey.json) · [Edit](../../docs/play/pulse/edits.json) |
| [Outpost](https://skynotsilent.github.io/true-web-clone/play/#trail) | Change the cover photo. Drag or swipe to the second story. Return to the first cover. | [Source](../../docs/play/trail/) · [Plan](../../docs/play/trail/journey.json) · [Edit](../../docs/play/trail/edits.json) · [Replacement](../../docs/play/trail/sunset.webp) |
| [Sideform](https://skynotsilent.github.io/true-web-clone/play/#vinyl) | Rename the record. Open the tracks, then close the list and watch the sleeve. | [Source](../../docs/demo/) · [Plan](../field-notes/journey.json) · [Edit](../field-notes/edits.json) · [Run offline](../field-notes/) |

## Make the photo edit locally

Use Node.js 20+ and run these commands at the repository root. Use fresh output directories for each run.

```sh
SKILL=skills/true-web-clone
npm ci --prefix "$SKILL"
npm run browser --prefix "$SKILL"

CASE=docs/play/trail
node "$SKILL/scripts/clone.mjs" "$CASE/journey.json" --out outputs/outpost
node "$SKILL/scripts/edit.mjs" outputs/outpost "$CASE/edits.json" --out outputs/outpost-edit
node outputs/outpost-edit/serve.mjs
```

Open the printed address, drag the cover and select the arrow to return. Stop the server with Ctrl+C. Compare `outputs/outpost/comparison.html`, `outputs/outpost/experience.html` and `outputs/outpost-edit/experience.html`. The first compares stills. The next two show source against copy and copy against edit.

For your own version, put the two downloaded files in `outputs/my-cover/`. Start from the same unmodified capture.

```sh
node "$SKILL/scripts/edit.mjs" outputs/outpost outputs/my-cover/edits.json --out outputs/my-edit
node "$SKILL/scripts/play.mjs" outputs/my-edit --browser chrome --touch
```

The last command uses installed Google Chrome in a separate window with external requests blocked. Try swiping back instead of using the arrow. For other examples, change `CASE` to `docs/play/alloy` or `docs/play/pulse` and use new output names. Forma's plan requires Chrome and WebGL 2. To try Sideform without a public URL, run `node examples/field-notes/run.mjs outputs/sideform`. Its [Studio](https://skynotsilent.github.io/true-web-clone/demo/?studio=1) uses the same editor distributed with the skill.

### Run without the hosted examples

Serve your checkout in a separate terminal with `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs`. Copy a plan to `outputs/plan.json` and change its URL to the corresponding loopback page, e.g. `http://127.0.0.1:8000/play/trail/`. Pass that plan to `clone.mjs`. Leave the edit file beside its image. Stop the source after capture to test the edited copy on its own.

## What to look for

- **Changing a cover can hide a jump cut.** If the first and last photos differ almost everywhere, check the **Between** measurement and the frames themselves. In one Outpost desktop run the edited peak and final change were both 94.1%. A frame partway through the drag differed by at least 78.8% from each end. A direct cut has no such in-between frame.
- **A moving reference can be out of phase.** In our local runs the original photo and record captures passed. The moving sculpture and type captures reported pixel differences. Both remained in `REVIEW`. The four sets of edited actions passed their own checks. A successful edit cannot clear issues on the original. Exit code 2 preserves the evidence for inspection. Check the images and actual gestures before using a capture.
- **A phone may choose different assets.** Include the relevant [pixel ratios](../../skills/true-web-clone/references/runner.md#check-responsive-images-on-a-phone) before capture when testing responsive images.

The [30-second film](../workflows/) follows Sideform from the URL through a local capture and a redesign. The final scene shows a new ORBIT showroom. The [earlier four-site montage](https://github.com/SkyNotSilent/true-web-clone/blob/437ba9d3e59c88d28f0bdaee764797e6d29efafd/docs/media/true-web-clone.mp4) also shows Studio and the playground. It uses controlled frame stepping, close-ups, time edits and input markers. The 60 fps export describes the film. Use the browser reports for measured timings. The outdoor images were generated for this project. The [awarded-site comparison](../motion-trial/) is a separate experiment. Third-party website captures are excluded from the repository.
