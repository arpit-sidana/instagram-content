---
name: instagram-publish
description: Prepare, schedule, or publish an Instagram post with the exact asset, cover, caption, audio, account, and time. Use for publishing workflows; execute posting only within specific user authorization or an established mandate.
---

# Instagram publishing

## Shared brief and handoff

Preserve one content brief across stages. Reuse decisions already made; ask for missing context only when it affects this stage. Use the user’s actual creative goals and account evidence, without inferring a niche from unrelated work or a single reel. Distinguish audience timezone from the user’s current timezone.

Use [content-brief.md](assets/content-brief.md) as the working template. Preserve unknowns explicitly. Suggested states: idea → researched → selected → edit-ready → edited → publish-ready → published → reviewed. Advance only when the corresponding output exists.

Use available connectors before UI automation. Check actual capabilities before promising app control or account access. Keep source footage, downloaded music, credentials, Insights, and personal production artifacts out of skill-source commits unless requested.

# Publishing

Prepare a concrete package: exact video/version, cover/crop, caption, relevant hashtags if useful, audio/offset, accessibility text or captions, intended account, destination, tags/collaborators, and local date/time with IANA timezone. Do not add location or tag people speculatively.

Check the final rendered artifact and preview. Verify current account eligibility, platform constraints, music availability/rights, and scheduler capabilities through the actual app or official documentation. Do not assume an API can reproduce in-app licensed audio or collaborator features. Use a draft/manual handoff if the required feature is unsupported.

Publish or schedule only within the user's specific authorization or established mandate. If authorization is missing, present the completed package and request approval for that exact action. This skill's creation is not an ongoing posting mandate.

Before submission, check the brief and account for an existing scheduled/published copy. If submission times out or returns an ambiguous result, inspect the account/scheduler before retrying; stop if duplication cannot be ruled out. Never retry blindly.

Verify a published permalink/post ID or a scheduled item with account, asset, and time. Record the receipt and state. Distinguish drafted, scheduled, submitted, and published. If access is blocked, name the exact remaining manual step. Comments, DMs, paid promotion, and engagement campaigns require their own user instruction.

## Next stage

Carry the updated brief and concrete outputs to `$instagram-learn` when requested and available. Each skill also works independently; do not assume sibling skills are installed.
