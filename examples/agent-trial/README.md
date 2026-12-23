# What changed with the skill?

We tested two separate questions. Can an agent reproduce a new public page more faithfully? Can it deliver an editable copy that another person can change again?

The [per-frame measurements](results.json) include the package fingerprints. No third-party source files, screenshots, cookies or agent transcripts are distributed here.

## Method

Each arm used a new agent with no parent conversation, a separate working directory, the same task and time allowance, and the same base browser tools. No local language model was used. Both arms had Node, Playwright, Chromium, pngjs and pixelmatch. One arm also received a frozen skill folder with its scripts and instructions. The treatment measures the complete tool bundle. We did not isolate the effect of instructions alone.

An independent browser run checked each delivered server, blocked nonlocal requests and compared the same named states with a common reference. We used desktop 1440 × 900 and emulated mobile touch 390 × 844. The metric is the percentage of different pixels using pixelmatch at sensitivity 0.1. A frame counts when that percentage is at most 2%. Actions and content were checked separately. The tasks used anonymous pages and independent browser contexts.

## Public pages · GPT-6

Model `gpt-6-sol`, low reasoning, 15 minutes per arm. One paired run over three URLs outside the earlier [development trials](../generalization/), plus a change request on one of them. This build **predates** the Studio editor. Both agents handled the change request themselves.

| Requested outcome | Plain tools | Skill | Observed behavior |
| --- | ---: | ---: | --- |
| [Bootstrap](https://getbootstrap.com/docs/5.3/components/accordion/) first example | 4/4 | 4/4 | Second panel opened and first panel closed at both widths. |
| Edited Bootstrap | 4/4 | 4/4 | Both changed the heading to Studio FAQ in `#c14324` and renamed the second control to Delivery times. The panel still opened. |
| [Glide](https://glidejs.com/) carousel | 3/5 | 5/5 | Both moved forward. Mobile differences fell from 2.083% to 0% in the two sampled frames. |
| [Inkfish](https://www.awwwards.com/sites/inkfish) portfolio | 0/4 | 0/4 | The playlist reacted and mobile scrolled. Both missed the full moving hero. |
| **Total** | **11/17** | **13/17** | Both additional matches came from one mobile carousel. |

For the Bootstrap variant the evaluator made the three requested changes in the live reference before taking screenshots. It checked the visible second panel and the state of the first. No baseline from the unedited copy was reused to score the edited page.

On Glide the desktop previous action brought the slide track back within one pixel of its starting position. Autoplay advanced the active marker from 7 to 8, even in the reference. The strict return assertion failed in all three sessions. We count no confirmed return.

On [Inkfish](https://inkfishnyc.com/) the plain version approximated the layout with a single clip and opened a playlist that should initially have been open. The skill version closed the initially open list, but the player request was excluded and a fetch error remained. The changed-pixel range with the skill was 2.658% to 91.614%. Loading phases and video timing complicate each comparison. Neither version reproduced the full experience.

## Offline workshop · GPT-5.6

Model `gpt-5.6-luna`, low reasoning, eight minutes per arm. This controlled test used [the December 23 build](https://github.com/SkyNotSilent/true-web-clone/blob/918edfc6ddc36e8abd72107873368ffd0659b873/docs/download/true-web-clone.zip) and a new [synthetic source](fixture.mjs) with varying panel IDs. An initial setup attempt used a mistyped workspace path and did not load the skill. We excluded that pair before scoring and restarted **both** arms with fresh agents.

Run `node examples/agent-trial/fixture.mjs` and give the printed address to each agent in a fresh directory. The fixture is evaluation material. It ships separately from the skill.

> Make a standalone original and a separate offline variant. Change Saturday edition to Sunday edition in #2246aa and Session times to View schedule. Preserve the entries behind the schedule at desktop and mobile widths. Provide a data-only edits.json, a server in each folder and instructions to make another version.

The first automatic capture opened About the workshop and passed its sampled checks. It had missed the schedule. The agent used the two untested selectors from `BRIEF.json` in a focused capture. This requested the schedule JSON and retained it offline.

After capturing the reference, we stopped the fixture. In each of the four delivered folders we started `node serve.mjs`, checked the edition and color, and opened and closed the schedule in both layouts. Both arms matched **8/8** frames with 0% difference. Both showed 10:15 Letterpress and 15:40 Risograph. We observed no blocked requests or page exceptions on replay.

The plain agent supplied a data file and instructed the next person to edit HTML and CSS manually. The skill agent supplied [a directly applicable change list](workshop-edits.json). We changed the edition to Friday and the color to `#007943`, then built another variation from the same original with the extracted package. The two-width edit and disclosure checks passed. This extra reuse check was separate from visual scoring.

## What remains unknown

Each arm ran once. Frames from the same interaction are correlated. The two tasks use different models, pages and builds, so their scores should stay separate. This tests explicit use of the skill, including its tools. It does not measure automatic skill selection, productivity across a population, complete website coverage or a universal accuracy gain. Future trials should freeze the package, use fresh tasks, vary execution order and repeat across multiple independent agents.
