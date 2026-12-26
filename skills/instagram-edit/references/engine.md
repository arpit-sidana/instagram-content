# Local editing engine

Use this with [the photographic review guide](photographic-review.md) and [the staging guide](staging.md). Start from the clearest original available. Keep the brief, source paths, footage, fonts, contact sheets, camera metadata and exports in private project storage outside the installed skill. Use a new edition for every revision.

## Direct an edit in plain language

> Keep the air misty and the water the color I remember. I want to see the ripples. Leave the selfie alone. Show me the natural version and a softer option at the same moment.

The editor records the intent under `brief`. A person or the editing skill translates it into the settings below. The command line uses explicit settings. It never sends a prompt or media to a service.

| What the viewer should notice | First action | Check before accepting |
| --- | --- | --- |
| A face against a bright view | Lift only the shaded area with a soft mask. Place keys along its movement. | Check hair edges, neutral whites and natural skin at the start, middle and end. |
| Mist with fine water texture | Add a small amount of detail to the water. Keep distant haze low in contrast. | Ripples remain visible without halos, purple water or newly introduced texture. |
| Rich flowers in natural light | Adjust flower and leaf color separately. Preserve existing highlights. | Petals retain distinct pinks and purples, and nearby skin stays natural. |
| A previously approved inset | Set its own corrections, including an empty object for none, and enable `lockLook`. | Measure an interior crop across the final JPEGs. Check the entire border visually. |
| A quiet moving scene | Keep the original pacing and sound. Compare a single action at the same frame. | No unintended cut, repeated motion, title jump, color pulse or audio shift. |

One reference timestamp or slide, one detail worth keeping and one example of excess are enough to narrow the choices. Avoid asking for lens names or slider values. Software can redistribute recorded light, color and detail. Clipped skies, missed focus and the perspective from a different shooting position may require another take.

## Run a project

Run from the installed skill folder or `skills/instagram-edit/` in a checkout. Use Node 20.11 or newer and FFmpeg with ffprobe. No package installation is needed. The following example stores private work under the user's home folder. Choose a fresh name on a repeat run.

```sh
EDIT=engine/run.mjs
WORK="$HOME/Movies/Travel-study"
node "$EDIT" doctor
node "$EDIT" demo "$WORK/demo"
node "$EDIT" init "$WORK/first"
```

`demo` renders synthetic test patterns and silent audio for testing. `init` creates a private folder with a blank recipe and a sources folder. Edit the recipe, point it at local files and remove unneeded example items. Relative media paths start at the recipe directory. Absolute paths can reference an external drive.

```sh
node "$EDIT" plan "$WORK/first/project.json"
node "$EDIT" build "$WORK/first/project.json" "$WORK/review-01"
node "$EDIT" verify "$WORK/review-01"
```

`plan` checks the file references, item IDs, sizes, looks and basic timing. The full render inspects media, clip lengths, color metadata, layers, fonts and masks. Try a short representative sequence first. Use a fresh destination for each build. Keep the recipe, source versions and Git revision with the private project for reproducibility.

## Recipe format

```json
{
  "version": 1,
  "title": "Two days by the lake",
  "edition": "01",
  "brief": {
    "focus": "The water and the people",
    "change": "Keep the ripples clear",
    "preserve": "The inset and original sound",
    "avoid": "Electric blue water",
    "references": ["Saved study, slide 4, soft water"]
  },
  "looks": ["mist", "alpine"],
  "items": [
    {
      "id": "lake",
      "kind": "photo",
      "name": "Lake",
      "file": "sources/photo.jpg",
      "x": 0.46,
      "corrections": {
        "blues": -0.04,
        "masks": [
          {"x": 0.5, "y": 0.8, "rx": 0.7, "ry": 0.23, "feather": 0.7, "sharpness": 0.2}
        ]
      },
      "panels": [
        {"file": "sources/detail.jpg", "left": 650, "top": 165, "width": 340,
         "height": 450, "zoom": 1.15, "border": 6, "corrections": {}, "lockLook": true}
      ]
    },
    {
      "id": "crossing",
      "kind": "video",
      "name": "Crossing",
      "fps": 30,
      "clips": [
        {
          "name": "Walk to the jetty", "file": "sources/clip.mp4", "in": 1.2, "frames": 90,
          "masks": [
            {"rx": 0.095, "ry": 0.07, "brightness": 0.035, "feather": 0.75,
             "path": [{"frame": 0, "x": 0.3, "y": 0.4}, {"frame": 89, "x": 0.6, "y": 0.45}]}
          ]
        },
        {"name": "Hold", "file": "sources/photo.jpg", "frames": 24}
      ],
      "audio": "source",
      "coverFrame": 37,
      "overlays": [
        {"startFrame": 9, "endFrame": 74, "fadeIn": 6, "fadeOut": 6,
         "lines": [{"font": "sources/title.ttf", "text": "The crossing", "size": 68, "x": 540, "y": 360}]}
      ]
    }
  ]
}
```

### Source color and framing

- Use sRGB JPEG or PNG and SDR Rec. 709 movies. Inspect source profiles even if tags are absent. Develop RAW, ProRAW or log material with the correct camera profile first. Convert Display P3 with a color-managed tool. The engine does not infer camera profiles or recover clipped channels.
- For explicitly tagged Rec. 2020 HLG with a nonconstant luminance matrix, use `node engine/run.mjs hlg input.mov normalized.mp4 30 0 2 5`. This makes a five-second SDR excerpt from second two at 30 fps. Zero keeps full resolution for cropping. The default long-edge cap is 1920. The display conversion is an approximation. Check light sources, cloud texture and skin. Never apply a second HDR conversion.
- Photo defaults are 1080 × 1350 (4:5). Video defaults are 1080 × 1920 (9:16). Override per item with `size` containing even `width` and `height`. Use the same shape across a carousel. Check each crop on a phone, including feed and cover previews.
- Frames fill the rectangle. The `x` and `y` values are fractions of the available crop travel with 0 at the left or top, 0.5 centered and 1 at the opposite edge. Photos and panels support `zoom` from 1 to 16. At high zoom, check source pixel count. Panel positions and sizes use output pixels. A white border extends outward. Panels inherit the photo's corrections unless given their own object.

### Light and color

- Put `corrections` on the photo, panel or clip. Brightness is an additive adjustment from −1 to 1. Contrast and saturation range from 0 to 3 with neutral at 1. Sharpness ranges from 0 to 1. Start close to neutral. Brightness units are not photographic stops.
- Photo corrections also accept `greens`, `flowers`, `blues` and `warmth` from −1 to 1. These target colors with soft transitions. The skin protection uses a hue estimate and needs visual checks.
- Photo `corrections.masks` accept the photo controls inside feathered ellipses. Video `clips[].masks` accept brightness and saturation. Centers and radii are fractions of the cropped width and height. Feather ranges from 0 to 1. Use a static center or video keyframes relative to the shot. The center moves linearly between keys and holds at each end. Add keys where direction changes. This requires manual placement.
- Natural includes the specified source corrections. Each extra look is derived separately. Choose `alpine` or `pools` for clear light, `summer` or `ember` for warmth, `mist` or `print` for softness, and `juniper` for stronger color separation. Override `looks` per item. An empty array renders only Natural. Export the seven 33³ display color tables with `node engine/run.mjs looks NEW_DIR`.
- Photo treatments precede borders and titles. A locked panel skips the creative treatment. Video variants grade the composited Natural master, including titles. A video item's `protectFrames` skips the grade for an opening graphic while the video is re-encoded. Use the separate graphic layers for precise title color in a native editor.

### Timing, text and sound

- Use 24, 25, 30 or 60 fps. Source `in` uses seconds. Duration, cover, fades and title boundaries use whole output frames starting at zero. An end frame is exclusive. Supply a still as a clip to hold it. The timeline uses straight cuts.
- A photo accepts `lines` or a canvas-size transparent PNG in `overlay`. Video overlays take `lines` or a PNG `file`. Generated type uses FFmpeg drawtext with a local TTF or OTF file, size in pixels, top-of-ink `y`, and `x` aligned left, center or right using `align`. The default is centered white text with a shadow. Check font rights and glyphs. For complex shaping, supply a verified transparent title card.
- Set `audio` to `source` for clip sound with silence over stills or missing sound, omit it for silent output, or provide a local mix file. An external mix is trimmed or padded to picture length. Verify sync by listening. Keep any platform-only audio choice in the private brief.

## Review and handoff

Open the build's `Review.html` beside its folders. Compare all pauses variants at the same moment. Keep this look saves a choice for the current item. Export picks saves a portable `Picks.json`. A preview alone never selects a treatment. Unselected items use Natural. Check the choices before collecting. Save the exported file in the private project.

```sh
node "$EDIT" collect "$WORK/review-01" "$WORK/Picks.json" "$WORK/selected-01"
```

The selected folder has numbered media, matching covers, captions, alt text and an index. Pack one post at a time for import. The review can hold several posts. Rebuild only the gallery with `node engine/run.mjs review BUILD_DIR`. Verification decodes final media and covers, checks format and timing, compares audio across variants and records file hashes. Review differences by region with [compare-regions](../scripts/compare-regions.mjs). The checks do not judge taste or confirm device playback.

Each film's `Edits/ID/` folder contains title-free clips, timing, optional mix and graphics, and a `Timeline.fcpxml`. Generate a fresh XML for a moved staging folder with `node engine/run.mjs xml STAGE_DIR 30 "Film title" NEW.fcpxml` at the actual frame rate. This is FCPXML 1.9 with absolute local links to the staged clips and mix. Titles, creative grades and editable mask controls do not travel as native effects. The base corrections are baked into the clips. For advanced tracking or color work, relink to the originals where practical and check framing, trim and color transforms. Import into a new project and verify cuts, audio and titles before reporting a native handoff.

Keep the review private. Recording preferences, preparing files and staging an edit do not authorize a live post.
