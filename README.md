# Instagram content

Arpit’s reusable Instagram production workflow: idea → research → selection → edit → publish → learn.

## Prepare an engagement review

Use the [engagement guide](skills/instagram-research/references/engagement.md) and a private copy of the [brief](templates/content-brief.md) for each Reel, photo or carousel. Track evidence for audio, account tags, collaborations, place names and timing. Keep review notes separate from the finished media in [Edits](skills/instagram-edit/references/staging.md#private-review-notes). Compare authorized Insights exports with the [offline learning skill](skills/instagram-learn/SKILL.md). These steps do not submit or schedule anything.

## Edit locally

Ask `$instagram-edit` to make a short comparison from original files and describe what should stay fixed. The [editing guide](skills/instagram-edit/references/engine.md) explains the decisions, project format and commands. The same [runner](skills/instagram-edit/engine/run.mjs) works in the repository and the installed skill.

With Node 20.11+ and FFmpeg including ffprobe on the path, run the following from the repository root. The editor has no npm dependencies. The dashboard has its own build process.

```sh
npm run edit -- doctor
npm run edit -- demo content/editor-demo
npm test
```

Open `content/editor-demo/review/Review.html` to try the controls with test patterns. Choose fresh directories for new builds. No login or upload is required.

For editable timelines in DaVinci Resolve, use the [local Resolve workflow](skills/instagram-edit/references/resolve.md). Run `npm run edit -- resolve RESOLVE.json NEW_DIR` to prepare private project and render scripts. The commands for creating the project and rendering ProRes masters run separately inside Resolve.

| Location | Purpose |
| --- | --- |
| `skills/instagram-edit/engine/` | Local renderer, color recipes, review controls, media checks and timeline exchange |
| `skills/instagram-edit/references/` and `scripts/` | Review rubric, region measurements and timing checks |
| `templates/` and `skills/*/assets/` | Shared blank brief and its portable copies |
| `tests/` | Synthetic media tests and dashboard logic tests |
| `content/` and `exports/` | Private local recipes, originals, previews, projects, selections and finished media, excluded from Git |
| `dashboard/` and `docs/` | Research app source and public snapshot. Keep all personal edits outside both |

## Dashboard

[Open Instagram research](https://arpit-sidana.github.io/instagram-content/). GitHub Pages deploys the reviewed snapshot from `main` → `/docs`. The initial three leads have source report links; Instagram metrics and geography remain unverified.

Dashboard features: theme/creative/geography filters, sortable table, browser-local shortlist, filtered CSV/JSON exports, source links, copyable edit recipes and honest refresh timestamps. A new research run and deployment refresh the published snapshot; this is not a live Instagram API connection.

Editable app content is under `dashboard/src/content/dashboard/`, reviewed rows in `dashboard/src/data.json`. See `dashboard/BUILD.md`; a portable scaffold archive is included for reconstruction. Run `node --test tests/research.test.mjs` and `node scripts/build-dashboard.mjs` locally with the Codex Data plugin installed.

## Four skills

| Skill | Purpose |
| --- | --- |
| `instagram-research` | Ideas, curation, current trends, music, timing, concept selection |
| `instagram-edit` | Filmmaking, timecoded edits, Meta Edits execution, export review |
| `instagram-publish` | Cover, caption, account, schedule, authorized posting and verification |
| `instagram-learn` | Insights, comparable performance, next creative experiment |

Each skill works independently and carries the same content brief to the next stage. The repository is the maintained source; each skill bundles its own brief template for portable installation.

## Install and use

Copy the four folders under `skills/` into `~/.codex/skills/`. Then invoke a skill by name, for example `$instagram-research`, with the audience, concept, or footage. For local production, copy `templates/content-brief.md` into `content/` and update it across stages.

Examples:
- `$instagram-research`: Research three concepts for this audience and select one.
- `$instagram-edit`: Turn this footage and brief into a Meta Edits timeline.
- `$instagram-publish`: Prepare this approved cut for posting.
- `$instagram-learn`: Review this reel’s Insights and propose the next experiment.

## Capabilities and source control

The skills check available tools during execution. The local editor prepares media, a private review and a timeline handoff. Native app access and device sync require separate verification. Arpit approves each final package before posting, scheduling or changing live content. Keep raw footage, music, exports, credentials and personal briefs in the ignored locations.

## Source anchors

Recheck time-sensitive functionality during use:

- [Meta: Introducing Edits](https://about.fb.com/news/2025/04/introducing-edits-streamlined-video-creation-app/)
- [Meta Blueprint: Instagram Insights](https://en-gb.facebook.com/business/learn/lessons/instagram-insights-course)
