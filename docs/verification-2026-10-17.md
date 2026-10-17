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
| Live two-account isolation | PASS | Two disposable accounts exercised own reads and task updates, cross-account API reads/mutations, list/dashboard isolation, and direct database access |
| Anonymous database access | PASS | Known synthetic rows in all five application tables could not be read, updated, or deleted; forged owner inserts into resumes, roadmaps, interviews and task progress were rejected |
| Cross-account database writes | PASS | Foreign row reads, updates and deletes were blocked in both directions across all five tables; forged owner inserts into four tables were rejected |
| Test fixture cleanup | PASS | Both temporary accounts removed; independent follow-up found three original accounts, no audit accounts, and no audit resume/profile fixtures |
| Email confirmation | FAIL | Auth settings report `mailer_autoconfirm: true`; new email signups are implicitly confirmed |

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

- The live security run completed 99 checks: 98 passed and email confirmation failed. [Machine-readable results](security-verification-2026-10-17.json) include every case. The first harness attempt stopped on a dashboard response-shape mismatch and cleaned up its fixtures; the corrected complete run is the recorded result.
- The direct database checks use the publishable key and real anonymous/authenticated roles, not a privileged service role. The service key is used only for setting up and removing synthetic fixtures. These behavioral checks cover the five application's REST tables, but do not substitute for inspecting SQL policy definitions, grants, functions, views, storage, and every exposed schema.
- Email confirmation must be enabled in Supabase's Email provider settings. The available backend keys can read the setting but do not grant dashboard configuration access. A dashboard sign-in is required to change it and inspect SQL policy definitions. [Supabase configuration documentation](https://supabase.com/docs/guides/auth/general-configuration).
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

Optional live access check, which explicitly creates and then removes two test users and their synthetic records:

```powershell
.\venv\Scripts\python.exe tests/live_security_check.py --run
```

This needs `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and the local API. It sends no emails, keeps random test credentials in memory, and limits cleanup to users created by that invocation. A nonzero exit code is expected while email auto-confirmation is enabled.

From `frontend`:

```powershell
npm test
npm run lint
npm run build
```
