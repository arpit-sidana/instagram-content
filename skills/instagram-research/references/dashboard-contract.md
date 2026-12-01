# Local trend dashboard contract

## Durable destination

Default to `<repository>/content/research/dashboard/` for the dashboard and `<repository>/content/research/data/` for source records. Keep the same artifact/path across refreshes. User-specific research is excluded from skill-source commits by the repository's content/ rule. Save a manifest with artifact ID, paths, schema version, selected filters, research scope, source configuration without secrets, last attempt, last success, and coverage gaps.

Return a clickable absolute local link to the dashboard entrypoint in every research delivery. If the dashboard needs a local web server, provide a stable localhost URL and saved start command plus the durable project path; explicitly distinguish durable files from a server that must be running. Never call a temporary preview URL permanent or claim the service is running when unverified. Do not publish the research to a hosted service unless requested. A hosted option is a separate destination with actual access controls.

When available, use the installed Data build-dashboard workflow and its starter/components for building or updating this source-backed dashboard. Preserve an existing artifact instead of rebuilding it on every research pass. A full dashboard needs actual reviewed source records; when access is missing, report the gap and request the necessary source, rather than fabricate a populated dashboard. This skill revision defines the deliverable; it does not mean a dashboard or data connector already exists.

## Required views and controls

Lead with a sortable, searchable research table. Default to recent observations and a visible scope; never silently exclude unknowns. Filters use intersection across dimensions, OR within a multi-select dimension:
- Themes: lifestyle, cars, coffee, travel, product management, tech, custom.
- Creative type: audio/music, typography, color/filter, effect, transition, hook, narrative format, shooting/edit style, native template.
- Media type: reel, story, post/carousel.
- Independent geography/identity fields from trend-research.md, language and creator/watchlist.
- Published date, observed date, freshness, evidence label, source platform, access status.
- Numeric available metrics, measured velocity, baseline eligibility.
- Edits handoff status: verified native template, saved-source route, manual recipe, unavailable, unverified.

Include clear/reset, result count, sortable numeric/date columns with nulls distinguished, source hyperlinks and per-row detail. Make the wide table scroll within its container. Export the filtered records to CSV and JSON; copy/export must respect the same filters and preserve evidence qualifications. Persist useful filter preferences locally; avoid identity-bearing filters in URLs.

Table columns: theme, creative pattern/title, creator, creator base, identity basis, content location, posted date, last observed, media link, audio link/version, visible metrics, measured change where available, evidence label, and Edits action. Put extended font/effect descriptions, snapshots, baseline details and source notes in row detail.

Display separately: last refresh attempted, last successful source retrieval, per-source success/failed/partial status, per-row last observed, and dashboard rendered_at. Reopening/rebuilding the dashboard must not advance data freshness. Default stale threshold: 48 hours for fast-moving audio/trend observations, configurable and explicitly an operating preference. An expired story can be unavailable even before that threshold.

Do not let a source failure erase the last valid observations. Write a new validated snapshot atomically; retain observation history and report partial coverage. A Refresh action must execute a real configured retrieval or provide a copyable research refresh request when no backend exists; it must not merely change the timestamp or reload stale JSON. A latest-refresh label does not establish a recurring schedule. Create automation only if the user requests a cadence.

## Records and grain

Persist separate datasets or equivalent tables:
- creators: stable ID/handle, profile URL, themes, geographic/identity evidence and timestamps.
- media: stable ID/canonical URL, creator ID, platform/type, posted_at, themes, location evidence, audio ID, creative pattern IDs, access/expiry status.
- observations: media/audio ID, observed_at, source, metric name, numeric value/null, displayed value, approximate flag, units/definition, evidence reference. Do not overwrite older snapshots.
- patterns: stable ID/type, description, supporting media IDs, typography/effect verification, recipe ID. Do not duplicate a media count when a reel supports multiple patterns.
- recipes: original adaptation text, shot list, audio offset, typography/grade recipe, native link if verified, handoff status.
- refresh_runs: started/finished times, source scopes, success state, counts and errors without credentials.

Validate unique canonical media IDs, timezone-aware timestamps, safe http(s) links, referential integrity, missing-vs-zero behavior, baseline eligibility, repeated-count arithmetic, freshness, filter intersection, unknown-cohort exclusion, export scope, copy actions and native/manual handoff labels. Inspect the rendered table and narrow layout before delivery.
