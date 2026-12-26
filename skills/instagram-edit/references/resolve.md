# Local Resolve projects and masters

Use this with the [editing engine](engine.md) on a Mac with DaVinci Resolve installed. Finish approved stills in the photo workflow. Import the resulting carousel into its own bin for reference. Avoid applying a second grade to a selected photo or a look already burned into a shot.

## Prepare

1. Archive the original exported picks file. Validate its edition, item IDs and color keys. Collect the selected sources in order and compare file hashes. If a user requests a change after making selections, keep the submitted version separately. Change the requested layer and compare the protected areas of the delivered file.
2. Use title-free SDR clips with a verified frame table. Match the original aspect ratio and frame rate of each timeline. Each stage directory needs `Timing.tsv` and its referenced clips, optional audio and transparent title images. The standard engine build supplies this under `Edits/ID`.
3. Review a frame from each lighting condition. Use a single display-referred color table per shot when useful. Preserve graphics, neutrals, skin and scene-specific light. For looped films match the opening and ending shot. Install only the required tables under a dedicated subfolder in Resolve's LUT directory. Keep the source copies with the recipe.

Create a private manifest, for example the following two-timeline project. All paths resolve from the manifest's folder. Use the local path of a LUT already recognized by Resolve. A null entry leaves the corresponding shot untreated. Omit the entire list to leave the base grade alone.

```json
{
  "name": "Travel review 02",
  "timelines": [
    {
      "name": "01 Journey",
      "stage": "review/Edits/journey",
      "fps": 30,
      "luts": [null, "/Library/Application Support/Blackmagic Design/DaVinci Resolve/LUT/Travel/second.cube"]
    },
    {"name": "02 Lake", "stage": "review/Edits/lake", "fps": 24}
  ],
  "cards": ["selected/Media/01.jpg", "selected/Media/02.mp4"]
}
```

From the skill directory, run the following with a fresh output path.

```sh
node engine/run.mjs resolve /path/to/RESOLVE.json /path/to/new-build
```

The [generator](../engine/resolve.mjs) checks the picture lengths, compatible SDR formats, continuous timing, matching overlays and local asset references. Optional `mix` on a timeline overrides its audio row. The generator makes 48 kHz stereo WAV working copies with two extra frames of silence for trimming. Preserve the original mixes. The extra handles stay outside the final cut.

## Create and check the native project

- The generator writes separate `Create.lua` and `Render.lua` files containing absolute paths. Treat them as private. Review the generated commands and use the current user's Resolve Workspace scripts folder. On macOS this is `~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts/Utility/`. Give each menu item a distinctive name. Keep normal safe scripting restrictions enabled. The scripts require no network or external scripting service.
- Start in a local project library with existing work saved. Run the creation command from Workspace → Scripts. It creates a fresh project, native picture edits, per-shot LUT nodes, separate transparent titles with fades, optional stereo mixes and a postcard bin. It saves the project and exports `Backup.drp`. Inspect the resulting project before proceeding. Preserve any failed attempt and fix the cause before a new version.
- Compare track counts, transitions, overlay lengths, covers, first and last frames and sync. For mixed rates read audio endpoints with subframe precision. Integer reads can truncate an endpoint even when picture and sound align. Verify the rendered sample count against frames × 48000 ÷ fps.
- Run the render command only for an intended export. It queues local QuickTime ProRes 422 masters in an empty `Masters/` folder and starts only its own job IDs. Confirm the native jobs completed. When a format or API is unavailable, use an equivalent supported local export and check it independently.
- For Instagram copies transcode the native picture once to H.264, 4:2:0, SDR Rec. 709 at the timeline rate. Reuse original AAC only when the edit and mix are unchanged and synced. Otherwise encode the final native sound. Strip unnecessary metadata. Compare duration, frame totals, color, titles, audio and image content across the whole export.
- Keep the DRP, working WAVs, title PNGs, clean media, selection manifest, LUTs and relative folder structure. A DRP alone may need media and LUT relinking. Store a second self-contained media bundle where practical. Record the versions and checks. Do not call a backup restored until a restore has been tested.
