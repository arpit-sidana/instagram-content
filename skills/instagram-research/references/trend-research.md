# Trend discovery and evidence

## Research scope

Default themes: lifestyle, cars, coffee, travel, product management, tech. Allow multiple themes per example and user-defined additions. Default discovery window: past 7 days; include 30-day context to distinguish a resurgence from an old popular post. Use actual current time, never a hardcoded skill-update date. Expand a sparse window explicitly instead of silently labeling old material current.

Treat each theme × requested geography/cohort as a research segment. Maintain a creator watchlist with handle, theme, evidence-backed location, self-described identity where volunteered, language, source URL, last checked time, and user relevance. Include small, medium, and larger creators; do not let a few celebrity accounts define a niche. Collect from the watchlist plus fresh discovery and deduplicate reposts. Record search terms, discovery surface, attempted segments, checked/retained counts, and access gaps. A personalized feed is a sample, not population coverage.

## Source order

1. Inspect the actual Instagram/Edits surfaces available to the intended account: trending audio, audio pages, inspiration, templates, saved collections, search and creator profiles. Feature availability varies; observe current controls rather than assume a menu exists.
2. Collect recent examples from the watchlist and search by theme, scene, format, city, language and creator self-description. Preserve the original media link. Web search snippets are discovery leads; label them unverified until the post is inspected.
3. Use the user's authorized Insights for their own audience/retention/saves/shares and posting-time experiments. Do not present these as competitor analytics.
4. Use third-party tools or trend reports only with named provider, collection date, platform, coverage and metric definitions. Check live product capabilities before recommending or buying a provider. TikTok signals can inspire Instagram research but remain TikTok evidence.

The documented Instagram professional-account API is not a comprehensive public trend feed. Inspect current endpoint scopes before using an API; consumer-account coverage, third-party insights, audio popularity, fonts, filters and geographic coverage must not be assumed. No Instagram/Edits connector is established merely by installing this skill. Ask for access only if it blocks a meaningful next step; continue public research where possible.

## Geographic and creator filters

Store these independently with an evidence URL/note for each:
- Creator base: self-reported country/city or explicit profile location, with observation date.
- Creator identity: voluntary public self-description or user-provided curated label, such as Indian or Indian diaspora. Never infer nationality/ethnicity from face, name, accent, or language.
- Content location: explicit tagged location or clear caption disclosure; a landmark can support filming context but not upload origin.
- Upload country: only when a reliable source explicitly exposes where it was posted from. Otherwise unknown.
- Audience country: authorized account Insights or a clearly labeled third-party estimate, never inferred from creator base.
- Content language and intended market: separately classified; label interpretation.

US-based Indian creators is the intersection of creator base US and self-described Indian identity. US-themed travel footage is a different filter. General means no geographic restriction, not verified global reach. Unknowns remain selectable and do not enter a verified cohort.

## Creative dimensions

For each inspected post, capture audio exact version/ID and offset, hook mechanism, story structure, shot scale and movement, duration, cut rhythm, transition, caption typography, text placement/animation, grade/filter/effect, and payoff. For typography distinguish verified font name from a descriptive look (e.g. condensed uppercase sans serif). Do not name an exact font or filter by visual guess; record a reproducible approximation and label it. Separate color grade, native filter, video effect and transition.

For audio, preserve usage-count snapshots and account-specific availability; audio pages with the same song title may have different IDs/versions. Record mood, beat changes, lyrical meaning, rights/availability and a fallback. Do not rip commercial recordings. For stories record observed time and expiry if known; expired stories remain historical observations with an unavailable link, not current accessible examples.

## Trend claims and calculations

Store observations append-only with observed_at, source URL, displayed count, rounding/approximation, and measurement definition. Preserve nulls; hidden or inaccessible counts are not zero. Never invent shares, saves, reach or watch time for others.

- High views: a descriptive count at a timestamp, not evidence of current growth.
- Measured view velocity: (views_later - views_earlier) / elapsed hours for the same media and comparable count definition. Require two snapshots; account for rounding and corrections. Negative deltas are corrections, not negative distribution.
- Audio adoption velocity: (uses_later - uses_earlier) / elapsed days for the same audio ID. One snapshot cannot establish rising use.
- Creator-relative outperformance: views divided by the median of recent comparable creator posts at matched post age, with baseline sample size and eligibility. If matched-age snapshots are absent, either omit or label the comparison age-unadjusted; do not call it causal lift.
- Style adoption: distinct observed creators/examples using a pattern in a specified sample/window. A count is not platform market share. A trend claim needs repeated independent examples; one example is an inspiration candidate.

Use transparent labels: inspiration candidate, repeatedly observed, platform-labeled trending, measured rising, historical, stale, unverified. These may coexist. Do not invent a virality probability or a universal score. Rank by user-selected measured fields, freshness and creative fit with an explained rationale. Correlation does not show that an audio/font/filter caused success.

For posting time, use the user's account activity and comparable outcomes. A competitor's posting timestamp alone cannot establish the user's best time. Express hypotheses in an IANA timezone.

## Source anchors

Verified for skill refinement on 2026-12-02; recheck functionality during execution:
- Meta Edits saved reels/audio, inspiration and native templates: https://about.fb.com/news/2026/04/one-year-of-edits-built-for-and-with-creators/
- Instagram trending audio/topics and audio-use counts: https://about.fb.com/news/2023/04/instagram-reels-trending-audio-and-gifts-updates/
- Meta's Instagram API collection and account/scope limitations: https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api
