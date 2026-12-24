# Two ways to start a working prototype

[Watch the 30-second film](https://skynotsilent.github.io/true-web-clone/#film) · [中文演示](https://skynotsilent.github.io/true-web-clone/?lang=zh#film) · [Install the skill](../../README.md#try-it-in-codex)

The coding agent interprets a prompt. True Web Clone supplies a capture, edit and verification workflow. The browser examples on the project page run locally in your tab. Pasting an address there prepares text to copy into your coding agent.

## Start with a URL

**First message**

```text
$true-web-clone https://skynotsilent.github.io/true-web-clone/demo/
Clone this page locally. Keep an original. Offline, open and close Tracklist on desktop and touch. Show the record moving both ways.
```

**Follow-up in the same chat**

```text
Make a separate Day Break release by Sora Lane with a red sleeve on yellow and an Explore tracks button, keeping the sliding record. Test both actions again and save edits.json.
```

Try it with the [live record shop](https://skynotsilent.github.io/true-web-clone/play/#vinyl). Open the list, switch between Original and Edited, then close it. Download the edits for another variation. To reproduce the actual capture, run [the self-contained Sideform example](../field-notes/).

| Film time | What to watch | What to check yourself |
| --- | --- | --- |
| 0–5.6s | URL and live site | Open Tracklist. Watch the vinyl slide out. |
| 5.6–11.25s | Files and offline comparison | The local server should work when outside requests are blocked. Close the list. |
| 11.25–15s | A second instruction | Keep the original and save [four edit rules](../field-notes/edits.json). |
| 15–22.5s | Edited version | Check the new sleeve, artist and button. Reopen on touch and reverse the action. |
| 22.5–30s | A separate project with no target URL | Change the lighting and rotate an original lamp. |

We captured our public Sideform page in Chrome and built a standalone variant with the same editor available in the ZIP. The [movement checks](../field-notes/journey.json) require horizontal travel in opposite directions. The original and variant passed on desktop and at 1× and 2× simulated mobile density. The command-line example uses a local source and the default densities.

## Start from a brief

```text
$true-web-clone I have no target URL. Look on Awwwards for interaction ideas and build an original ORBIT lamp showroom. Let me rotate the lamp, switch between day and night, and see the light move across the room. Make it usable on my phone and test the return path.
```

[Try ORBIT](https://skynotsilent.github.io/true-web-clone/orbit/) · [中文展厅](https://skynotsilent.github.io/true-web-clone/orbit/?lang=zh) · [Source](../../docs/orbit/) · [Guide for coding agents](../../skills/true-web-clone/references/from-brief.md)

The reference search started at [Awwwards Sites of the Day](https://www.awwwards.com/websites/sites_of_the_day/). We used the text and static previews in [Resn's VanMoof case study on Awwwards](https://assets.awwwards.com/awards/gallery/2020/10/resn-vanmoof.pdf), particularly pages 8, 9 and 11. The useful idea was a large product view with separate controls. We did not visit the original 3D experience or import its assets.

An agent built the first ORBIT prototype with SVG. The published version adds an original rotating WebGL model, lighting that follows the shade, a CSS fallback, keyboard controls and a touch layout. Change the copy in [index.html](../../docs/orbit/index.html), the room controls in [script.js](../../docs/orbit/script.js) or the shape and materials in [lamp.js](../../docs/orbit/lamp.js).

### Replay the finished showroom

With Chrome installed and the skill dependencies ready, run these commands from a checkout. Use new output folders for each run.

```sh
SKILL=skills/true-web-clone/scripts
node "$SKILL/clone.mjs" docs/orbit/journey.json --out outputs/orbit-original
node "$SKILL/edit.mjs" outputs/orbit-original docs/orbit/edits.json --out outputs/orbit-variant
node outputs/orbit-variant/serve.mjs
```

The [plan](../../docs/orbit/journey.json) switches to night, turns the lamp on, rotates it using mouse or touch, resets the angle, switches off and returns to day. Both the initial English build and a separate [edit](../../docs/orbit/edits.json) passed those checks on desktop and simulated touch. The edit changes the headline to “Light in motion.” and the reset label to “Recenter”. It leaves the source files intact.

In a separate run against the published showroom, the first replay returned REVIEW. One desktop sample took 600 ms during a 520 ms lighting transition. The next sample began 602 ms after the preceding one. We kept that report and reran the same local copy against the frozen reference with other rendering jobs stopped. The recheck and edit both passed. The [timing guide](../../skills/true-web-clone/references/runner.md#check-a-missed-transition) explains how to examine an uncertain result.

## An Awwwards example

[Copy the two prompts](https://skynotsilent.github.io/true-web-clone/#award) · [复制中文原文](https://skynotsilent.github.io/true-web-clone/?lang=zh#award)

[Anime.js](https://animejs.com/) by Julian Garnier was [Site of the Day on May 6, 2025](https://www.awwwards.com/sites/anime-js). We used the homepage as a separate local case. The requested action was to click **Learn more**, watch an engine separate into its parts, then return to the top.

The follow-up turned the hero into a fictional Shanghai Motion Festival. We changed the title, intro, action label and the next section's heading and explanation. The new “看工作坊” button had to take visitors to “拆解动画引擎” and keep the animation.

| Result | What it means |
| --- | --- |
| Original capture · REVIEW | 71 files saved. The initial motion was weaker on desktop. A mobile frame after returning differed by 2.60% of pixels, including the phase of continuously moving artwork. |
| Edited copy · PASS | The new wording, heading color and recorded actions passed on both layouts. We reproduced the variant with a clean install of the ZIP. The original warnings remain. |
| Additional browser check | Live site, local copy and variant, each at 1440 × 900 and simulated 390 × 844. We clicked, observed intermediate movement and returned twice per layout using wheel or swipe. All 12 round trips completed. Local replays used no outside resources. |

The first edits did not work. A heading used line breaks at one width and animated wrappers at another. A transparent scroll layer also intercepted pointer input over readable text. The shared editor now recognizes explicitly matched plain breaks, preserves matching accessible names and checks passive captions separately from clickable controls. Generic [regression tests](../../tests/edit.test.mjs) cover these behaviors. The agent also revised sizing, target selectors and when to check them. This run included iteration and has no unaided control. See the [ten paired trials](../motion-trial/) for the separate with-and-without comparison.

The tested route covers a front-end interaction. It says nothing about other routes, the original project files or a registration backend. Third-party recordings, copies and raw logs stay private. No endorsement is implied.

## Film notes

The public film uses our Sideform and ORBIT examples. The prompts are typeset and shortened for the screen. Browser recordings use controlled frame stepping, close-ups, aligned input markers and time cuts. The 60 fps rate describes the export. Inspect the browser reports for timing and missing files. The instrumental soundtrack was generated with Sound. There is no narration.
