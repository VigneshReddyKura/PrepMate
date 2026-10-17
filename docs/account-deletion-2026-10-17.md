# Account deletion verification — 17 October 2026

Status: migration 003 tested inside a rolled-back transaction, then permanently applied under the user's instruction to carry out the account-deletion fix. The live Auth Admin API check passed afterward. No existing account was deleted.

## Cause and change

The configured database has `profiles.id -> auth.users.id`, and resumes, roadmaps and interviews reference `profiles.id`. All four ownership foreign keys currently use NO ACTION. Even a lone profile blocks deleting the Auth user. Migration 003 changes those four relationships to ON DELETE CASCADE. Existing task-progress cascades already remove progress when its user or roadmap is removed.

Applying the migration changes constraints only; it does not delete rows. Future account deletion will remove the owned profile, resumes, plans, interviews and task progress. It preserves table grants and row-level security. It is transactional, checks the expected ownership constraints, limits lock acquisition to five seconds, and was exercised twice in one transaction to verify rerun behavior.

The separate `roadmaps.resume_id -> resumes.id` foreign key remains NO ACTION. This avoids deleting another user's plan if a malformed cross-owner resume link exists. Such a link will instead block deletion atomically and require repair. Individual resume deletion with a linked plan retains its previous behavior. Storage objects are outside this migration; the earlier audit found no buckets.

## Completed checks

- 18/18 PostgreSQL assertions passed with two synthetic accounts, each containing a profile, resume, linked roadmap, interview, and completed task.
- Removing the first synthetic Auth user removed all five types of owned application records.
- Every row of the second account was unchanged, including saved task progress.
- A deliberately malformed cross-owner resume link blocked deletion atomically; both identities survived the attempted deletion. The fixture link was repaired before the normal cascade check.
- After deleting both fixtures, fingerprints of every original row in Auth users and the five app tables matched their transaction baselines. Fingerprints and original row contents were kept inside the database and were not exported.
- The complete preliminary test ended with ROLLBACK, including the migration, generated identities, and temporary tables. A separate [read-only metadata check](account-deletion-before-2026-10-17.json) confirmed the original constraints remained unchanged and no deletion-test identities remained before permanent application.
- 25/25 existing backend unit tests passed. There are no frontend changes.

[Machine-readable rollback results](account-deletion-rollback-2026-10-17.json).

The SQL editor's database role cannot impersonate `supabase_auth_admin`; its attempted SET ROLE was rejected and that test transaction was rolled back. The completed rollback test therefore verifies PostgreSQL constraint behavior using the editor's postgres role. After permanent application, the separate live check verified the actual Auth Admin API path: **13/13 passed**, with both test users removed. [Live results](account-deletion-live-2026-10-17.json).

The live test created two disposable users, each with records in all five application tables. It deleted the first through Auth Admin, confirmed the Auth identity was absent and all five record types were gone, compared the second account's complete rows against its baseline, and then deleted the second through Auth Admin. Fallback cleanup completed successfully; a separate SQL check found zero remaining deletion-test identities and [confirmed the committed cascades](account-deletion-after-2026-10-17.json). It did not delete the account from the user's screenshot.

A fresh [security metadata comparison](account-deletion-security-2026-10-17.json) matched the previous audit in all seven sections: timezone, table RLS flags, policies, grants, application role flags, public views, and public functions. No security permissions were changed.

An initial editor input attempt appended to an existing query and failed SQL parsing before execution. The complete query was then replaced using Monaco's select-all/paste and tested successfully. No partial migration was committed by these attempts.

## Reproduce

From `backend`, generate the rollback-only query:

```powershell
.\venv\Scripts\python.exe tests/build_account_deletion_check.py --output ../docs/account-deletion-check.sql
```

Run the **entire** generated query together in Supabase SQL Editor, never a selected fragment. Temporary fixture tables are session-local and intentionally have no client-facing grants. The editor's generic destructive-operation warning is expected because the query replaces foreign-key constraints and deletes synthetic fixtures; the final ROLLBACK undoes everything.

On a new database, apply `backend/migrations/003_account_deletion.sql` in full after the first two migrations, with authorization for the changed deletion behavior. The configured project already has it applied. To repeat the opt-in live check, run:

```powershell
.\venv\Scripts\python.exe tests/live_account_deletion_check.py --run
```

This creates two temporary users via Auth Admin, sends no emails, deletes them through Auth Admin, checks cascades and the second account's complete records, and restricts fallback cleanup to UUIDs created during that run. It never selects a pre-existing identity for deletion. No target account from the reported screenshot is deleted by these checks.
