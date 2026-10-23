# Guided dashboard and first-time setup — 24 October 2026

## Scope

This implements the first UI milestone: a focused dashboard, optional first-time setup, grouped navigation, saved-work recovery links and feedback-to-practice actions. It keeps the existing branding and tools. Product analytics, the private admin dashboard, a public landing page and payments are future milestones; this change does not collect visits or claim customer traction.

## User experience

- New users see three optional setup choices: target role, preparation stage and resume preference. Exploring roles permits a blank target. Skip is persisted and does not keep an unconfirmed typed goal. Existing users can continue working without completing setup.
- Saved goals can be edited later. Cancel keeps the previous goal; it does not mark setup skipped or save unfinished changes. Failed saves retain entered choices, and loading a conflicting saved goal requires an explicit action.
- One explained next action leads the dashboard. An ongoing interview takes precedence over a pending report. Recoverable reports, role exploration, saved resume drafts, resume building and speaking practice without a resume are supported. Saved interview feedback links to an exact question review, where the existing retry workflow is available.
- A goal change does not rewrite old plans or reports. Dashboard links to roadmap generation, interview setup and elevator pitch prefill the role through an encoded URL parameter; they never start an AI request automatically. These are dashboard handoffs, not automatic rewriting of every standalone tool's defaults.
- The selected preparation resume is shown by name and actual saved time, with a link to review/change it. Plan completion is labelled as checked-off tasks, and interview scores remain labelled as AI practice estimates.
- Recent saved resume and cover-letter workspaces can be reopened directly. The dashboard displays the latest workspace of each type and up to four continuation cards; recent interview feedback comes from the latest ten sessions. A separate owner-scoped lookup finds an ongoing interview even when it falls outside that recent-history window. Full histories remain available in their own tools.
- Navigation groups tools into Prepare, Practise and Apply, with Dashboard prominent and Explore Roles discoverable. Phones use an accessible menu button that closes after selecting a destination. Desktop navigation remains visible.

## Storage and privacy

User-approved `backend/migrations/007_preparation_settings.sql` was applied through the authenticated Supabase SQL editor. The result was **Success. No rows returned**; migration proof is saved alongside this document.

The new table stores only the owner's preparation choices, a version and an updated timestamp. RLS permits authenticated users to read their own settings. Anonymous access and direct authenticated writes are revoked; the backend performs owner-scoped writes. Auth account deletion cascades into settings. Existing resumes, interviews, plans and preferences are unchanged by the migration.

Settings writes compare the expected version and owner. Identical retries reuse the saved result. Stale edits or conflicting inserts return a readable conflict. Dashboard recommendations are deterministic: loading the dashboard does not call Gemini. Its interview summaries omit raw transcripts and full feedback bodies; continuation cards omit private draft contents. There is no new analytics transmission.

## Verification

- **112 backend tests passed**, including setup validation, authentication, cross-account isolation, save replay, conflicts, skip persistence, stage-specific actions, older ongoing-session recovery, pending reports, exact-question feedback links and data minimisation.
- **93 frontend checks passed**: 41 Node checks and 52 rendered component tests. New cases cover first-time setup, save/skip/reopen, failures/conflicts, cancel without saving, existing-user access, exact-question links, zero scores, load retry, grouped navigation and role handoff without starting an interview.
- Frontend lint and the production build passed.
- [Live service checks](journey-live-2026-10-24.json) used two explicitly approved disposable accounts, real Supabase Auth/Postgres, synthetic saved work and **no AI requests**. They verified private settings, retry/conflict handling, dashboard priorities, direct table grants/RLS and deletion cascades.
- [Browser checks](journey-browser-2026-10-24.json) exercised first-time skip and reload, goal saving, resume-building recommendations, role handoff, exact-question review links, cancel, desktop and 390px phone layouts, and the grouped phone menu. No horizontal overflow was observed at phone width.
- Both marked test accounts and their synthetic records were deleted after verification. The ignored credential ledger was removed. The original account was restored without changing its goal or preparation records.

Screenshots use synthetic data: `journey-dashboard-desktop-2026-10-24.jpg`, `journey-dashboard-mobile-2026-10-24.jpg`, `journey-setup-desktop-2026-10-24.jpg`, and `journey-setup-mobile-2026-10-24.jpg`.

An existing development tab initially had stale React dependency instances during hot reload. A full browser reload resolved the invalid-hook error; the functional browser checks ran afterward. Lint, the production build and rendered component checks also passed.

## Running checks

From `backend`: `venv/Scripts/python.exe -m unittest discover -s tests`.

From `frontend`: `npm test`, `npm run lint`, and `npm run build`.

`backend/tests/live_preparation_journey.py` is an opt-in external-service script, not part of CI. It creates only run-marked synthetic accounts and cleans them in a finally block unless `--keep-browser-accounts` is explicitly selected for browser verification. Finish such a run with `--cleanup`; cleanup verifies metadata before deletion and checks cascaded records.

## Deployment and remaining work

The settings migration is live. Application changes are local checkpoint commits; no code was pushed or deployed in this milestone. Deploy frontend and backend together after pushing the reviewed changes. The live public site does not gain the new UI merely because the database migration was applied.

The next product milestone is privacy-conscious event tracking and a private analytics dashboard, followed by the student pilot. Setup choices are explicit saves; unfinished setup fields are not a cross-device draft. The dashboard is a bounded summary, not a complete activity ledger or a measure of job readiness.
