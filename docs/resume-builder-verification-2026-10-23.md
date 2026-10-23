# Resume builder — 23 October 2026

## Delivered workflow

The old page-memory chat is replaced in the UI by `/resume/build`. Users create a private draft or make an editable copy of a saved resume. Forms collect a target role, contact details and links, an optional profile, skills, projects, optional experience, education, dates, factual notes and multiline bullets. The document preview updates immediately. Factual notes are never included in the public resume text or printed document.

Edits are written immediately to device storage under an account/draft-specific key. **Save draft** explicitly syncs them to Supabase. The page distinguishes saved, device-only and unavailable-recovery states. Reloading a changed server version retains local work and offers an explicit choice and a JSON backup. It does not silently overwrite either version. A before-unload warning protects unfinished edits; leaving through application navigation is covered by local recovery. Device recovery requires working localStorage and is not a cross-device save.

The latest 30 distinct saved versions can be restored. Restoring requires saving current edits first, and never changes an already published resume. Duplicate save request IDs reuse the existing result; changed request payloads and stale versions are rejected. Updates compare both owner and version in the database. Creation uses a caller-generated UUID, so retrying a lost creation response reopens the same draft.

## AI and evidence

Users save a project's or experience entry's factual notes, then ask for better bullets. Only that entry's notes/metadata and the target role are supplied to Gemini; contact details and the rest of the resume are excluded. The notes are divided into numbered facts. AI returns wording, supporting fact IDs, explanations and a question about missing information. The server supplies the actual source quotes from those IDs and rejects unknown references or numbers absent from the cited facts. One bounded corrective retry is allowed. Provider errors or invalid suggestions leave the existing draft intact.

The initial free-text quotation approach failed real-provider checks because the provider could paraphrase the source quotation. It was replaced with source IDs. The final design was exercised successfully through the actual browser, producing three bullets with exact server-supplied quotes, explanations and a follow-up question. Applying the proposal changes only the local editor until Save draft. Proposals from another content state are disabled. A before/after panel remains available for review.

Quotes and number checks do **not** prove semantic correctness, ownership of achievements, or the truth of the user's facts. Users must review the meaning of every claim; there is no invented hiring/ATS score or guarantee. The preview and printed document use the user's reviewed wording, not the private notes.

## Preparation selection

**Use for preparation** requires saved, complete details and an explicit accuracy checkbox. It publishes an immutable snapshot to the existing `resumes` table, with all public sections in `raw_text` and compatible project/experience/education fields in `parsed_data`. It also preserves the structured builder content for future editing. A content-derived UUID prevents duplicate snapshots when publication is retried.

Internal builder content (including private notes) is excluded from downstream preparation prompts while remaining available when editing a copy. The private `resume_preferences` record selects the resume for new roadmaps, pitches, JD matching, interviews, the legacy cover-letter route and the dashboard. Without a preference, those tools fall back to the newest saved resume. Both the preference and the referenced resume are owner-filtered. The cover-letter workspace retains its explicit per-application resume choice. Existing plans, interviews and letters retain their previous context.

The saved-resume page opens the chosen preparation resume on return. Browsing another version does not change the preference. A newly uploaded resume opens for review without silently replacing the preference. **Edit a copy** makes a separate draft; it does not edit the source resume.

## Export

Download text exports the current working content, including edits not yet synced. The actual downloaded file was inspected in the browser check: it contained the applied bullets and excluded private notes.

**Print / Save as PDF** opens the browser's print dialog. This is browser PDF output, not a server-generated PDF download. The print stylesheet hides the editor/navigation with `display: none` and renders a separate document in normal flow, with A4 margins, selectable text, safe HTTP(S) links and headings kept with following content. Long documents are allowed to span pages. Disabling browser-generated headers/footers may improve the result. Native print-dialog automation and a saved PDF file were not available in this verification environment; final PDF pagination should be checked in the user's normal browser. No PDF was claimed as generated by the automated checks.

## Database and access

User-approved `backend/migrations/006_resume_builder.sql` was applied through the authenticated Supabase SQL editor and returned **Success. No rows returned**. It adds:

- `resume_builders`: private JSON drafts, optimistic version and real server timestamps.
- `resume_preferences`: owner-specific preparation choice.

Both use RLS with owner-only authenticated SELECT, no anonymous privileges, and backend-only writes. Auth account deletion cascades into both. Existing resume rows are unchanged by the migration. The backend service key can bypass RLS, so explicit ownership checks remain essential.

## Verification

- Backend regression suite: 102 tests, including ownership, save replay, conflicts, immutable publication, imports, source IDs, unsupported numbers, bounded repair and preference use in generated pitches.
- Frontend checks: 83 checks: 41 Node helper checks plus 42 rendered component checks for recovery, lost responses, failed saves, explicit conflict resolution, AI preview/apply, stale proposals, fact review, versions, private-note exclusion, print invocation, safe links, unavailable device storage, preparation selection and uploaded-resume review.
- Lint and production build are checked separately.
- [Live service results](resume-builder-live-2026-10-23.json): 31 real Auth/Postgres/Gemini/cleanup cases. The full run preceded the source-ID refinement; final source-ID generation was additionally verified in the browser.
- [Browser results](resume-builder-browser-2026-10-23.json): desktop and 390px mobile workflow, device recovery, full reload, review/publication, final real AI output, explicit application, actual text download, restore, preference persistence and original-account restoration. No horizontal overflow was observed at mobile width.

Temporary identities use a run-specific metadata marker and an ignored credential ledger. Cleanup verifies that marker before deleting an identity, checks deletion cascades, and removes the ledger. No existing user's resumes or preferences were modified during verification. A transient saved-resume loading failure recovered through the visible Retry control.

Run offline checks from `backend` with `venv/Scripts/python.exe -m unittest discover -s tests`; from `frontend` run `npm test`, `npm run lint`, and `npm run build`. `backend/tests/live_resume_builder.py` is an opt-in external-service check, never part of ordinary CI. It creates disposable marked accounts and removes them in a finally block; `--keep-browser-account` retains them for UI verification and requires a subsequent `--cleanup`.

## Practical limits

Explicit cloud saves are intentional. There is no background job queue, multi-device text merge, DOCX export, external link availability check, or multilingual semantic fact verifier. AI latency and availability depend on the provider; failures are retryable and the source draft remains available. An older browser that does not support the print stylesheet selectors needs manual print verification. Legacy builder endpoints remain for compatibility, but the new UI does not use their unsaved chat workflow.
