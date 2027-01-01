# PrepMate

See [Phase 1 release notes](docs/phase1.md) for quick practice, updated scoring, verification, retention and deployment settings. Earlier pilot notes describe the prior release.

A resume-centred placement preparation platform built with React, FastAPI, Supabase/PostgreSQL, and Gemini. Students can analyse or build a resume, generate a preparation plan, track its tasks, practise interviews, and return to saved work.

The pilot release adds a simpler dashboard, public landing/privacy pages, password
recovery, saved target jobs with source-linked practice, user feedback, an owner-only
analytics console and atomic AI allowances. See [pilot release and deployment
checks](docs/pilot-release-2026-11-09.md) for tested behaviour, metric definitions,
retention maintenance, human evaluation and remaining deployment steps. This work
is committed locally; database changes do not deploy the website.

## Connected preparation

- Dashboard: optional first-time goal setup, selected preparation resume, recoverable saved work, plan progress, recent interviews, and an explained next action that connects feedback to practice. Navigation groups tools into Prepare, Practise and Apply; phones use a compact menu.
- Roadmaps: four-week plans with per-topic completion stored independently. Old plans remain accessible when a new plan is generated.
- Resume history: reopen up to 50 saved resumes and their analysis. Opening a historical resume changes the preview. Choose Use for preparation to select it for new roadmaps, pitches, job matching and interviews. Without an explicit choice, these tools use the latest saved resume.
- Interviews: reopen the latest 50 sessions, continue unfinished work, retry failed replies/assessments, or download saved reports. Every new report explains each answer with rubric points, an actual answer quote, missing details and an improved outline. Add suggested tasks to your preparation plan, complete them, then retry the same question and compare saved answers and criterion scores. Answers are persisted before AI replies; scoped browser drafts survive navigation/reloads in the same tab. Duplicate-request detection and version checks protect concurrent updates.
- Cover letters: choose a saved resume, company and role; add your own company motivation; map job requirements to saved resume evidence; choose examples and generate an editable draft. Save/restore versions, preview paragraph rewrites before applying them, review source links and writing checks, and copy/download the current letter. Local recovery drafts are account/application scoped; save explicitly to sync across devices.
- Resume builder: private, editable drafts with account-scoped device recovery, explicit cloud saves, a live document preview, and the latest 30 saved versions. Add dates, links, projects, education and optional experience; request bullet suggestions grounded in numbered source facts, compare before applying, and review claims before publishing a preparation snapshot. Export current text or use the browser Print / Save as PDF dialog. Private factual notes are excluded from exports.
- Existing tools: role exploration, job-description matching and bullet tailoring, elevator pitches, and resume building.
- Communication practice: choose a suggested/random/custom topic, record for 60/90/120 seconds (optional preparation), or upload an existing recording. Assess an English answer to receive a transcript, an explained score out of 100, grounded quotations, pace/pause measurements, and a specific next step. Reopen saved attempts and compare retries on the same topic/settings. Audio is sent for processing only after Assess is pressed and is not retained by PrepMate.

Scores are AI rubric estimates, not predictions of hiring outcomes. Task completion records self-reported practice; it does not prove mastery. Interview tasks join the preparation page only when the user selects them. They have their own completion count and do not rewrite generated weekly plans. Retry scores preserve the original interview score.

## Architecture

```mermaid
flowchart LR
    UI[React + Vite] -->|Bearer token| API[FastAPI]
    API -->|Verify token with isolated auth client| Auth[Supabase Auth]
    API -->|Explicit user ownership filters| DB[(PostgreSQL)]
    API -->|Generate JSON| AI[Gemini]
    AI --> Validation[Pydantic output validation]
    Validation --> API
    DB --> Progress[Saved plans and task progress]
    Progress --> API
```

Synchronous provider and database work runs in FastAPI's worker threads. Model outputs are validated before use or persistence. Auth sign-in and refresh use separate clients with automatic session persistence disabled, so user sessions cannot mutate the shared privileged database client.

## Database update required before running this release

This repository assumes the existing Supabase tables `profiles`, `resumes`, `roadmaps`, and `interview_sessions` already exist, with UUID primary keys and the fields used in `backend/main.py`. It is an upgrade to the original project, not a complete initial database schema.

1. Open your project's Supabase SQL editor.
2. Run [`backend/migrations/001_progress.sql`](backend/migrations/001_progress.sql), [`002_limit_database_grants.sql`](backend/migrations/002_limit_database_grants.sql), [`003_account_deletion.sql`](backend/migrations/003_account_deletion.sql), [`004_communication_attempts.sql`](backend/migrations/004_communication_attempts.sql), [`005_cover_letters.sql`](backend/migrations/005_cover_letters.sql), [`006_resume_builder.sql`](backend/migrations/006_resume_builder.sql), [`007_preparation_settings.sql`](backend/migrations/007_preparation_settings.sql), then [`008_pilot_release.sql`](backend/migrations/008_pilot_release.sql), in full before deploying this release to a new database. All eight are applied to the configured project; migration 008 was explicitly approved and applied on 9 November 2026.
3. Restart the backend and reload the frontend.

The migration adds a `roadmap_task_progress` table with ownership-based RLS, interview completion/version fields, indexes, and creation timestamps if absent. It does not remove existing resumes or plans. It is transactional and can be rerun. If historical records did not have creation timestamps, the added timestamps represent migration time; their original ordering cannot be reconstructed.

The configured project passed the 17 October live two-account/anonymous access checks and SQL policy review. The server's privileged key can bypass RLS, so API ownership filters remain essential. Repeat these checks when policies or grants change; offline tests alone do not verify deployed PostgreSQL behavior.

Account deletion: [`003_account_deletion.sql`](backend/migrations/003_account_deletion.sql) changes four ownership foreign keys to cascade when an Auth user is deleted. It removes no rows on application, preserves RLS/grants, and leaves the resume-to-roadmap reference as NO ACTION to block malformed cross-owner deletions. Verification passed 18/18 rollback-only PostgreSQL checks and 13/13 live Auth Admin checks; [details and results](docs/account-deletion-2026-10-17.md).

Communication feedback is saved in a separate owner-readable table. Authenticated clients have SELECT only; the server writes validated results, and Auth account deletion cascades into attempt history. [Implementation, rubric, limits and verification](docs/communication-verification-2026-10-20.md).

## Local setup (PowerShell)

Backend:

```powershell
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
# Create backend/.env with the variables below.
.\venv\Scripts\python.exe -m uvicorn main:app --reload
```

Backend environment variables:

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-server-only-key
GEMINI_API_KEY=your-api-key
# Optional: override the default model to a model enabled for your account.
GEMINI_MODEL=your-enabled-model
# Optional separate audio assessment model; otherwise GEMINI_MODEL is used.
# COMMUNICATION_MODEL=your-enabled-audio-model
```

Keep the Supabase secret key on the backend. Do not prefix it with `VITE_` or commit credentials. Model availability must be verified with your provider account.

Install the updated backend requirements before running communication assessment. `imageio-ffmpeg` supplies the decoder on supported Windows/Linux/macOS wheel platforms. On other platforms set `IMAGEIO_FFMPEG_EXE` to a trusted installed FFmpeg executable. Audio requests are limited to 10 MB and 8–130 decoded seconds, with at least 15 understandable English words. Decoding is bounded and temporary; model output, citations and numeric bounds are validated before a score is saved.

Frontend, in another terminal:

```powershell
cd frontend
npm ci
npm run dev
```

The frontend defaults to `http://localhost:8000` in development and the existing Render URL in production. Set `VITE_API_URL` at build/start time to override it. Allowed browser origins default to local port 5173 and the existing Vercel domain; configure `CORS_ALLOWED_ORIGINS` when changing the frontend deployment domain. Configure recovery, owner access and usage controls from [`backend/.env.example`](backend/.env.example).

Existing sessions created before this release have no stored refresh token. Sign in once after the upgrade to enable automatic refresh. Invalid refresh tokens return users to login; transient refresh failures preserve the session. Refresh is deduplicated within a browser tab. Multiple simultaneous tabs are not coordinated. Credentials remain in localStorage as in the original application; a hardened cookie-based deployment is a future improvement.

Email confirmation was enabled and independently verified in the configured Supabase project on 17 October 2026. This account setting is not changed by repository code; enable it separately for any new deployment and test the actual email-delivery/callback journey before opening public registration. [Email and Google sign-in setup](docs/sign-in-setup.md) covers the sender, email templates and Google.

## Checks

```powershell
cd backend
.\venv\Scripts\python.exe -m unittest discover -s tests -v
```

```powershell
cd frontend
npm run lint
npm test
npm run build
```

Default tests use synthetic data and mock all external clients before application import. Frontend checks also render the actual interview page in a simulated DOM to exercise navigation, drafts, failed assessment recovery, reopening and report rendering. No test requires credentials, calls Gemini, or connects to a real database. Coverage includes API ownership, task persistence, output contracts, PDF restrictions, interview limits/concurrency, refresh rotation, logout races, and error responses. GitHub Actions runs the same checks on pushes and pull requests; its first remote run remains to be verified.

PDF uploads require authentication, a PDF signature, a size no greater than 5 MiB, at most ten pages, no encryption, and readable text. The old public `/upload-resume` route has been removed. Pilot quotas and hashed authentication rate buckets are database-backed. Production proxy handling, SMTP delivery, scheduled retention maintenance and public-release checks remain deployment responsibilities.

## Manual acceptance check

After the migration, sign in, reopen an existing resume, generate a plan, check a task, reload, and confirm dashboard progress updates. Start an interview, reopen its URL, complete it, then reopen the saved feedback and transcript. For cover letters, choose a historical resume, supply company motivation, map/select evidence, generate, edit/save, preview/apply a rewrite, restore an older version, and verify copy/download use current text. Use two test accounts to verify isolation directly in Supabase as well as through the API.

## Next milestone

Evaluate answer-level feedback against a human-reviewed sample before tuning its rubric. Then add an attributed question bank and connect job requirements to resume evidence and the existing practice loop.

## Latest verification

See [24 October guided dashboard verification](docs/journey-verification-2026-10-24.md), [23 October resume builder verification](docs/resume-builder-verification-2026-10-23.md), [23 October cover letter verification](docs/cover-letter-verification-2026-10-23.md), [23 October interview learning verification](docs/interview-learning-verification-2026-10-23.md), [23 October interview recovery verification](docs/interview-verification-2026-10-23.md), [20 October communication verification](docs/communication-verification-2026-10-20.md), and [17 October foundation verification](docs/verification-2026-10-17.md) for fixes, checks and remaining limits. Optional live checks are separate from CI. The interview check creates marker-tagged synthetic identities in the configured Supabase project, calls Gemini, then removes only those run-created identities and records; other provider smoke checks use an in-memory database.
