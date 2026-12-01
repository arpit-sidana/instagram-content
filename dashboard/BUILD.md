# Instagram research dashboard

The source uses the Codex Data dashboard runtime with authored content in `src/content/dashboard/` and reviewed public observations in `src/data.json`.

## Local build

From the repository root run `node scripts/build-dashboard.mjs`. Set `DATA_PLUGIN_ROOT` if the installed Data plugin is not at the script's default path. The build uses the installed verified runtime without npm installation. The portable source archive includes the matching scaffold for reconstruction; extract it into `dashboard/` if your checkout contains only the archive.

Serve `dashboard/dist/` over HTTP for preview, for example `python3 -m http.server 8765 --bind 127.0.0.1 --directory dashboard/dist`. The `docs/` output is the GitHub Pages publication. Configure Pages to deploy `main` → `/docs`.

## Refresh and public data

Use the dashboard's Copy refresh request action with `$instagram-research`. This asks the agent to retrieve and validate new evidence, retain observation history, update source timestamps and rebuild. Reloading GitHub Pages does not fetch Instagram. Current rows are three leads linked by Later's November 27, 2026 report; original Instagram requests were rate limited. Unknown metrics, geography, fonts and filters are preserved.

Never include personal account Insights, private saved collections, footage, tokens or credentials in the public source or snapshot. An authenticated Meta API integration needs a separate server-side/local collector. GitHub Pages provides static hosting and must not hold API secrets. Browser-local shortlists and filter preferences are not uploaded and do not sync between devices.

## Validation

Run `node --test tests/research.test.mjs` from the repository root. Tests cover filter intersection/reset, unknown-geography exclusion, scoped exports, missing versus zero metrics, date freshness, safe links and measured growth eligibility. The initial build was inspected in Chrome with theme/geography filters, shortlist, detail, export and copy controls, plus a narrow viewport check.
