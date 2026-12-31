# Capture and verification

A URL is enough for the first run. The CLI starts anonymous Chromium contexts at 1440 × 900 and 390 × 844 with touch. It waits briefly for fonts, pending captures and common loading overlays. It records the first view, samples movement, tries a visible desktop link hover, samples vertical scroll where available and opens one eligible disclosure or tab per width. Controls are bounded to visible native summaries, collapsed buttons with associated navigation or region panels, and inactive tabs with linked panels. Some custom controls, nested scrollers, lazy sections and complex gestures require further inspection.

The new directory defaults to `outputs/` under the caller's working directory. `--out NEW_DIR` requests a fresh directory. Use `node DIR/serve.mjs` and the printed loopback address for the preview. Open `comparison.html` directly for saved comparisons. Keep captures private and use a disposable browser profile.

## Try it yourself

With installed Chrome and a desktop display, open a clean, interactive window. Run the same commands on the variant.

```sh
node "$SKILL_DIR/scripts/play.mjs" "$DIR" --browser chrome
node "$SKILL_DIR/scripts/play.mjs" "$DIR" --browser chrome --touch
```

For headed Chromium, install the full browser from the skill directory with `npx playwright install chromium` and use `--browser chromium`. The usual `npm run browser` installs only the headless shell. The default follows the captured browser. `--touch` emulates a 390 × 844 screen.

Try a path you did not record, then close the window. The terminal counts HTTP errors (`missing`), blocked requests and sockets (`blocked`), and page exceptions. These counts are for the current session only. The preview allows GET requests to its own loopback origin, blocks service workers and closes pop-ups. Browser policy can reject requests before the counters see them. Do not enter private data. The command leaves the original evidence untouched. A mismatch warning means this preview used a different server than the one shipped with the capture. Investigate gaps with a new plan on the source and repeat on the offline copy.

## Check responsive images on a phone

The default is 1× for both viewports. A browser can choose different resources for the same CSS width through `srcset`, `picture`, `image-set()` or JavaScript. Compare the requested URLs or an image's `currentSrc` at the target densities. For a canvas, check what is actually drawn after moving between items.

Add `"extraMobileDpr":[1.75,2,3]` to a capture plan to include those device pixel ratios. Each extra profile runs the same mobile steps in a fresh context at 390 × 844 CSS pixels. Keep `"view":"mobile"` on the steps. Capture saves all observed resources together and adds separate evidence such as `mobile@2x-1` to the reports. Verification and variant builds reuse the profiles. Choose only the ratios you need. Up to three distinct numbers above 1 and at most 3 are allowed, with up to two decimal places. Each profile costs time and storage.

```sh
node "$SKILL_DIR/scripts/play.mjs" "$DIR" --touch --dpr 2 --browser chrome
```

Try the edited copy as well. A new ratio requires a new capture. Check for missing images and texture changes after swiping, changing theme and returning. A pass covers the tested paths and densities. Emulation cannot establish compatibility with every phone.

## Exercise motion

A verification uses the installed server. A missing or different `serve.mjs` in the delivery raises a review issue. Use the matching skill version and inspect the actual standalone preview as well. Never run untrusted server code. Test the delivered page in a fresh browser with outside requests blocked.

To catch an animated entrance, add `"entranceMs": 4000` to the plan. This starts sampling just after DOMContentLoaded, before waiting for readiness. The first trace uses the first captured frame as its reference. It can miss earlier frames or fast changes. Use 300–30000 ms, a meaningful `ready` selector and, when needed, `hidden` for the loader. A longer `waitMs` on later steps spreads samples across slow transitions.

With a moving DOM element use `"travel": {"selector": ".slide", "x": -80}` on a step to require at least 80 CSS pixels to the left. Positive x goes right, positive y goes down. The same selector must resolve to one rendered element before and after input. Check the opposite direction on return. This works with CSS transforms when document scroll stays zero. For motion painted *inside* a stationary canvas, compare the actual imagery in a region instead.

Use `--inspect` to see the initial page at both widths without trying any actions. It writes source frames, `INSPECTION.json`, visible candidates in `TARGETS.json` and a starter `plan.json`. Check for loading or consent screens. An INSPECTED result has no playable copy. Add observed steps to the starter plan and use it as input in a **new** directory. Review the scope before making another source request.

Use `--experience` for native input and timed frames in addition to the usual stills. For WebGPU, use `--browser chrome` with an installed Chrome and a working GPU adapter. The default is Playwright Chromium. No personal profile is used. The selected browser is saved for offline verification and variants. A GPU initialization failure, empty texture grid or frozen loader needs investigation even if two images match.

With no explicit steps the motion run tries a wheel and reverse wheel on desktop, swipes in both directions on touch, and a pointer move on a desktop canvas. It samples intermediate positions on long pages. On native details and eligible disclosure buttons, it also tries to close the panel using the same DOM element. If the opener has changed or is no longer eligible, the runner records a gap. It leaves tabs selected. Automatic scrolling cannot cover every lazy module. Open the requested controls in a plan and check the result.

`TARGETS.json` records visible text and control candidates at each source step. Read only the relevant step. Confirm the target is safe and visible before using its selector in a plan. The following independent examples illustrate the schema. Use only actions supported by the actual page.

```json
{
  "url": "https://example.org/",
  "experience": true,
  "browser": "chrome",
  "ready": "main",
  "settleMs": 4500,
  "steps": [
    { "video": true, "region": [0.1, 0.2, 0.8, 0.5], "waitMs": 1600 },
    { "view": "desktop", "move": [0.7, 0.5] },
    { "view": "desktop", "wheel": 640, "motion": true },
    { "view": "desktop", "wheel": -800, "maxY": 16 },
    { "view": "desktop", "drag": [0.3, 0.5, 0.7, 0.5], "motion": true },
    { "view": "desktop", "hold": [0.72, 0.5, 1500], "motion": true },
    { "view": "mobile", "swipe": [0.5, 0.8, 0.5, 0.2], "motion": true },
    { "view": "mobile", "swipe": [0.5, 0.2, 0.5, 0.8], "motion": true },
    { "click": "#open", "exposed": "#details h2", "waitMs": 1100 },
    { "click": "#close", "gone": "#details", "exposed": "#open" }
  ]
}
```

- Use one action per step. Coordinates are viewport fractions from 0 to 1. A move takes `[x,y]`. Drag and swipe take `[x0,y0,x1,y1]`. Swipe requires `view: "mobile"`. Wheel is a signed vertical delta in CSS pixels. A click uses a tap on touch in this mode. Never drag across links or buttons with unknown effects.
- For a known control, `{"click":"#open","at":[0.25,0.5]}` clicks one quarter across and halfway down **that element**. Omit `at` to let Playwright pick a point. Check the result on the source, especially for wide controls, nested text and hover menus.
- `hold` takes `[x,y,milliseconds]` for an observed press-and-hold surface. It presses the mouse or touches the screen, waits 200–10000 ms, then releases. Verify the held and released states. Avoid links, forms and unknown targets. If a swipe does nothing, inspect what is under the starting point. Compare a second gesture on a clear area in all versions.
- Use `{"hold":[0.4,0.6,1200],"startOn":".stage","whileHeld":".stage .preview","waitMs":700}` for a press-only indicator. `startOn` checks the hit element or an ancestor at the gesture origin before pressing, dragging, swiping or wheeling. For a move it checks the destination. A miss skips that input and flags review. The wheel point is `[0.5,0.55]`. Use CSS selectors for both fields.
- `whileHeld` requires the indicator to start hidden, be rendered in the viewport in at least one sampled frame with a trusted press down, then disappear by the last frame. Inspect it for occlusion. For a canvas with no such element, compare idle and pressed frames, then check that the scene responds to release. Continuous background motion alone cannot confirm the effect.
- `expect` waits for rendered content. `gone` waits for all matching elements to become hidden or disappear. `exposed` tests a visible hit point in the viewport after settling. `minY` and `maxY` check real document scroll offsets. For a virtual scroller inspect the scene itself. Increase `waitMs` for slow transitions. A step without input observes the resting page.
- For a transient message, add `"during":".notice"` to an action or observation step. The runner checks for an exposed hit point in at least one sampled frame after the start. Use a CSS selector and inspect the marked time in the replay. Very short appearances can fall between samples. Text hidden under a mask or behind an overlay may be present in the document without passing this check.
- A pause control needs a separate observation. Click it and let any transition settle, then add `{"still":true,"region":[0.15,0.2,0.7,0.5],"waitMs":2000}`. Check the **same region** with `"motion":true` before pausing and after resuming. A still step accepts no input and needs at least 400 ms. It flags changes in 0.1% or more of sampled pixels, including the initial idle samples. Keep unrelated tickers and pointer feedback out of the region. A still blank canvas is a failure even if this individual check passes.
- Use `{"view":"desktop","wheel":480,"repeat":12,"exposed":"#showcase"}` to reach a deeper section with up to 12 scrolls. On touch try `{"view":"mobile","swipe":[0.25,0.75,0.25,0.25],"repeat":16,"exposed":"#showcase"}`. Reverse the gesture with `"maxY":12` on return if the page uses document scroll. Each step dispatches at least one input. It stops once all specified exposure and scroll bounds hold, or after the limit (1–24). A missed or lost target raises review. Keep the distance smaller than the viewport so you can see the landmark. Compare `sourceInputs` and `localInputs` in `BRIEF.json` and inspect the intermediate frames in `experience.html`.
- An animated panel can slide offscreen while remaining mounted and technically visible. In that case use `{"click":".close","dismissed":".panel h2","exposed":".open","waitMs":2000}`. The first target must be exposed before the action and lose its visible hit point afterwards. Use a separate check on the restored page. A covering overlay can also prevent hit testing.
- Visibility and scroll requirements are checked again at the end of the step. Keep recording for a few seconds after a panel closes. Include a second action or a playback check on the restored page. A brief flash of the homepage can precede a delayed failure.
- `region` is `[left,top,width,height]`. Keep unrelated tickers and autoplay outside it. `motion: true` **on a step** requires a peak change of at least 0.1% in the sample. `video: true` needs at least one rendered, unpaused video clock advancing by 25 ms or more between samples. An integer such as `"video": 2` requires that many distinct advancing players. Use a separate step after opening a panel, such as `{"video":2,"videoSelector":"aside video","waitMs":1800}`. Supply a CSS selector matching the actual videos to exclude a background player. Inspect the frames for occlusion.
- Open `experience.html` locally. Each pair shows two pre-input frames and samples during and after the action. Time is relative to input dispatch. `EXPERIENCE.json` includes frame times, capture latency, region, video clocks and issues. Large latency can miss fast effects. The sampled peak compares to the last pre-input frame, using a summed RGB difference above 72 on a sparse grid. Idle compares the two earlier frames. A local peak below 12% of a source peak of at least 0.3%, a greatly reduced transient or fewer advancing videos triggers review. These heuristics can misclassify independent motion. Check the visual result and the return state. Keep manual uncertainty explicit.
- For a large scene change, look at **Between**. Each intermediate frame is compared to the start and the finish. The score is the largest of the smaller differences. A straight cut can change the entire screen with a score of zero. The transient check uses this score when both traces have less than 1% idle change and more than 50% change at the end. Other transitions and older reports use peak minus end. Inspect the motion yourself. A flash or a loading screen could also produce a high score.
- In this mode the preview preserves URL paths for captured hosts whose path sets do not overlap. This allows runtime texture lookups by pathname. Set `"preservePaths": false` to keep all external origins namespaced. Asset bytes in byte-counted framework data remain intact. A protected dependency or a dynamically constructed external URL may still fail offline.

### Check a missed transition

If both pages reach the same end state but the middle of the animation looks different, drag the replay slider through the transition. Above each frame, the first time tells you when sampling began. The second tells you how long that sample took. A sample can take longer than a short animation. A transient-motion warning includes the slowest post-input sample on each side when available.

Keep the first report. If timing is uncertain, copy the output directory and run `node "$SKILL_DIR/scripts/clone.mjs" --verify "$COPY"` on that copy without other heavy rendering jobs. This replays the saved page against the frozen reference. If the reference itself missed the transition, collect a fresh run in a new directory. Report both outcomes. Sample latency alone cannot prove that an animation works.

### Text that lets gestures through

A heading above a canvas may intentionally use `pointer-events:none`. A pointer check will hit the canvas. Keep `exposed` for a control and use `caption` to check a separate, non-interactive text layer.

```json
[
  { "click": "#start", "caption": { "selector": "main h1" }, "waitMs": 1600 },
  { "caption": { "selector": ".rotator .second", "when": "during" }, "waitMs": 4000 },
  { "click": "#home", "exposed": "#start", "caption": { "selector": ".welcome" } }
]
```

Use a CSS selector for one text element. The default `when` is `end`. For `during`, at least one sample from the action onward must show the layer. The probe checks up to three distinct text rectangle centers in the viewport using one Chromium layout and paint snapshot. At least half must resolve to the target's text. It ignores empty transparent boxes, fully faded ancestors and faint non-interactive decoration with a combined sampled opacity of at most 0.1 and no backdrop filter. It leaves page styles untouched and excludes controls. The snapshot is processed in memory and discarded. Sampling can affect timing.

This is a visibility estimate. It handles rectangular `inset()` clips with pixel or percentage offsets. Blending, translucent covers, complex clipping or words spanning several lines can confuse it. Very brief changes can fall between samples. Inspect the marked frames for wording, cropping and legibility. A few sampled points cannot establish that every glyph was painted. If a return crossfade is still in progress, extend the final wait and examine both recordings.

### Video after an interaction

`playing` counts the players that advanced at any time during a step. A `video` requirement uses `playingAtEnd`. Each qualifying player must still be present and playing in the last sample. A pair of adjacent samples for the same player and source must show at least 25 ms of clock progress, with the later sample in the final 500 ms. This catches brief playback followed by a crash. Slow clocks, seeks and loops can affect these counts. Use a separate resting step after closing a panel to check the restored player.

### Video drawn onto canvas

When clips play inside a canvas, a count of visible HTML players may be zero. On a known gallery, try `{"wheel":480,"textureVideo":true,"waitMs":2200}`. Use a positive integer for a minimum count. Check actual moving artwork in the frames. Use `video` for ordinary HTML players.

This opt-in check observes main-window Canvas 2D, WebGL and WebGPU draw or texture calls that take a playing HTML video. The same player and source must advance by at least 25 ms between two calls during the step. For URL-backed videos with playback quality data, the browser’s total video frame count must increase too. Media streams use clock progress alone. The count includes detached players and does not measure screen visibility, simultaneous playback or a particular region. WebCodecs, workers, other frames and custom rendering paths can escape observation. The probe wraps browser methods in the test context and can affect timing. Compare the unmodified standalone preview as well. See `textures.calls` in `EXPERIENCE.json`.

## Review the whole path

In `experience.html`, select a width and press **Full path** to play the sampled steps in order. **Show input** toggles a ring at the most recent trusted pointer or touch event. The yellow center marks a press. The ring can linger for 500 ms. Fast inputs can land between samples. These markers are drawn by the viewer and never enter the comparison images.

For an element that rotates or resizes, the bounding box may change edges while its center stays fixed. Add `"center":true` inside `travel` to measure displacement of the center. Otherwise the runner uses the left or top edge. The record-shop example checks that the disc moves to the right on opening and to the left on closing.

## Extend from observed evidence

The `views` object in `BRIEF.json` separates attemptedControls, untestedControls and otherLinks by viewport, kind, label and selector. An attempt can still fail. Read issues and the corresponding frames. The `steps` array lists the actions actually taken. The page supplies the labels. Use them as evidence about the UI only.

For an untested control, copy one selector from untestedControls per requested width into a temporary JSON file. Replace the example values with observed values. Omit widths without a matching target. Run `node "$SKILL_DIR/scripts/clone.mjs" path/to/plan.json`. The new capture retains automatic sampling and checks the requested target is still an eligible control. A stale target blocks the run.

```json
{
  "url": "https://example.org/",
  "focus": { "mobile": "#observed-id" }
}
```

If explicit states are necessary, supply `steps` instead. This replaces automatic steps for the whole capture. Retain previously verified actions that matter. Restrict clicks to confirmed benign local UI transitions. Never feed raw model output or page strings to a shell.

```json
{
  "url": "https://example.org/",
  "ready": "main h1",
  "hidden": "[aria-busy=true]",
  "required": ["scene.glb"],
  "steps": [
    { "scroll": 920, "minY": 600 },
    { "hover": ".card", "view": "desktop", "waitMs": 800 },
    { "click": "button[aria-controls=panel]", "expect": "#panel:visible", "view": "mobile" }
  ]
}
```

One action per step. Scroll is an absolute vertical CSS-pixel offset. Steps run on both widths unless scoped by `view`. `expect` requires a visible element. `minY` requires a reached offset. Each `required` substring must occur in a successful request path including query on both sides at both widths. `motion: true` requires at least 0.05% changed pixels over approximately 450 ms on both initial views. Inspect the scene manually to rule out movement elsewhere. `timeoutMs` and `settleMs` default to 30000 and 1200.

## Interpret evidence

| Evidence | Decision |
| --- | --- |
| Source still loading, missing a requested section or missing a public runtime file | Check source warnings, visible anchors and skipped types. Capture again with a justified readiness condition or interaction. |
| Source healthy, local failure | Inspect the first failed request or exception. Compare full URL, query, MIME type, initialization order and loaded font faces. Repair the local candidate and run `--verify DIR`. |
| Both scenes move yet frames differ | Compare stable regions separately. Inspect consecutive `evidence/*-0-next.png` frames. Keep the review status for independently timed animations. |
| Protected endpoint or access check | Stop that part. Identify the dependency and state the limitation. |

`VERIFY.json` contains all issues, frame pairs, runtime counts, exceptions and console warnings. `ASSETS.json` stores the exact plan, captured response mapping, failures and skips. `evidence/source.json` and original PNGs are the frozen baseline. Never edit them to resolve local failures. Pixelmatch uses sensitivity 0.1 and flags a changed fraction above 2%. A pass cannot establish untested interactions, scene fidelity, backend equivalence or whole-site coverage.

## Network limits

For a dynamic gallery that activates different clips each time, `"declaredMedia": true` opts into additional public media requests during capture. Use it only when these clips are in scope. The runner considers up to 64 literal, unsigned HTTPS MP4 or WebM URLs in embedded JSON. A numeric playback fragment such as `#t=1.5` stays on the player and is omitted from the file request. The runner requires at least two captured videos with the same origin and filename in distinct paths. It never guesses a URL, follows a link or enumerates a directory. The same capture budget applies. Inspect `extraClips` in `ASSETS.json`. An extra file does not prove playback. This option has no effect during offline verification.

Only public GETs are in scope. Automatic discovery allows same-origin requests and observed static asset requests over standard HTTPS, including fonts, images, media, scripts, stylesheets and recognized asset file extensions. An accepted origin is recorded for local rewriting. In the preview, a script with an `integrity` hash keeps its original bytes. A stylesheet is rewritten so its fonts and images load locally, and its tag is served without the hash. The captured files are not changed. Each new cross-origin request is checked independently. To limit capture to the page origin use `"origins": []`. An explicit array adds only the verified public origins you name and turns off automatic external discovery. It never grants permission to access private services.

During a fresh capture, local 404s can trigger one extra pass for up to 24 previously unseen same-origin image, model and font paths. This defaults on for automatic discovery. For an explicit journey, opt in with `"recoverMedia":true` only when those public files are in scope. Use `false` to disable it. It excludes query strings, API paths, redirects and previously attempted paths. Inspect `recovered` in the manifest. After adding media the runner saves `evidence/first-local.json` and repeats both local journeys. Edits and offline verification never request the missing media from the original server.

The recorder accepts HTTP 200 and saves the first body per URL, up to 1,500 unique files or 128 MiB. It blocks additional navigations, recognized sensitive parameters, writes and known trackers. A page redirect needs a verified final public URL. An asset redirect is followed for up to five hops, and each hop must pass the same checks as a direct request before it is contacted. The body is stored under the requested URL. Headers, cookies, viewport-specific bodies, adaptive media, WebSockets, service workers, domain-bound players and private sessions may prevent faithful replay. The baseline uses these same capture constraints. Report exclusions even on a visual match.
