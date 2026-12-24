# Does the clone still work after a redesign?

[中文报告](README.zh-CN.md) · [Interactive results](https://skynotsilent.github.io/true-web-clone/trials.html) · [Method and build IDs](method.md) · [Browser runs](sessions.csv) · [Action data](observations.csv)

Close a video panel, wait two seconds and try the page again. On one redesign, the homepage reappeared briefly and then failed. An immediate screenshot would have missed it.

We tested ten public homepages selected from Awwwards Site of the Day. Each fresh GPT‑5.6 sol agent delivered a local copy and a redesign under the same brief as its counterpart. We used Chrome on the reference and on each delivery with outside requests blocked for the copies. We exercised a mouse at 1440 × 900 and emulated touch at 390 × 844.

Across 14 pairs and three assisted retests, we checked 62 page deliveries. We asked five questions on each route. Could we get past the entrance? Did the intended input reach its target? Did the right content move in the right direction? Could we return and use the page again? Did those answers and the requested changes hold after editing?

**What proved useful?** Localized edits, a reusable way to replay the same gestures, and evidence about the frames between two screenshots. We also found working unaided copies and failures in the skill. We changed the skill as we learned, so the result of one pair belongs to that task and build.

## Three ways a page can look right and still fail

### 1. A panel closes, then the app crashes

[Baseline Studio](https://www.awwwards.com/sites/baseline-studio) · [Scrub the video clocks](https://skynotsilent.github.io/true-web-clone/trials.html#title)

[![Follow-up redesign. The reference and assisted homepage keep playing. An error interrupts the unaided copy 733 ms after Close.](../../docs/media/panel-check.png)](https://skynotsilent.github.io/true-web-clone/trials.html#title)

| Desktop redesign | Panel clips advancing at the end of Open | Homepage players advancing at the end of Close |
| --- | ---: | ---: |
| Live reference | 3 | 1 |
| First pair, without skill | 3 | 1 |
| First pair, older skill | 0 | 0 |
| More specific pair, without skill | 3 | 0 |
| More specific pair, updated skill | 3 | 1 |

Both agents in the second pair were explicitly asked to check all three clips. On the unaided delivery, the first error screen we sampled came **733 ms** after Close on the redesign and **1,089 ms** on the unedited copy. The assisted redesign kept the player running and painted the requested blue. The unaided text looked gold because of a blend effect. The first pair went the other way on playback. In between, a single assisted retest restored the main video and color but still missed the panel media.

### 2. The grid moves, but the art is gone

[Griflan Labs](https://www.awwwards.com/sites/griflan-labs) · WebGPU gallery

| Desktop drag on the redesign | Peak change in the sampled area | Advancing video sources seen by the drawing probe |
| --- | ---: | ---: |
| Live reference | 50.37% | 14 |
| First pair, without skill | 48.99% | 13 |
| First pair, older skill | 5.96% | 0 |
| More specific pair, without skill | 0.04% | 0 |
| More specific pair, updated skill | 49.88% | 11 |

In the first pair, even the empty grid responded to dragging. In the second pair, the unaided page used a flat layout with repeated clips. Its artwork vanished after a wheel input. The assisted gallery kept its curvature and the 40 px About heading after the rename. It still had three HTTP errors on desktop and one on touch.

The gallery can choose different clips each time. Video sources are counted over an action. A normal HTML player can work without appearing in a GPU drawing probe. Look at the artwork, direction of travel and restored scene as well.

### 3. One sentence changes the whole color scheme

[booleanSequence](https://www.awwwards.com/sites/booleansequence) · [Compare the paused tap](https://skynotsilent.github.io/true-web-clone/trials.html#pulse)

We let the background settle after Pause, waited two seconds, clicked the canvas while still paused, waited again, then pressed Play. On desktop the reference and both redesigns showed **0% → 27.64% → 0%** peak change in the same region over the first three observations. All three moved again after Play. The pause separated the wave from automatic motion.

Both agents delivered the new sentence and category. Switching symbol sets exposed a different problem. The unaided edit recolored the blue and white theme and lost the sentence color in the other two modes. We counted 75,893 yellow pixels in a desktop rectangle away from the sentence and 31,026 in its touch counterpart. The assisted version had zero in both and kept the sentence yellow across modes. The requested yellow still looked faint on white.

## Other journeys

| Award entry | What worked | What failed or needed a second look |
| --- | --- | --- |
| [Loopsii](https://www.awwwards.com/sites/loopsii) | Both rotated the heading and could reach Features and Pricing. | The unaided paragraph edit also painted the adjacent headline blue. There were 7,756 matching pixels on desktop and 2,501 on touch, versus zero in the assisted edit. The first assisted capture missed scripts. |
| [Watson](https://www.awwwards.com/sites/watson) | A swipe from the clear margin restored the scene across both versions in each arm. Document scroll stayed at zero. | Center gestures varied on the live page too. The assisted agent patched the editor to preserve the animated underline. The unaided edit left the comma a different color. |
| [Monet 100](https://www.awwwards.com/sites/monet-100) | Both entered muted, navigated the prologue and reached the main gallery. | In an extra Water Lilies visit both missed 24 artwork images. The unaided build also missed three textures. The assisted one missed four videos. We did not test the soundtrack. |
| [The Content Architecture](https://www.awwwards.com/sites/the-content-architecture) | In the third pair the assisted edit kept the vortex on touch, the next chapter and three text changes. | Its short lead occupied six lines. The unaided edit retained the old label alongside the new one and lost the vortex on touch. The first assisted agent patched its tool. In the second pair the assisted edit failed to replace the copy. |
| [Fine Acts](https://www.awwwards.com/sites/fine-acts) | Both arms reached Work, spun both wheels twice, returned and updated the Work subtitle. | Only the unaided edit changed the rotating phrase. It also logged two JavaScript exceptions. The assisted delivery had missing images and an unfinished touch verification report. We exercised the delivered files independently. |

## When both versions work

[Yogi Suria – One Thread](https://www.awwwards.com/sites/yogi-suria-one-thread) was the ninth new site. We entered muted, moved the pointer on desktop, advanced twice, reversed, jumped to Chapter 4, went back to Chapter 2 and returned to the start. We saw the red trail, the work display and the green landscape in the expected order. The camera timing varied.

The live page and all four local pages landed at the same scroll positions. On desktop the last three were 8,647 → 2,977 → 0 CSS pixels. On touch they were 8,109 → 2,792 → 0. Both redesigns changed the entrance hint and kept the new gold title after returning. Our independent runs had no script exceptions, HTTP errors or blocked requests. The unaided agent had timed out waiting for a chapter in its own software-rendered check. We tested the submitted files in the same Chrome environment as the reference. This route gave us no evidence of a visual advantage.

The handoffs differed. The unaided copy has three editable values in a small JavaScript file. Its JSON documents the values. The assisted agent supplied JSON that the same editor used on the other sites can apply directly. Its capture still flagged the heading because the overlay lets input reach the canvas. We kept this warning in the trial record.

### Finding the way back from the clock

On [Quynh Folio](https://www.awwwards.com/sites/quynh-folio), we hovered, switched themes and moved between a portrait and a ring with the wheel or a swipe. The mobile clock opens in a separate view. The assisted agent reported getting stuck. We tapped the **CLOCK** text at bottom left and selected **Work**. The reference, both clones and both redesigns returned to the portrait.

Both redesigns kept the mint title in dark mode, the original pale title color in light mode and the new clock caption. The cookie prompt on the live page was missing in both copies. Both agents edited bundled JavaScript by hand. Neither JSON file could go directly into the shared editor. This test covered the first two works. Later projects and sound remain unverified.

## What changed in the tool

These checks were made **after** seeing the failures. They are engineering retests, separate from the agent comparisons.

- **A recording can miss a delayed failure.** We replayed the same two follow-up desktop redesigns on Baseline Studio three more times in Chrome with the original sequence and normal browser timing. The first sampled error frames on the unaided side were at +902, +900 and +825 ms after Close. The assisted homepage video still advanced at the end of all three runs. Two earlier takes of the unaided redesign with stepped animation clocks showed the homepage instead. The inputs and timing of those takes differed. We use the normal-speed runs to judge behavior and keep the original trial intact.
- **Screen width alone missed broken pictures.** On a saved Quynh Folio redesign at 390 CSS pixels the portrait appeared at 1× and went black at 2×. A new [multi-density capture](../../skills/true-web-clone/references/runner.md#check-responsive-images-on-a-phone) included the 640, 960 and 1280 pixel portrait files. Fresh offline Chrome sessions at 1×, 1.75×, 2× and 3× loaded the opening view without an HTTP error. The full journey remains in `REVIEW` for motion, theme and media checks. This visual test excluded audio.
- **Movement and return.** The [runner](../../skills/true-web-clone/references/runner.md) can sample an entrance, verify signed movement, check a press-only indicator, compare a still interval and inspect video playback at the end of a step. A bounded sequence of real swipes can reach a deep return control.
- **Media loaded on demand.** On a new capture of the gallery, an explicit option included 39 more clips from a family already used by the page. A repeat through the revised copy recorded 13 advancing video textures on drag and four on swipe. We also included the Water Lilies path during capture. Both revised routes had zero HTTP errors in the independent check. Media cancellations and timing differences still required review.
- **Editing without breaking motion.** [Edit rules](../../skills/true-web-clone/references/editing.md) can target a direct label, edit rows inside their animation masks and check them again on return. The short lead fit in two lines at both widths in a separate retest. Editing a phrase before word splitting fixed the Fine Acts replacement. The earlier missing requests were not all resolved.
- **A third design from data.** On the paused-canvas example, the checker flagged an estimated contrast of 1.37:1 on white. We changed the wording and added a dark background to the sentence in a new JSON file. The estimate rose to 12.86:1 and no yellow appeared in the protected area. One transient timing warning remained. The numbers describe the sampled flat colors only.

### A second brief on the same capture

We changed the title again on the assisted One Thread delivery. The new JSON produced “Follow the signal.” in mint. The title returned after the same two chapter jumps. A separate capture with a longer wait confirmed that a fading paragraph had briefly covered it. The editor now checks non-interactive text using paint order. We kept the original timing warnings.

For Quynh Folio we used [two word-level rules](../../skills/true-web-clone/references/editing.md#change-an-animated-title-in-one-theme) to make “After Hours” gold in the dark theme and change the clock label to “Studio Hours”. The editor preserved both layers of each animated clock word. We left the captured JavaScript intact. The new text is local to the selected elements. A separate project link still has the old name.

The site defaults to light mode after 6 a.m. local time. The original action plan assumed dark mode, checked the title before the entrance had finished and overshot the second project with a long swipe. In a separate browser run on the third version we selected dark first, used the same short swipe as the live reference and returned through Work. We also made a fresh capture with a 9.2-second entrance and a toggle that works in either theme. The color checks recorded 285 matching pixels on desktop after reversing and 163 on touch after returning via the menu. The edited run still reported one cancelled soundtrack request per viewport.

A clipped full-screen menu on Fine Acts had caused a false negative on a visible word. Accounting for the inset clip recovered the word in the mobile cycle. Some return samples still missed the phrase. The page remains under review.

## Check it yourself

From the repository root, Python 3 reads the CSVs and validates that every version followed the same step list at each width.

```sh
python3 examples/motion-trial/compare.py
python3 examples/motion-trial/compare.py baseline close --delivery original
python3 examples/motion-trial/compare.py griflan drag
python3 examples/motion-trial/compare.py boolean-sequence pulse --viewport mobile
python3 examples/motion-trial/compare.py one-thread home --delivery both
python3 examples/motion-trial/compare.py quynh-folio return --viewport mobile --delivery both
```

Third-party copies, media, recordings and raw logs remain private. To try the full workflow, [edit our record shop](https://skynotsilent.github.io/true-web-clone/demo/?studio=1), export the changes and [replay them on a fresh local copy](../field-notes/). An observed journey says nothing about untested routes, backend services or the original authoring files.
