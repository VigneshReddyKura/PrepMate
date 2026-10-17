# Account deletion verification — 17 October 2026

Status: migration 003 prepared and tested inside a rolled-back transaction. Permanent application requires approval. No existing account was deleted.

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
- The complete test ended with ROLLBACK, including the migration, generated identities, and temporary tables. A separate read-only query checks committed constraints remain unchanged and no deletion-test identities remain.
- 25/25 existing backend unit tests passed. There are no frontend changes.

[Machine-readable rollback results](account-deletion-rollback-2026-10-17.json).

The SQL editor's database role cannot impersonate `supabase_auth_admin`; its attempted SET ROLE was rejected and that test transaction was rolled back. The completed rollback test therefore verifies PostgreSQL constraint behavior using the editor's postgres role. After approval and permanent application, run the prepared Auth Admin API check to verify the actual dashboard deletion path. That live check has not yet been executed.

An initial editor input attempt appended to an existing query and failed SQL parsing before execution. The complete query was then replaced using Monaco's select-all/paste and tested successfully. No partial migration was committed by these attempts.

## Reproduce

From `backend`, generate the rollback-only query:

```powershell
.\venv\Scripts\python.exe tests/build_account_deletion_check.py --output ../docs/account-deletion-check.sql
```

Run the **entire** generated query together in Supabase SQL Editor, never a selected fragment. Temporary fixture tables are session-local and intentionally have no client-facing grants. The editor's generic destructive-operation warning is expected because the query replaces foreign-key constraints and deletes synthetic fixtures; the final ROLLBACK undoes everything.

After approval, apply `backend/migrations/003_account_deletion.sql` in full. Then run:

```powershell
.\venv\Scripts\python.exe tests/live_account_deletion_check.py --run
```

This creates two temporary users via Auth Admin, sends no emails, deletes them through Auth Admin, checks cascades and the second account's complete records, and restricts fallback cleanup to UUIDs created during that run. It never selects a pre-existing identity for deletion. No target account from the reported screenshot is deleted by these checks.
