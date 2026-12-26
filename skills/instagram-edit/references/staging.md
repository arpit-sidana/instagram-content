# Color comparisons and Meta Edits staging

## Keep the image consistent

Lock any approved cuts, crops, motion, insets and graphics before previewing grades. Preserve byte-identical masters when a previous version is approved without changes. Work from the original when correcting an unwanted cast. If a single location appears twice in one layout, compare the same patch of sky, water or fabric across both views. Match the neutral colors first. Let focus, exposure and water texture keep the two angles distinct.

Use the [photographic review guide](photographic-review.md) to test local changes. Compare a face with a neighboring highlight, the sky with its reflection, and the foliage independently from flower color. Prefer a restrained base when several variants look plausible. Keep useful color differences between locations.

## Compare the same moment

When asked for options, keep a compact record for each reference in the private project. Include its source link, visible traits, shot conditions, color family, adjustments, working color space and a reproducible recipe or LUT. Describe the match as an interpretation. Never bake reference imagery into an export. For a display-referred LUT, normalize HDR first and document the input and output. A creative transform sits above local exposure corrections. Do not stack all the options on the same frame.

Use actual rendered files for the picker. Previewing a treatment and keeping a choice should be separate actions. Match time, playback and mute state when switching versions. Hold a paused frame for side-by-side review. Sample past shared opening graphics. Check previous-version alt text, stale video metadata callbacks, rapid switching and the no-storage fallback. Keep accessible export and restore for the selections. Use stable item IDs and edition IDs, validate the manifest and resolve only known files. Keep proofs and alternatives out of the numbered post folder.

## Stage on the Mac

1. Create a new private project per approved cut. Check the Quality popover after naming each project. The app can remember the last project's resolution, dynamic range or frame rate. Match the finished master. For a 1080 × 1920 Rec. 709 deliverable, use FHD and SDR with its actual frame rate. Preserve other formats when requested.
2. For a fully layered build, assemble clean clips with sound and titles on their own tracks. For an exact review cut, another useful workflow is to put the finished master on the timeline, split at the original frame boundaries, then add the title-free sources, transparent graphics and separate audio mix to Media. State which method was used. The second method bakes the titles and mix into the timeline segments. Mute the reference soundtrack before laying a separate mix under it.
3. On the Mac, Import adds assets to the library. Verify placement on the actual timeline. The time display can use minutes, seconds and frames. At 30 fps, frame 58 is 00:01.28. Verify the playhead value in seconds and each new cut after splitting. Check hard cuts against adjacent frames and inspect both ends of loops. Return the playhead to the beginning.
4. Verify saved names and durations in Projects. Count unique assets across the scrolling media grid. A partially visible grid may omit imported files. Preserve a local kit with numbered clean clips, transparent title art, audio, copy, timing and assembly instructions. Rebuild and compare decoded picture, frame timings and audio. Document any generation loss. A native Edits project and an Instagram draft are different items.

## Move a review cut to another device

Check [Instagram’s Edits handoff instructions](https://help.instagram.com/553588510887194/) for current support. When the phone and Mac keep separate projects, preserve the Mac timeline. If the user requests a phone handoff, place only the chosen renders and agreed supporting material in the authorized private transfer location. Give the folder an unambiguous edition name. Check that the copies match, the uploads have finished and the folder remains unshared. Keep the transfer separate from other versions.

On iPhone, a finished movie saved from Files to Photos can be imported through [Projects and New project](https://help.instagram.com/596380656307917/) in Edits. That gives the user one video clip per imported movie. A phone edit with separate shots needs the shot files in order and the audio aligned at zero. Explain which option was provided. A completed upload does not verify that someone opened the project on the phone. Re-export a fresh copy after changes. Never treat a private transfer as publication approval.

## Check the cut list

Use a tab-separated timing sheet. For each Picture row use Layer, File, Start frame, End frame exclusive and an optional Description. Start at frame zero. Resolve relative paths inside the pack. Additional Overlay and Audio rows may overlap. From the skill directory, run `node scripts/edits-timeline.mjs /path/to/Timing.tsv 30`. The helper uses ffprobe on each clean shot and emits exact cut positions for integer-frame-rate sequences. Pass a third argument containing a JSON array of observed cut frames to compare with the native timeline. For fractional rates or transitions use the actual presentation timestamps and overlap rules instead.

## Private review notes

Use a project note where supported. Otherwise a clearly marked reference card can sit in the project’s Media panel. Keep it separate from the numbered files and out of all timelines. Do not bake handles, sound suggestions or timing into the creative. Omit private contact details and sensitive data. Keep exact copy, emoji, source links, limitations and alternatives in the private brief.

From this skill run `node scripts/review-card.mjs NOTE.json NEW.png`. The input has a short `title`, a `subtitle` and one to five `sections`, each with a `label` and one to three short strings in `lines`. Break lines manually, aim for 40 characters or fewer per line and inspect the output. Requires FFmpeg with drawtext and the macOS supplemental Arial, Arial Bold and Georgia fonts or provide absolute font paths as `fonts.regular`, `fonts.bold` and `fonts.title`. Use plain text with supported glyphs.

Only import the card to Media after assembling the intended content. Check the timeline before and after, reopen and verify the note persists. If the app auto-inserts notes into the cut or discards unused media, keep the brief separately. Distinguish a finished film staged as a single clip from an editable assembly. For a swipe post keep all ordered individual assets, including motion. A timed sequence is only a proof. Do not post, send invitations or transfer projects without the requested scope.
