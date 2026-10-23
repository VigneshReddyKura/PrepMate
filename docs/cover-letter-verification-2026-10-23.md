# Cover letter workspace — verification, 23 October 2026

## Delivered flow

The old page generated one disposable text response from the latest resume. The new workspace creates a private application before AI work, using an explicitly selected saved resume, company and role. The job description and “Why does this company interest you?” are optional. Tone and length have simple defaults and expandable controls. The setup form is recovered locally if the tab is refreshed before creation.

The application keeps a snapshot of saved skills, projects, experience and education (up to 60 source facts). Later resume edits/deletion cannot silently change the evidence behind a historical letter. Application context is fixed; a new company, role, resume or motivation uses a new application. The signature is editable and included in version restore.

When a job description is supplied, AI maps up to eight requirements to existing source fact IDs. Requirement quotations are anchored to actual contiguous words in the supplied job description; unknown fact IDs and invented quotations are rejected. Gaps are visible as missing evidence in the extracted saved details, rather than claims that the candidate is qualified or unqualified. Without a job description, resume-only generation is supported and requirement coverage is explicitly unavailable.

Users select the examples to highlight. Generated paragraphs cite selected fact IDs, addressed requirement IDs and whether the user-supplied motivation was used. Each paragraph explains its purpose and exposes its references. Unsupported numerical claims and unestablished graduation claims are rejected by local checks. Prompts distinguish job requirements from candidate evidence and prohibit invented company research, metrics, experience and academic claims. Referencing a valid fact ID is provenance, not proof that every sentence is semantically correct; human review remains necessary.

## Editing, suggestions and recovery

- Paragraphs are editable, with immediate account/application-scoped recovery drafts in localStorage. Status distinguishes locally kept edits from server-saved work, and browser-storage failure produces an honest warning. Saving is explicit; save before switching devices. New versions are not created for every keystroke.
- Manual edits mark the paragraph's generated source notes as needing review. Users may explicitly record that they checked the current text. Editing again invalidates that acknowledgement. Edited text is excluded from automatic requirement coverage even after self-review, because its semantic coverage has not been recomputed.
- Save creates a version of the changed text while preserving the previous saved draft. Up to 100 versions are kept; reaching the limit fails without deleting history. Restore saves the current version before bringing an earlier version back.
- “Specific opening”, “Shorten”, “Use a project example” and “More natural” create a proposal for one paragraph. Regenerating an existing letter creates an alternative proposal. Neither replaces current work until the user applies it. A content fingerprint rejects suggestions based on an older, changed draft. The newest 30 proposals are kept separately from version history.
- A pending AI operation is saved before provider work. Its UUID and payload fingerprint allow safe retry; cancellation clears the pending operation and version checks prevent a late provider response from overwriting newer work. Duplicate successful requests reuse saved results. Requests are synchronous; there is no background job queue or cross-process provider-computation deduplication.
- Conflicts preserve local edits and show the saved draft for comparison. A changed paragraph structure does not delete the local recovery copy; users can download it before explicitly continuing with the saved letter. Unknown successful save responses are reconciled by reading durable state rather than blindly repeating a mutation.
- Copy and text download use current editor content, including unsaved edits and the signature. Clipboard errors do not claim success. The application does not send applications or emails and does not create PDF/DOCX exports.

## Writing review

The checklist reports the word count and selected target range, company/role presence, bracketed placeholders, listed stock phrases, repeated long sentences, edited paragraphs awaiting source review, missing evidence, and requirements not verified in the current draft. Stale checks are hidden until edits are saved. There is no hiring/ATS probability or arbitrary quality score.

Generation may use one additional bounded call to correct failed source validation or improve length/stock openings. It never loops indefinitely, and optional polish cannot replace a validated draft with an invalid revision. The initial real test produced a 122-word draft with a stock opening; the checklist exposed both. Browser testing of a later alternative showed a more specific opening and 149 words. The final live run produced three paragraphs and 121 words, still below the selected 250–300-word guidance. Length remains a visible coaching target, not a guaranteed generation constraint; a shorter truthful draft is not padded with invented achievements. Automated polishing does not guarantee ideal writing or fully verified claims.

## Database and access

The user explicitly approved `backend/migrations/005_cover_letters.sql`, and it was applied successfully through the configured project's SQL editor. [Migration proof](cover-letter-migration-2026-10-23.jpg).

The migration creates only `cover_letters`: UUID, authenticated owner, optional resume reference, one atomic JSON document, optimistic version, and real creation/update timestamps. RLS permits authenticated users to SELECT only their own letters. Anonymous privileges are revoked; authenticated clients cannot insert/update/delete. The backend service writes after explicit owner/resume-owner validation. Auth account deletion cascades into letters; deleting a referenced resume sets its ID to null while the historical source snapshot remains private in the letter. Existing tables and records are unchanged.

New workspace endpoints list/create/read/edit applications, run/cancel AI actions, apply proposals and restore versions under `/cover-letters`. The original `/generate-cover-letter` endpoint remains as a legacy stateless compatibility endpoint; the new page uses the saved-workspace API.

## Completed verification

- **88 backend tests passed**, including existing auth, resume, roadmap, interview and communication regressions. New cover letter cases exercise selected-resume ownership, immutable source snapshots, creation idempotency, all-route ownership/auth checks, grounded requirement quotes, missing evidence, resume-only generation, pending-action recovery/cancel, first-generation versioning, proposal isolation/apply, restoration, source review, request ID mismatch, stale versions/proposals, numerical claims, graduation assumptions, signature restoration, local schema bounds and bounded polish selection.
- **66 frontend checks passed**: 38 Node checks and 28 rendered-page tests. Cover letter checks use the actual page to exercise personalization and chosen-resume submission, evidence selection, refresh recovery, saved edits and old versions, explicit proposal apply, restoration, failed action retry/cancel, lost successful response recovery, concurrent-save conflict choices, changed-structure draft preservation, clipboard failure, and blocked local storage. Existing interview and communication tests remain passing. Lint and production build passed.
- **32 final live Auth/Postgres/Gemini checks passed**, covering persisted context/motivation, real evidence mapping and generation, citation constraints, pending timeout recovery, idempotency, saved edits, source review, actual rewrite/apply/restore, history, owner isolation, anonymous denial, own direct reads and rejection of direct client writes. [Results](cover-letter-live-2026-10-23.json). Both final-run test accounts and their records were removed; the temporary credential ledger is gone.
- **Real browser verification completed** using a separate marker-tagged synthetic account. Saved work reopened, unsaved edits survived refresh, save created history, an actual alternative was reviewed/applied, factual edits required review, and current copy/download contents were checked. A new application preserved selected resume/motivation after reload. Editor and application form had no horizontal overflow at a requested 390×844 viewport (document width and scroll width 385 CSS pixels after the scrollbar). The viewport was reset, the test account was removed and the original demo login restored. [Browser report](cover-letter-browser-2026-10-23.json).
- Screenshots contain synthetic data: [desktop](cover-letter-desktop-2026-10-23.jpg), [paragraph sources](cover-letter-sources-desktop-2026-10-23.jpg), [mobile editor](cover-letter-mobile-2026-10-23.jpg). No production-user letter was generated or edited for testing.

## Defects found during verification

Gemini rejected the initial large bounded evidence-ID arrays with HTTP 400. The cover letter wrapper now sends native JSON Schema without large array maxima, while keeping all strict array limits in local Pydantic validation. Other feature schemas retain their existing generation paths.

Rendered-page tests exposed ambiguous labels on paragraph containers and missing spacing in evidence labels; both were corrected. Recovery testing also caught a mismatched-paragraph-structure draft being removed too early; it is now retained until an explicit choice. Browser review exposed the stock opening, short output and an unsupported graduation assumption. A bounded polish pass, explicit prompt clarification and a graduation-source guard were added; length limitations remain visible rather than being hidden.

## Reproduce

```powershell
cd backend
.\venv\Scripts\python.exe -m unittest discover -s tests -v
cd ../frontend
npm test
npm run lint
npm run build
```

Optional live workflow (uses provider quota and creates/removes only its marker-tagged synthetic identities):

```powershell
cd backend
.\venv\Scripts\python.exe -u tests/live_cover_letters.py --run
```

For browser follow-up, `--keep-browser-account` retains the first synthetic identity in the ignored `.test-audio/cover-letter-accounts.json` ledger. Finish with `--cleanup`, which verifies its marker before deletion and removes the ledger. Do not start another retained-account run before cleanup. Screenshots are verification artifacts, not fixtures used by production generation.
