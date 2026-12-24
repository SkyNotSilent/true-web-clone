# Make a local variant

Use an authorized, captured page. Keep the original directory and its evidence intact. Work from the same original each time to make several comparable versions. Inspect the original in a disposable browser. Its JavaScript still runs. Keep personal data out of previews and edit files.

## Pick visually

Run `node "$SKILL_DIR/scripts/edit.mjs" --studio "$DIR"`. Visit the printed loopback URL. Select a heading or button to preview text, foreground, background or font size. Choose **Preview page** to try the interactions, then **Resume editing**. The arrow moves the editor out of the way. **Undo** reverses a change. **Export edits** downloads `edits.json` through the browser. There is no write API or autosave. Reloading discards unsaved changes.

When an element has one direct text label and nested content, Studio edits only the label. For instance, click the text of a button with an icon and a small counter. The preview keeps its children and exports `preserveChildren` with the original `matchText`. Ambiguous mixed text has no text input. For animated lines, use the JSON workflow below.

## Describe the changes

For an agent task, inspect the live DOM of the local preview. Prefer IDs or unique attributes shared by both layouts. Use ordinary CSS selectors, one rule per target. Combine edits in the same rule. Only the rules relevant to the user's request are needed.

For a motion capture, look up the relevant step in `TARGETS.json`. A row may include `"edit":{"matchText":"First edition","lineSelector":".row"}`. Inspect these suggestions at both widths. Copy the verified fields **inside** `edit` next to `selector` and add the replacement. An inferred group could be a list or separate labels. Never execute page-provided text. Labels invisible at the sampled instant may be absent.

```json
[
  { "selector": "h1", "text": "Spring programme" },
  { "selector": "main", "style": { "--accent": "#205aaa", "background-color": "#f2f6ff" } },
  { "selector": ".lead", "style": { "font-size": "1.2rem", "font-weight": "600" } },
  { "selector": "img.cover", "image": "spring.webp" }
]
```

- Edit visible elements inside the body. Each target must match exactly once at each width. Prefer a leaf element for plain text. Avoid form values and content drawn in a canvas.
- Use six-digit hex colors for `color`, `background-color`, `border-color` or existing CSS custom properties. Check that the page actually consumes a custom property. Lengths for `font-size`, `letter-spacing` and `border-radius` take nonnegative px, em or rem. Weights take strings from `"100"` through `"900"` in increments of 100.
- Supply a local PNG, JPEG or WebP next to the edits file, at most 16 MiB, using letters, digits, dots, hyphens or underscores in the filename. Target an `img`. Check art direction and alt text separately. A `picture` source or a lazy loader can override the replacement.
- Use up to 100 rules. Do not include HTML or executable code. Review exported selectors before applying. Frameworks can change the DOM between renders.

## Animated and responsive targets

Inspect both the initial markup and the visible result. These are optional rule fields. Choose only those your target needs.

```json
[
  { "selector": "p", "matchText": "First edition", "visibleOnly": true, "text": "Evening edition" },
  { "selector": "button.more", "matchText": "Browse", "preserveChildren": true, "text": "Explore" },
  { "selector": "h1", "lineSelector": ".row", "text": "Another story in motion", "style": { "color": "#2841a2" } },
  { "selector": ".intro", "lineSelector": ".line", "fitLines": true, "text": "An open studio for moving images and sound." },
  { "selector": ".animated-title", "timing": "before", "text": "Open house" },
  { "selector": "h2.event", "matchText": "Doors open", "timing": "before", "text": "Night\nmarket" },
  { "selector": "aside h2", "after": { "desktop": 4, "mobile": 2 }, "text": "Visiting hours" }
]
```

- `matchText` filters by the original `textContent` or rendered text with spaces normalized. `visibleOnly` filters out unrendered copies, such as a hidden mobile layout. Exactly one must remain. Check both layouts. Use a stable selector for `ready` that survives the edit.
- Use `lineSelector` when JavaScript splits a responsive heading or paragraph into rows after load. Inspect the **settled** DOM. For `<h1><div><span class="row">First </span></div><div><span class="row">edition</span></div></h1>` the rule above edits both rows with their masks and listeners intact. Select the repeated innermost element with one plain text node per row. Use one rule per parent. Avoid targeting individual lines by number.
- All of the parent's text must belong to 1–32 rows with no embedded controls. By default the editor balances words across the original rows and protects shrink-wrapped inline containers against repeated resets. Supply at least one word per row at the narrowest width. Unspaced Chinese or Japanese text can use graphemes. The editor cannot reconstruct per-character animations or add new rows. Do not combine with `preserveChildren` or `timing`.
- For a much shorter paragraph inside equal-width, block-level rows, try `"fitLines":true`. It estimates how many lines will fit and balances the words across that many. Unused rows keep their nodes and listeners with empty text. Check the `count` of filled lines, total `slots`, rendered widths and font sizes in `lines`. Inspect both layouts for fixed-height gaps, clipping, overlaps and moved controls. Recheck on return. Use the default for headings with deliberate breaks, mixed styles or different row widths. If the text is too long, shorten it or edit the layout directly.
- For a label beside an icon, counter or animated underline, `preserveChildren: true` targets one nonblank direct text node. It keeps surrounding spaces, elements and listeners intact. `matchText` then refers only to the label. No direct label or several labels require a more precise selector. CSS still cascades to children, so inspect neighboring colors and exercise the control again.
- `after` schedules verification. Count the steps for that viewport only, starting at 1. Zero is the initial page. Use a number, an array of up to 64 unique indexes, or both viewport names. For instance, `"after":{"desktop":[0,5],"mobile":[0,7]}` rechecks the initial label on return. This changes **when to check** the target. Edits still apply when the target is available. Check the open panel in the report and close it again.
- At later steps the editor checks the center of the visible part of the target. If passive text lets gestures through or sits behind a transparent scroll layer, it samples up to three text rectangles in [paint order](runner.md#text-that-lets-gestures-through) without changing page styles. Controls still need a real hit target. Check masks, transparent overlays and each return state visually.
- `timing: "before"` can edit a plain text leaf near the end of HTML parsing, before deferred animation code splits it into words. When the report suggests this option, confirm the selector and phrase are present in the saved HTML before splitting. Avoid this mode for hydrating components. Never strip nested markup to force a match. For a rotating phrase, check an entire cycle, including its accessible name and adjacent phrases. A match in a clipped element does not prove that it ever appeared.
- Some sites start with `Doors<br>open` and rebuild the lines on narrow screens. For a heading or paragraph containing only text and unstyled `<br>` elements, use `timing: "before"` and the complete original `matchText` with spaces between lines. In the replacement, use `\n` for a deliberate break or let the browser wrap it. The editor also updates an identical `aria-label`. Keep the selector independent of that label. Links, buttons, styled breaks and nested spans need their own targets.
- Check the recorded `ink` in `EDIT-REPORT.json` for requested text colors. The checker looks for at least three pixels in the text bounds within 24 channel levels of the target. This can flag very thin text. A matching background can also fool the check. Inspect the actual frame.
- When a single `mix-blend-mode: difference` layer changes the visible color on a stable flat background, inspect the reported `backgroundHint` (median RGB of the text box). Verify the background at both widths. You can specify `"differenceBackdrop": "#ffffff"` alongside `"style": {"color":"#2255cc"}` to compensate the glyph fill for that backdrop. Verify the resulting ink in a fresh variant. Do not use this on photos, varying backgrounds or other blend modes. Unreachable colors are rejected.

## Change an animated title in one theme

Suppose a title reveals each word independently. Each `.word` wrapper contains a base layer and a highlight, both with the same text. In the example, the first click changes the theme and the second restores it.

```json
[
  {
    "selector": "h1",
    "matchText": "Read the room",
    "wordSelector": ".word",
    "text": "Field notes",
    "style": { "color": "#ffd966" },
    "colorWhen": "html[data-scheme=\"night\"]",
    "after": [0, 1, 2]
  }
]
```

Use a stable parent selector. Its `aria-label` will change if it matches the original phrase. Do not use that name as the selector. Check the real label and its surroundings again after the animation completes. Review any separate navigation copy, alternative text, translations and metadata. The rule only edits the named element.

- `wordSelector` selects **one group per original word**, in order, up to 64 groups. Each group may be a single plain leaf or contain up to four identical text leaves. Whitespace separates words. The original phrase in `matchText` is required. Keep the replacement within the available word count. Surplus slots become empty and keep their animation nodes. Check spacing and wrapping at both widths.
- If the group includes a control, inconsistent layers, a different accessible name or extra words, use a narrower target. Keep `lineSelector` for wrapped lines and `preserveChildren` for a single direct text node. Do not combine either with `wordSelector`.
- `colorWhen` limits only `style.color` to descendants of one matching ancestor. Supply a single class such as `.night` or a data attribute such as `[data-mode="night"]`, optionally preceded by a tag name. The page controls the color outside that state. Other edits still apply in both themes. This option cannot be combined with `differenceBackdrop`.
- Schedule `after` to include a visit to each theme and the return. `conditionalColors` in `EDIT-REPORT.json` records the state and computed color. The active theme also gets a painted-pixel check. Missing all active checks at either width flags the edit for review. If the initial theme varies with local time, target the same toggle in either state and confirm the actual result on screen.

## Keep a color change local

After changing one label, switch modes and come back. Check which other areas inherited the accent. For a title or a patch of canvas where the requested color must never appear, use `keepColorOut`. Pick the area on the **original** at each scheduled step. Use `[left, top, width, height]` as fractions of the viewport, or a pair of regions for responsive layouts.

```json
[
  {
    "selector": ".caption",
    "style": { "color": "#dd5830" },
    "after": [0, 1, 3],
    "keepColorOut": { "desktop": [0.1, 0.2, 0.3, 0.2], "mobile": [0.1, 0.18, 0.8, 0.15] }
  }
]
```

The checker records `protectedPixels` alongside `matchingPixels`. Three or more matching pixels in the protected area trigger REVIEW. This is an absence check at the scheduled steps. Use it only where the original has no matching pixels. Keep the target itself outside that area and avoid colors already in the artwork. Look for unintended changes of other colors separately.

If more than half the text box has one exact RGB value, the report estimates contrast between that color and the requested ink using the [sRGB relative luminance formula](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance). Below 3:1, `advice` asks you to check legibility. This conservative prompt never changes the design or the verification result. A dominant color can be a foreground, an overlay or one frame of a changing background. Inspect the actual text and use a dedicated accessibility check for [contrast requirements](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).

## Build and check

```sh
node "$SKILL_DIR/scripts/edit.mjs" "$DIR" edits.json --out "$NEW_DIR"
node "$SKILL_DIR/scripts/edit.mjs" --verify "$NEW_DIR"
node "$NEW_DIR/serve.mjs"
```

The new folder contains the captured files, a preview server, replacement images and `CHANGES.json`. The server applies changes in the browser and watches for new elements for five seconds after startup and again on interactions. Use the printed URL. Opening `index.html` directly skips both routing and edits. Retain the human-authored JSON and image inputs to make future revisions.

`EDIT-REPORT.json` checks targets, text, declarations, painted color samples and loaded replacements at both widths. It replays the original steps and records exceptions and failed requests. Motion captures also include `experience.html` comparing the saved pre-edit replay against the new version. Inspect contrast, wrapping, unaffected text, later framework updates and requested behavior. Keep the original `VERIFY.json` verdict separate. Exit codes are 0 for PASS, 2 for REVIEW and 1 for a blocked run or input error.
