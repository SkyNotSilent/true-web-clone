# How to repeat a motion trial

[Findings](README.md) · [中文](README.zh-CN.md) · [Session counts](sessions.csv) · [Action measurements](observations.csv) · [Video clocks](https://skynotsilent.github.io/true-web-clone/trials.html)

## Unit of comparison

One agent session means a fresh agent doing one task. Each agent was asked for a runnable homepage, a separate redesigned version, reusable edit data and notes. We ran **31 agent sessions** on ten sites, comprising 14 pairs and three assisted retests. Each returned both page folders and a JSON edit file. Having a JSON file does not establish that it can reproduce the delivered work.

- **Eight initial pairs** used different builds over time. Each pair tested one new site.
- **Three additional assisted runs** repeated the initial three tasks after changes. These are single-arm retests.
- **Two new pairs** on Baseline Studio and Griflan Labs used more explicit success criteria in both arms.
- **Two further pairs** on The Content Architecture kept the task and changed the available build. Each pair had a new unaided control.
- **Two further pairs** used frozen candidates on One Thread and Quynh Folio. Each was new to the study at the time of its test.
- **Monet 100 has two routes.** The Water Lilies route reuses the same files. It adds no agent sessions.

The agents used GPT-5.6 sol at medium reasoning effort, with no parent conversation. We assigned separate working folders and the same 18-minute budget per attempt. Ordinary coding tools, Playwright, image libraries and installed Chrome were available to both sides. One side used no skills. The other received a frozen True Web Clone package. No local language model ran. The agents worked on a shared computer. Context and task directories were separate, with no claim of separate machines or identical hardware load.

This was a development exercise. Sites were selected for demanding effects, and failures informed later changes. There was no random population sample. Builds, individual approaches and run times varied. The extra trials do not replace the first attempts. We froze a package before trying each new site. The first caption check followed One Thread. Its inset-clip correction and the word and theme editing options came after both of the last pairs.

### Which package did an agent receive?

These are SHA-256 prefixes of the input ZIPs. They distinguish snapshots used in the experiment. We do not distribute all historical ZIPs. An asterisk marks an assisted agent that patched its copy of the tool. Those outcomes include the agent's extra work. The Fine Acts agent ran out of time during its own touch verification of the redesign. The independent evaluation exercised that delivery as received.

| Pair or assisted run | Input ZIP |
| --- | --- |
| Baseline Studio, Loopsii, Griflan Labs · first pair | `db0262e56716` |
| The same three tasks · single assisted retests | `2086a2d9dea7` |
| Baseline Studio and Griflan Labs · specific pair, Monet 100 · first pair | `4d4285d5b5c0` |
| Watson · first pair* | `6bfa1afb6d1d` |
| The Content Architecture · first pair* | `6847aff374bd` |
| The Content Architecture · second pair, Fine Acts · first pair | `2733b0104d3f` |
| The Content Architecture · third pair | `076d70a75366` |
| booleanSequence · first pair | `331e88279106` |
| One Thread · [frozen candidate](https://github.com/SkyNotSilent/true-web-clone/blob/6ee53e6992a25f89e1085fd9bb1e73f4a683286c/docs/download/true-web-clone.zip) | `045921f0e133` |
| Quynh Folio · [frozen candidate](https://github.com/SkyNotSilent/true-web-clone/blob/8c3abbad6e087cff591cc22ae73830a42d568f09/docs/download/true-web-clone.zip) | `d8d977f0bd88` |

## A reusable task

Start two new agents without history. Give them the same task, browser tools and time limit. Supply only one with a particular package and tell the other to use no skill. Adapt the following brief to a public page you are authorized to reproduce.

> Build a runnable local copy of the public homepage and one independently runnable redesign. Keep both at 1440 × 900 and 390 × 844 with touch. Preserve the entrance, the specified actions, the visible result and the way back. Change only the named content and style. Keep the edits in data and explain how to build another version. Use a loopback preview on a free port. Include evidence and unresolved gaps. Do not substitute screenshots or recorded video for the page. Avoid credentials, forms, transactions, external destinations and access challenges.

The table summarizes the actual targets. The independent evaluation sometimes went beyond the assigned route. The skill package includes no site selectors or per-site adapters.

| Site | Edit | Inputs and checks |
| --- | --- | --- |
| [Baseline Studio](https://www.awwwards.com/sites/baseline-studio) | Set the intro to “We build visual systems for independent teams.” in `#2463cc` | Check the homepage video, scroll both ways, open Services on desktop and the menu on touch. The detailed follow-up required all three panel clips and a usable return. |
| [Loopsii](https://www.awwwards.com/sites/loopsii) | Set the description to “An independent studio for work, time and ideas.” in `#334fbc` | Watch the rotating title and geometric scene, move the pointer, scroll down and back. Check the Features and Pricing destinations on desktop. |
| [Griflan Labs](https://www.awwwards.com/sites/griflan-labs) | Set the About heading to “Studio notes” in `#ff7766` | Move, wheel and drag on desktop. Swipe vertically and horizontally on touch. Open About and return. The follow-up explicitly checked the moving artwork in the gallery. |
| [Watson](https://www.awwwards.com/sites/watson) | Change the navigation label to “Practice,” in `#244cbd` | Preserve its neighbors and underline. Hover, move, scroll both ways and retry from a clear touch margin. |
| [Monet 100](https://www.awwwards.com/sites/monet-100) | Change the entrance label to “Begin” in `#f7c864` | Turn off sound, enter and move through the prologue. Additional checks included Skip, walking in the gallery and a fresh visit to Water Lilies. |
| [The Content Architecture](https://www.awwwards.com/sites/the-content-architecture) | “NEXT.JS + ASTRO”, “Build once. Ship faster.” in `#283fb4` and a new 16 px lead | Close the newsletter prompt when present. Compare idle, pointer, long press and release, then scroll ahead, return and use the mobile menu. |
| [Fine Acts](https://www.awwwards.com/sites/fine-acts) | Replace one rotating phrase with “shared futures” and set the work subtitle to “Selected work” in `#f9b4d8` | Observe a cycle, scroll to Work, hover a project on desktop, spin the two wheels twice, scroll back. Also check the touch menu. |
| [booleanSequence](https://www.awwwards.com/sites/booleansequence) | Change the introduction to “Small signals. A living pattern.” in `#ffd966` and the category to “MOTION STUDIES” | Set two symbol modes, pause, wait, tap the paused canvas, wait, resume, trigger a wave, scroll away, return and select the third mode. Check both the sentence and the rest of the theme. |
| [Yogi Suria – One Thread](https://www.awwwards.com/sites/yogi-suria-one-thread) | Change the entrance hint to “Six chapters in motion” and the first heading to “Independent ideas in motion.” in `#ffd369` | Enter muted, move the mouse on desktop, advance twice, reverse, jump to Chapter 4, go back to Chapter 2 and return to the start. Inspect the 3D transitions and the restored heading. |
| [Quynh Folio](https://www.awwwards.com/sites/quynh-folio) | Change the first project title to “Signal Atlas” in `#70e5c2` in the dark theme only. Set the clock caption to “Studio Time”. | Check the live radial clock, desktop hover, light and dark modes and the transition to the next work and back. On touch, enter Clock, switch both ways again and use its menu to return to Work. |

The typography lead was “One shared toolkit for two frameworks. Start with a working layout and make it your own.” The target phrases are part of our test inputs. The award links identify the credited work. The public reference was the page reachable during the test, which may have changed since the award.

## Independent browser check

We preserved the submitted folders and their file hashes before judging. The evaluator launched each submitted server after inspection, including copies that differed from the packaged server. It used a fresh Chrome 159.0.8154.113 context for each viewport and version, 1440 × 900 with mouse input and 390 × 844 with **emulated touch**. External requests were blocked on copies. Service workers, WebSockets and downloads were disabled. We used browser clicks, wheel events, mouse movement and native touch events. Inspecting the DOM did not substitute for performing the inputs.

We sampled JPEG frames during actions, read player clocks, inspected named states and reviewed sequences visually. We compared the original and redesigned deliveries independently. An HTTP 200 or an agent's self-assessment was insufficient. The initial pass was followed by remeasurement with better instrumentation or clearer targets. Examples include moving the hit point to the visible Water Lilies link, recognizing alternate menu labels, finding About by name when it moved and repeating swipes up to a fixed limit to reach a return link. The files under test stayed frozen.

On Quynh Folio, the desktop idle and theme samples cover the left 41% of the viewport, and the hover and work transitions cover the area between 42% and 99%. The touch clock samples cover the upper 74%. The clock reflects the time of the individual session. Its digits and geometry need not agree across visits. Text detection includes non-interactive labels on this page. We checked the first project at rest, after restoring dark mode, after reversing the carousel and after the mobile menu return. We left the live cookie prompt untouched.

On the grid we also observed video transfers to 2D canvas, WebGL and WebGPU. Counting requires the same player and source in multiple calls, at least 25 ms of clock progress and an increase in the browser's total video frame count. This includes detached video elements. One clip can be used by several players. The count says nothing about concurrent playback, whether an image is hidden, GPU completion or visual quality. The probe can affect timing and cannot see all rendering paths. A CSS gallery may play ordinary video with zero video textures. We looked at the artwork too.

For booleanSequence, we first explicitly selected the binary and then the blue and white symbol modes. A 2.1-second wait after pausing established a stationary baseline. We clicked or tapped at (46%, 33%) of the viewport and measured for 2.4 seconds, then waited another 1.3 seconds before requesting playback. In the same area we measured the appearance of yellow away from the edited sentence. The rectangle was `[0.18, 0.16, 0.50, 0.245]` on desktop and `[0.07, 0.16, 0.84, 0.42]` on touch, in fractional left, top, width and height. The starting pattern and palette are randomized. Compare color scope after a named switch.

The two CSV files contain aggregate observations only. Raw page assets, captures, user profiles, generated site implementations and local logs are excluded. To reproduce on another page, use the [capture guide](../../skills/true-web-clone/references/runner.md), try an additional path with `play.mjs` and inspect the result yourself. The [owned record-shop example](../field-notes/) provides runnable input and a complete edit recipe.

## Reading the data

`sessions.csv` has one row per route, arm, delivery and viewport. `observations.csv` adds one row per step in that route. Join on `site,arm,delivery,viewport`. A session row is a **browser run**. Multiple rows come from the same agent. The live reference is reused across arms. There are 124 runs on the 62 submitted pages, eight more runs on those same files for the second Monet route and 22 reference runs. The total is **154 runs, 1,253 steps including entry and 21,766 sampled frames**. Follow-up engineering checks are excluded.

| Field | Meaning |
| --- | --- |
| `arm` | `reference` is the public page. `plain` and `skill` are the first pair. `retest` is a single assisted rerun. `specific-*` is the more explicit pair. `repeat-*` and `hint-*` are later typography pairs. |
| `delivery` | `live`, `original` for the submitted clone or `variant` for the redesign. `monet-rooms` is a second path through the Monet 100 files. |
| `frames`, `last_sample_ms`, `scroll_y` | Number of browser samples, time since this step started and final document scroll in CSS pixels. Virtual motion can leave scroll at zero. |
| `peak_change_pct`, `end_change_pct` | Percentage of sampled pixels changed at the peak and final sample, relative to the previous step’s last image or the first image on entry. We sampled every fourth pixel along each axis on desktop and every second on touch. The summed absolute RGB difference had to exceed 84. Some steps use a region. Independent motion can dominate both values. |
| `advancing_players`, `players_at_end` | Distinct player and source identities with at least 25 ms of progress across adjacent samples, then the subset still playing at the end with progress recorded in the last 500 ms. The Services count uses a narrow strip crossing the panel clips to exclude the homepage video. Closing uses the viewport, so outgoing clips can contribute to the first count. |
| `advancing_video_textures` | The gallery drawing probe described above. Different work can appear on each visit. |
| `target_text_detected`, `target_detected` | The requested phrase was found in a visible candidate at the designated step. Matching ignores case and repeated whitespace. Confirm in the frames because a visible parent can include hidden children. |
| `target_color_pixels`, `color_pixels` | Pixels within the text candidate's bounds with each channel less than 43 levels from the requested RGB value. JPEG compression, overlapping elements and antialiasing affect this diagnostic. The packaged editor uses lossless PNG and a different tolerance. |
| `neighbor_color_pixels`, `neighbor_pixels` | Matching color in the neighboring title area on Loopsii or in the separate canvas rectangle on booleanSequence. The summary uses the blue and white mode for booleanSequence. |
| `extra_texts_detected`, `lead_size_px` | Additional text candidates on the typography and generative pages. On Quynh Folio, the extra text is the clock caption at desktop `back` or mobile `clock`. The computed size of the lead candidate can reflect an outer container. Check the actual line elements separately. The Fine Acts summary measures the Work label. We reviewed its rotating phrase visually. |
| `entrance_hint_detected` | One Thread redesigns only. Whether the changed hint was detected at the end of the intro, before entering the 3D scene. The heading and its color are checked separately. |
| `colorful_area_pct` | Percentage of the gallery region with a channel spread above 43 and maximum channel above 80. It can flag an empty grid. It cannot rank artwork or substitute for checking the clips. |
| `gestures_to_landmark`, `action_error` | Scroll inputs in a bounded search for a landmark. An action error means the input or lookup failed. A zero does not prove the intended effect, particularly for coordinate clicks. |
| `js_exceptions`, `http_errors`, `failed_paths`, `blocked_origins` | Deduplicated browser exceptions, HTTP status and path errors, non-cancelled failed request paths, and denied origins or navigations. Each list was bounded at 70. Tracking exclusions and favicons can affect counts. |
| Blank fields | The measure did not apply or the target could not be located. A measured zero is recorded as zero. |

These measurements use an independent evaluator. The skill's own PNG comparison, response tests and review labels have separate definitions. They must not be interpreted as a general quality percentage.
