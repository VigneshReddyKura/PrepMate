# Phase 13 · Low-traffic reliability

## Student access

The production frontend sends anonymous, uncached GET requests to /status/health and /status/ready. Vercel routes these two paths to the existing Render service. This makes HTTP status and retry headers visible when the hosting edge omits CORS. The browser omits credentials. No application writes or user sessions move to Vercel. Static previews can still check the API directly. Focusing a sign-in field starts an anonymous wake before form submission. Supported browsers use a Web Lock and two local timestamps to share a successful health check for ten minutes across tabs. A 429 without a retry hint pauses probes for one minute. An explicit short Retry-After can be honored inside the existing 90-second probe budget. Application JSON quota responses remain scoped to the affected action. No periodic keep-alive runs. Guest practice stays available. This does not prevent free hosting from sleeping.

A successful signup, resend or recovery request pauses email actions for one minute in the form. Existing provider-wide cooldown and per-address limits still apply. Password sign-in remains available. A success response cannot prove inbox delivery. Never send automatic retries.

## Operations

Production readiness checks the same anonymous liveness route, followed by direct database readiness through the API. A failed wake marks the second check blocked. Manual GitHub Pilot retention dispatches only preview the four existing rules. The GitHub schedule was retired after the first successful Supabase run. Credentials go only to the fixed API maintenance endpoint. A 429 during wake stops the preview. Supabase Cron runs independently of Render.

### Independent database schedule

The production database schedule was enabled on December 21, 2026 for 02:17 UTC daily. The first production cleanup succeeded at 02:17 UTC on December 22, 2026. No rate-limit records expired before the run remained. GitHub keeps its manual preview. An isolated synthetic restore was tested. A live backup has not been verified.

For a new installation only, an authorized database owner should activate this. Confirm the project and Cron availability, review the aggregate preview and ensure a recoverable backup. Apply backend/migrations/009_retention.sql and then backend/schedule_retention.sql with pg_cron enabled. The job deletes only expired security buckets and telemetry older than 2160 hours. Check cron.job_run_details for the named job and compare a fresh preview. After confirming operation, retire the duplicate GitHub schedule and retain manual previews. To stop the database schedule run select cron.unschedule('prepmate-expire-telemetry') as its owner. Do not drop any student tables.

### Restore rehearsal

Run python recovery_drill.py from backend with PostgreSQL 17 utilities on PATH. It creates an isolated temporary cluster with random credentials and synthetic users, applies migrations 007–009 with fixtures for existing dependencies, dumps and restores a database, checks student access boundaries, runs cleanup twice and checks only expired rows disappeared. It requires no production secrets. This does not verify the presence of a production backup or restore real Auth or Storage data. A separate isolated production restore requires authorized backup access.

Rollback web and API code together by reverting the release. Database scheduling is separate and is never enabled by deploying the code. Keep pilot enrollment closed pending scheduled evidence and email verification.
