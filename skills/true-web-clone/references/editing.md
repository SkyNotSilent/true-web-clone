# Make a local variant

Use an authorized, captured page. Keep the original directory and its evidence intact. Work from the same original each time to make several comparable versions. Inspect the original in a disposable browser. Its JavaScript still runs. Keep personal data out of previews and edit files.

## Pick visually

Run `node "$SKILL_DIR/scripts/edit.mjs" --studio "$DIR"`. Visit the printed loopback URL. Select a heading or button to preview text, foreground, background or font size. Select **Pick an element** again to switch into preview mode and try the page. The arrow moves the editor out of the way. **Undo** reverses a change. **Export edits** downloads `edits.json` through the browser. There is no write API or autosave. Reloading discards unsaved changes.

## Describe the changes

For an agent task, inspect the live DOM of the local preview. Prefer IDs or unique attributes shared by both layouts. Use ordinary CSS selectors, one rule per target. Combine edits in the same rule. Only the rules relevant to the user's request are needed.

```json
[
  { "selector": "h1", "text": "Spring programme" },
  { "selector": "main", "style": { "--accent": "#205aaa", "background-color": "#f2f6ff" } },
  { "selector": ".lead", "style": { "font-size": "1.2rem", "font-weight": "600" } },
  { "selector": "img.cover", "image": "spring.webp" }
]
```

- Edit visible elements inside the body. Each target must match exactly once at each width. Use a leaf element for plain text. Avoid icons, nested markup, form controls and content drawn in a canvas.
- Use six-digit hex colors for `color`, `background-color`, `border-color` or existing CSS custom properties. Check that the page actually consumes a custom property. Lengths for `font-size`, `letter-spacing` and `border-radius` take nonnegative px, em or rem. Weights take strings from `"100"` through `"900"` in increments of 100.
- Supply a local PNG, JPEG or WebP next to the edits file, at most 16 MiB, using letters, digits, dots, hyphens or underscores in the filename. Target an `img`. Check art direction and alt text separately. A `picture` source or a lazy loader can override the replacement.
- Use up to 100 rules. Do not include HTML or executable code. Review exported selectors before applying. Frameworks can change the DOM between renders.

## Build and check

```sh
node "$SKILL_DIR/scripts/edit.mjs" "$DIR" edits.json --out "$NEW_DIR"
node "$SKILL_DIR/scripts/edit.mjs" --verify "$NEW_DIR"
node "$NEW_DIR/serve.mjs"
```

The new folder contains the captured files, a preview server, replacement images and `CHANGES.json`. The server applies changes in the browser at page load and to newly mounted elements for four seconds. Use the printed URL. Opening `index.html` directly skips both routing and edits. Retain the human-authored JSON and image inputs to make future revisions.

`EDIT-REPORT.json` checks the initial targets, text, inline declarations and loaded replacements at both widths, then replays the original steps. It records exceptions and failed requests. Read the local evidence after each interaction. Check visual contrast, text wrapping, effective styles, later framework updates and any requested behavior independently. Intentional design changes make a pixel match against the original inappropriate. Report unresolved differences separately from the original `VERIFY.json`. Exit codes are 0 for PASS, 2 for REVIEW and 1 for a blocked run or input error.
