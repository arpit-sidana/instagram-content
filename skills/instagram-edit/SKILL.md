---
name: instagram-edit
description: Curate and edit Instagram Reels, photos and mixed carousels. Use for selection, travel maps, framing, grading, type, sound, engagement review, Meta Edits projects, export review and private Instagram drafts.
---

# Instagram editing

## Run the local editor

For a new production, reusable recipe or grade comparison, use the [editing engine](references/engine.md) and [local runner](engine/run.mjs) bundled here. Start with `node engine/run.mjs doctor` from the skill folder. Use absolute private project paths outside the skill. For an existing project, carry forward its approved cuts, sound, typography and locked areas. Make a short comparison from real sources before processing everything.

Translate ordinary language into the private brief's focus, change, preserve, avoid and references. Convert each request to actual crop, color, mask, text or timing settings. The runner does not infer settings from prose. Keep a corrected Natural baseline. Test one or two targeted treatments at the same frame. Compare skin, water, whites, shadows and protected areas in decoded files. Save picks and the recipe with the edition.

Use `plan`, `build` and `verify` for a fresh edition. Open Review.html for comparison, then `collect` the chosen files. Use the separate clean clips and mix for native editing. For complex moving masks, test the FCPXML handoff in a suitable editor when available. Distinguish generated interchange files from a verified native project. A saved look or a finished render never authorizes publishing.

When Resolve is requested or a native grade will improve the result, follow [Resolve projects and masters](references/resolve.md). Run `node engine/run.mjs resolve RESOLVE.json NEW_DIR` from this skill. Use a new local project with one timeline per film and a separate postcard bin. Keep the original grade selections, clean clips, working mix, per-shot tables, project backup and rendered files together. Verify each timeline against the timing sheet and protect existing projects. Use the separate render step only after checking the cut.

## Brief and sources

Carry one [content brief](assets/content-brief.md) across stages. Reuse the user's decisions and record gaps that affect the edit. Keep audience geography and time zone unknown unless supported by account evidence. Advance the brief only as each output is verified. Check available connectors, the requested app and reachable devices before promising a project or draft. Keep originals untouched and personal media, briefs, credentials and exports out of skill commits.

When the user points to saved references, inspect the requested items in collection order. Watch the Reel and swipe through the carousels. Record which examples you could inspect, the opening image, rhythm, stills versus motion, color, type placement and ending. Describe uncertain font or filter matches as approximations. Borrow the structure and write original copy.

Make labeled contact sheets. Sample long clips throughout, then scrub promising intervals for gestures, camera movement and clean cuts. Match iCloud Live Photo stills and movies by asset identifier when available. Otherwise check filename, capture time and picture together. Treat each pair as one moment. Compare shared copies with available originals for detail, crop and motion.

## Shape each edit

For paired work, give the Reel and carousel different reasons to keep watching or swiping. Try the journey in motion and the quieter details in stills. Reframe each from the source. Defaults are 1080 × 1920 (9:16) for Reels and 1080 × 1350 (4:5) for portrait carousels. Check current platform support and the brief before export.

- Open the Reel on an action or image that earns the ending. Record output times, source files and trims, framing, purpose, transitions, text and sound. For music-led cuts, mark the authorized track's offset and changes before cutting. Protect dialogue and verify uncertain translations with the user.
- Lead the carousel with a strong standalone photo. Vary distance, gesture and setting. Remove near duplicates and use video only when movement adds something the user wants. Record slide order, source, crop and copy. Keep faces and hands clear of seams.
- For travel maps, reconcile capture times across camera clocks and time zones with the itinerary and landmarks. Treat zeroed GPS as missing. Mark uncertain legs as approximate, distinguish flights from drives and leave unverified stops off the map. Check direction, date-line crossings and label legibility in motion.

## Travel edits and revisions

Keep an earlier cut intact when the user gives detailed feedback. Record the moments they want to keep, remove or replace. Compare alternate expressions side by side, including the frames just before and after a gesture. Keep a short clip as its own Reel when a single action or a natural loop is the whole story. Listen for the actual words in camera audio before describing a reaction as dialogue.

When a user remembers a small moving detail, look beyond contact sheets. Check the named album and the authorized trip dates in Favorites, inspect full-resolution motion against stationary landmarks and confirm where the detail enters and exits. Check the original before attributing a distraction to an edit. Try a tighter crop and verify the entire path in the export. For a quiet take, consider a modest frame-rate change that uses every original frame once. Listen for repeated calls, handling noises and audible loops in the ambience.

For a map-led cut, try the entire itinerary at the front, then let the footage run without interruptions. Trace the car along road geometry and orient the plane to its flight path. Estimate driving distances with a road router and air distances between airport coordinates. Record assumptions, map licenses and attribution. Distinguish an illustrated estimate from GPS mileage. Use only public stops for external route queries.

For a postcard series, try a clean white location and a specific one-line observation in open space. Match the landscape and detail at different scales. Reserve insets for a visual connection, such as a view from a camera and the resulting selfie. Test one mixed still and motion slide with the rest of the carousel. Keep the fallback still outside the numbered sequence. Preserve real sky texture, natural skin and the differences between weather conditions.

When the user asks for caption options, render them on the same graded photo so they can judge line breaks, contrast and timing. Keep the numbered import folder free of alternate versions. For stickers, cut out objects from the user's own trip photos and leave space around faces and hands. Document blended exposures and the source of each cutout.

For a road map, use flat land and water colors, a clear route and markers that appear as the car arrives. Let the distance stand alone when requested. Put estimation notes and credits in the review package when the source license permits. Check the labels against a moving phone-sized frame.

## Finish and review

For a reference-led photo or video revision, use the [photographic review guide](references/photographic-review.md). Match the framing first, then compare an ungraded view, the previous output and the candidate. Use [compare-regions.mjs](scripts/compare-regions.mjs) to inspect source-specific changes and verify protected insets. Keep a motion proof for moving panels and a readable comparison of the final cuts. Never put personal images or project paths in the reusable skill.

Apply orientation before framing. Check color profiles, transfer functions and range per source. For SDR delivery, tone-map HDR once, convert wide-gamut color and check rendered skin, skies and shadow detail. Match exposure and white balance across cuts before selectively adjusting individual hues. Preserve natural differences between daylight and dusk.

Set a consistent type hierarchy and record font, size, spacing and placement. Use negative space, test contrast over moving backgrounds and check the actual feed, Reel controls and profile crop when accessible. Flag simulated previews.

For repeatable edits, follow [color comparisons and Meta Edits staging](references/staging.md). Keep the approved edit, compare alternate grades at matching times, and remember selections separately for each item. Use Meta Edits when requested and available. Check the native timeline against the cut list with [edits-timeline.mjs](scripts/edits-timeline.mjs). When the app is unavailable, render locally where possible and supply timed rebuild steps for any requested native project.

Watch the full export and swipe through the numbered slides at phone size. Check the first and last frames, order, crop, spelling, color, flicker and compression. Verify dimensions, duration, frame rate and sound sync. Check for clipping on headphones and phone speakers when available. Report any untested checks. Deliver versioned files, cover, captions, audio notes, project reference and a clean master where practical.

## Engagement review in Edits

Complete the private engagement section of [the brief](assets/content-brief.md) for every finished piece. Carry through verified recommendations from `$instagram-research` when available. Preserve the approved grade, cut, slide order and mix. Offer alternatives separately. Use recent posts on the account to find a fresh angle, avoiding a repeat of a collaborator’s hook.

- On a Reel, inspect the cover, first moving frame, muted first seconds, payoff timestamp and the last-to-first cut. Protect meaningful speech, quiet and ambient sound. Check any replacement against a clean mix before proposing it. Never stack tracks to chase a trend.
- On a photo, check the focal point, crop and first caption line together. For a carousel, make frames 1 and 2 each intelligible alone, justify the swipe, inspect any embedded motion and end on a payoff. Keep numbered originals and slide descriptions separate from video proofs. Verify mixed-media audio support in the intended account and format.
- Include one primary outcome, location, optional hashtags, credited people or places, a separate Collab decision, dated sound evidence, and an audience-local test window with confidence. Keep weak guesses out of the actual caption. A deliberate omission is valid for any optional field.

If asked to keep work in Edits, stop there. See [private review notes](references/staging.md#private-review-notes). Keep metadata off the cut. No invites, live tags, publishing, scheduling or transfer to Instagram drafts.

## Private drafts

When asked to save drafts, confirm the account and device. Instagram documents [post drafts](https://srt.facebook.com/help/instagram/1188360274569019/) as unavailable on computers and [Reel drafts](https://srt.facebook.com/help/instagram/639718330257952/) as device-local. Check current controls. On a supported device, add the caption, use **Save draft** and reopen each draft to verify media, order, cover and copy as applicable. Stop before sharing or scheduling.

Report Instagram drafts, Edits projects and local exports separately. If native saving is unavailable, keep the ordered package private and give the remaining import and save steps. Carry the brief to `$instagram-publish` only when requested. Publishing requires separate approval.
