# From a brief to an original site

Use this when the user wants a new website, describes a product without a target URL or gives a link as a visual reference. An explicit request to reproduce a particular page follows the capture route in [SKILL.md](../SKILL.md).

## Find references with a purpose

1. Write down the audience, the one action they should take and the part they should be able to change later. Use the user's project, stack and assets when provided. Make reasonable design choices for missing details.
2. When the user asks for inspiration, search [Awwwards winners](https://www.awwwards.com/websites/sites_of_the_day/) for related page types, interactions or compositions. Open the award entries and follow their project links where available. Choose one or two useful examples. Record each title, award URL, credit and the specific behavior you actually saw. Label anything seen only in an award preview. If access fails, report the gap and continue from the brief.
3. For a template request, also check the linked template source and its reuse terms. Respect required attribution. An award alone does not establish permission to use code, fonts, logos, images or footage. Use original material or documented, permitted assets. If the user requests a specific template and its files are missing, identify what is needed.

## Build the page

Turn each reference into one design decision. For example, a control that changes the image and its caption together can become a product selector with a different composition, motion and visual identity. Keep a short record of what you borrowed as an idea and what you designed yourself.

Implement a working page with the coding tools available in the project. Keep primary content, colors and media easy to replace. Support real pointer, touch and keyboard input. Preserve legibility and provide a reduced-motion state. Make the initial visit and return path work. Do not use remote embeds or screenshots as the implementation.

## Prove it can change

Serve the new page on a loopback address. Keep the editable source. Follow [the runner guide](runner.md) using this new page as the reference for a local capture. Write an explicit plan for a meaningful transition and its reversal. Use a fresh output directory.

```sh
node "$SKILL_DIR/scripts/clone.mjs" plan.json --out original
node "$SKILL_DIR/scripts/edit.mjs" original edits.json --out variant
```

Test a change the user requested. With no change requested, use a separate small trial variant to check editability and leave the delivered source intact. Replay both versions in a fresh browser with external requests blocked on desktop and simulated touch. Compare the visible state before input, during motion, after settling and after returning. Inspect the changed element and a neighbor that must stay intact. Describe any gaps.

Deliver the source and launch command, reference links, working previews, edit instructions and the verified actions. Keep the distinction clear between the coding agent's new implementation, the local capture of that implementation and the earlier references.
