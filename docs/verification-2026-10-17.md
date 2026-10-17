# Verification — 17 October 2026

Scope: current local application, configured Supabase project, and configured Gemini provider. No new product feature was added. Fixes were limited to the requested resume interface, timestamp formatting, and an AI output-format failure discovered during verification.

## Checks completed

| Check | Result | Evidence and boundary |
| --- | --- | --- |
| Backend regression suite | PASS | 25 tests; external services mocked |
| Frontend session and timestamp tests | PASS | 10 tests |
| Frontend lint | PASS | `npm run lint` |
| Production build | PASS | `npm run build` |
| Database migration | PASS | Required columns and progress table now exist |
| Real account sign-in and refresh | PASS | Login and refresh returned HTTP 200; refresh token returned |
| Dashboard and saved-work APIs | PASS | Summary, resumes, roadmaps, plan details, completed and unfinished interviews returned HTTP 200 |
| Unauthenticated saved-work requests | PASS | Summary, resumes and roadmaps returned HTTP 401 |
| Task persistence in real database | PASS | Toggled a task, reloaded and observed completion; restored its original unchecked state |
| Resume interface | PASS | Changing selection shows the chosen details without the upload panel; Upload new opens upload; returning preserves selection; builder opens separately |
| Mobile resume layout | PASS | At 390 px, document content did not overflow horizontally; selected timestamp is repeated below the narrow selector so it remains readable |
| Saved interview interface | PASS | Existing feedback and transcript reopen; unfinished interview retrieval succeeds |
| Live provider integration | PASS | 10/10 generation endpoint checks after fixing native schema enforcement; synthetic content and in-memory database only |

## Defects found and corrected

1. Saved-resume labels included scores and internal identifiers. They now contain the saved name, date and time only. Missing names are labelled Untitled resume.
2. Viewing a saved resume also showed the large upload form. Viewing, uploading and building are now separate states. Saved built-resume summaries are also visible when reopened.
3. Existing timestamp columns are `timestamp without time zone` with `now()` defaults. The browser previously interpreted those offset-free values as local times. Formatting now treats legacy values as UTC and converts to the browser's named timezone; timestamps containing explicit offsets preserve those offsets. Missing/invalid timestamps have no fabricated replacement.
4. Live JD matching and interview evaluation returned text scores which failed strict numeric validation. All ten generation calls now send their Pydantic schemas to Gemini as native response schemas, while retaining local validation. All ten live provider checks subsequently passed.
5. Reopened interviews showed an empty role and a default interview type. They now show Saved interview rather than implying metadata which was not stored.

## Timestamp interpretation

The UTC interpretation follows [Supabase's documented database default](https://supabase.com/docs/guides/database/postgres/configuration). For example, the stored value `2026-10-15T13:50:24.512818` displays as 15 Oct 2026, 7:20 pm in India. Stored timestamps were not rewritten or replaced with the current time.

The original timezone is not encoded in these historical columns. If a database timezone was deliberately changed in the past or historical values were manually entered in another timezone, that cannot be reconstructed from these values alone. A future schema cleanup should use `timestamptz` after confirming the historical timezone convention.

## Limits of this verification

- Authenticated direct database reads succeeded and returned only rows owned by the supplied account. No other-account roadmap/interview records were available for a meaningful live cross-user negative test. Automated tests cover two-user API isolation, but a live two-account test remains required before claiming it is fully verified.
- Anonymous database policies, email-confirmation settings, and a complete PostgreSQL policy audit were not independently inspected.
- Original target role and interview type are not stored in the current interview table. Reopened sessions retain their transcripts, but this metadata cannot be restored reliably; adding explicit metadata requires a later schema update.
- Live provider checks prove the output contracts and request flows work for the synthetic examples tested. They do not establish feedback accuracy or scoring consistency across a larger evaluation set.
- Provider checks persisted generated resumes/plans/interviews only to an in-memory fixture. Existing saved resumes were not replaced.
- No remote push, production deployment, or remote CI run was performed.

## Reproduce

From `backend`:

```powershell
.\venv\Scripts\python.exe -m unittest discover -s tests -v
```

Optional live check, which uses configured Gemini credentials and consumes provider quota:

```powershell
.\venv\Scripts\python.exe tests/live_provider_smoke.py
```

From `frontend`:

```powershell
npm test
npm run lint
npm run build
```
