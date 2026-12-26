---
name: instagram-learn
description: Review Instagram Insights for single photos, carousels and Reels against comparable account performance. Use for post-performance reviews, audience-local posting windows and the next creative experiment.
---

# Instagram learning

## Shared brief and handoff

Keep one [content brief](assets/content-brief.md) across stages. Reuse decisions already made. Ask for missing context only when it affects this stage. Use the user’s actual goals and account evidence. Leave unknowns explicit and avoid inferring a niche from one post.

Suggested states are idea → researched → selected → edit-ready → edited → publish-ready → published → reviewed. Advance only when the corresponding output exists.

Check available connectors before UI automation. Use authorized Insights, exports or screenshots. Record collection time and elapsed time since publication. Collect 24-hour and 7-day snapshots when requested or during an authorized review. Leave scheduling, posting and recurring collection to separately authorized actions.

Keep Insights, observations, reports, footage, credentials and personal production files in private working storage, outside skill-source commits. Use stable account and post aliases when handles and links are unnecessary.

## Choose one outcome before comparing

Follow the brief. Choose a primary outcome and a quality or effort guardrail before inspecting the results. These examples are starting points for different goals.

| Format | Outcome to compare | One change to test | Guardrail |
| --- | --- | --- | --- |
| Single photo | Likes per reach for immediate response, or comments per reach for conversation | Change the crop to make the subject easier to spot | Check the quality of replies and preserve the subject’s framing |
| Carousel | Saves per reach for reference value, or sends per reach for sharing | Move the most useful detail to slide two | Hold slide count and topic steady. Check that the cover still represents the sequence |
| Reel | Sends or shares per reach for sharing, or average watch seconds divided by duration for attention | Open on the action and compare similar-length cuts | Check retention or skips where available and keep the editing time within budget |

Use reach itself for a reach goal. Capture non-follower distribution, profile activity, attributable follows, production effort and qualitative feedback when available. Keep those observations in the brief. A mixed photo/video carousel counts as one carousel. Avoid inferring slide-level drop-off from aggregate results.

## Compare posting windows locally

Run [compare-engagement.mjs](scripts/compare-engagement.mjs) from this skill directory with Node 20 or newer. It reads a local JSON file or standard input and prints JSON. It makes no network requests and performs no account actions.

```sh
node scripts/compare-engagement.mjs /path/to/private/observations.json
node scripts/compare-engagement.mjs - < /path/to/private/observations.json
```

This synthetic example has one post per format. It illustrates the schema and cannot establish a timing preference.

```json
{
  "timezone": "America/Chicago",
  "observations": [
    {
      "account": "studio", "id": "p1", "cohort": "paper studies",
      "format": "photo", "distribution": "organic",
      "postedAt": "2026-01-08T09:15:00-06:00", "collectedAt": "2026-01-09T09:15:00-06:00",
      "reach": 500, "likes": 30, "comments": 4
    },
    {
      "account": "studio", "id": "p2", "cohort": "five-step guides",
      "format": "carousel", "distribution": "organic",
      "postedAt": "2026-01-12T17:00:00Z", "collectedAt": "2026-01-19T17:00:00Z",
      "reach": 800, "saves": 24, "sends": 8
    },
    {
      "account": "studio", "id": "p3", "cohort": "short demonstrations",
      "format": "reel", "distribution": "organic",
      "postedAt": "2026-01-20T18:30:00-06:00", "collectedAt": "2026-01-21T18:30:00-06:00",
      "reach": 1000, "views": 1400, "shares": 12, "durationSeconds": 12, "averageWatchSeconds": 8
    }
  ]
}
```

- Use the audience’s IANA `timezone`. If audience geography is unknown, skip local timing claims. For multiple relevant regions run separate reports on the same input and label each timezone. The reports reuse the same posts.
- Each observation needs nonempty strings for `account`, `id`, `cohort` and `format` (`photo`, `carousel` or `reel`). Define cohorts around similar topics, audience size and duration or slide count. Record `distribution` for organic, boosted or collaborative posts. Omitted distribution is grouped as `unknown`.
- Use ISO timestamps with a numeric offset or `Z` for `postedAt` and `collectedAt`. Reuse the same ID and metadata for each snapshot of a post. Supply cumulative counts as nonnegative integers. All metrics are optional. Use `null` or omit unavailable fields. Only enter zero for an observed zero.
- The helper uses `reach`, `views`, `likes`, `comments`, `shares`, `sends` and `saves`. For Reels, supply positive `durationSeconds` and nonnegative `averageWatchSeconds` when available. Preserve the platform’s definitions. Keep shares and sends separate because they may overlap.

## Read the evidence

1. Check the counts of retained, duplicate and out-of-window snapshots. The helper keeps the nearest snapshot per account and post for **24 ± 2 hours** and **168 ± 12 hours** independently. Earlier captures win ties. A post can appear once in each age group. Never add cumulative snapshots together.
2. Read each `comparisons` entry separately by account, format, cohort, distribution and target age. Its `baseline` includes all eligible posts in that group. The `windows` use the audience-local publication weekday and three-hour blocks starting at midnight. The end time is exclusive.
3. Report the metric’s own `n` and median. Rates are medians of individual post counts divided by positive reach. A value of 0.03 means three actions per 100 accounts reached. Views may include repeat plays. Never substitute views for reach. The Reel watch-duration ratio can exceed one and cannot establish completion.
4. Check `metricsWithRepeatedWindows` for the chosen outcome. It lists metrics with at least five measured posts in each of two or more windows. This is a descriptive screening rule. It carries no statistical guarantee. If the outcome is absent, report insufficient evidence and avoid ranking times. Even with repeated windows, describe observed differences and check for topic, audience or promotion effects.

## Next experiment

Finish with what to keep, what to change and one test. If timing is the question, alternate two plausible local windows across comparable new posts. Keep the format, editorial approach and distribution consistent. Compare the same metric at the same age and check the guardrail. Avoid duplicate spam. If opening retention is weak, test the opening separately before attributing the result to music or timing.

Feed validated preferences and repeated patterns into the next brief. Change durable skill rules only with repeated evidence or explicit user preferences. Carry the updated brief and concrete outputs to `$instagram-research` when requested and available. This skill also works independently.
