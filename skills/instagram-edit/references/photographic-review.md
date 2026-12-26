# Photographic review for stills and motion

Use the saved references to choose the direction. A screenshot can reveal hierarchy and relative contrast. It cannot identify an exact camera profile. Decide what must survive the edit before moving a color control.

## Build the comparison

1. Preserve the camera original. Record color profile, transfer curve, matrix, range, lens orientation, motion and whether the file is a shared or reduced copy. Normalize iPhone HDR to the chosen display once. Resolve still-image color profiles before measuring.
2. Render the same crop of the source, prior version and current treatment without type, plus the final design. If framing changes, align an extra crop for comparison. Match corresponding timecodes on movie clips.
3. Choose important samples, such as a shaded face, a white garment, near rock, mist, still water, a reflection and an inset. Specify each in displayed pixel coordinates. Mark which areas may change and which must be protected.
4. Test the smallest useful adjustment first. Judge the whole frame, then check the samples at 100 percent and at phone size. Use a previous/current switch or stills side by side. Keep proof files out of the import sequence.

## Corrections in order

| Area | Try | Rework when |
|---|---|---|
| Face in backlight | Feather a subject mask, controlling its strength by both luminance and position. Lift low mids gently, protect the darkest glasses, give back a little warmth if the skin goes gray. | A halo follows the hair, skin becomes flat, or the reflected light on pale clothing clips. |
| Ridge, clouds, snow | Compare broad luminance variation and fine texture separately. Apply moderate local contrast where the original has structure. Reduce the effect near a sharp skyline or on distant haze. | Edges acquire bright outlines, cloud texture looks dirty, or the peaks turn solid white. |
| Foliage and flowers | Keep leaf variation. Adjust the brightness and chroma of yellow-greens separately from violet and pink petals. Inspect neutral white petals. Use the camera's focus falloff. | Grass turns neon or gray, one channel clips, or petals look painted. |
| Fog and reflections | Start again from the neutral source when prior edits have a cast. Follow the reflected sky, use a restrained gradient in open water, retain ripples and the tree's dark silhouette. | The reflection takes on an unrelated hue, the canopy looks lit from within, or the haze has a hard boundary. |
| Dusk and practical lights | Let recorded highlights spread softly over nearby pixels. Limit the effect by brightness and hue. Preserve light sources, lamp housings, wet sand and deep shadows. | A ring, duplicate point, crushed silhouette or chalk-white spot appears. Use a second exposure only when requested and disclose the blend. |
| Type and layout | Fit the type to real negative space. Verify the widest swash, diacritics and emoji. Try a separate readable face for the short line. Check the full moving background. | Type touches faces, high-contrast edges or seams. Compare new type on an unchanged grade. |
| Moving image | Sample the start, one-quarter point, midpoint, three-quarter point, and end. Play through each cut and loop. Inspect the changing focus and motion of small subjects. | Masks shimmer, type disappears, or the movement crosses a caption. Reframe or change the trim before adding blur. |

For an animated panel, keep each source in a consistent working space until the layout is assembled. Subsample chroma once after combining the panels. Verify both sides of the join. Use separate exposure and color controls for distinct camera sources. Match a few corresponding moments in the Reel while preserving the edit and soundtrack.

## Repeatable checks

Use Node with FFmpeg and ffprobe installed. Put a JSON array like this in the private project. Paths are relative to that plan. Regions are left, top, width and height. Use SDR sRGB or BT.709 proofs of the same dimensions, crop and orientation.

```json
[
  {
    "shot": "lake",
    "before": "source.jpg",
    "after": "candidate.jpg",
    "regions": {"face": [360,420,60,58], "white fabric": [340,820,80,100]}
  }
]
```

For videos add a numeric `seconds` field for a matched timestamp, or separate `beforeSeconds` and `afterSeconds` fields for changed trims. Use several entries for a moving subject. Choose the same physical detail in both views.

```sh
node scripts/compare-regions.mjs /path/to/project/plan.json > /path/to/project/report.json
```

The tool decodes locally. It reports 8-bit display luma, 5th and 95th percentiles, standard deviation, average RGB channels, average channel range, mean adjacent luma change, near-black and near-white percentages, and mean absolute RGB change. Channel range is a simple chroma proxy. Adjacent change responds to noise as well as detail. The results support visual judgment. They are neither exposure stops nor a universal quality score.

Check protected regions away from text and JPEG block boundaries. A large difference in a fixed inset warrants checking crop, color management, compositing order and grain. Recheck on the final decoded export. Zero change inside a sample supports only that sample. Document which comparisons, native previews and sound checks you could actually perform.
