# Instagram content

Arpit’s reusable Instagram production workflow: idea → research → selection → edit → publish → learn.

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

The skills check available tools during execution. Installation does not establish Instagram access, Meta Edits device control, a scheduler, or a standing publishing mandate. If direct editing is unavailable, the editing skill delivers a timecoded plan and identifies manual actions remaining. Raw footage, music, exports, credentials, and personal briefs are excluded from source control by default.

## Source anchors

Recheck time-sensitive functionality during use:

- [Meta: Introducing Edits](https://about.fb.com/news/2025/04/introducing-edits-streamlined-video-creation-app/)
- [Meta Blueprint: Instagram Insights](https://en-gb.facebook.com/business/learn/lessons/instagram-insights-course)
