# Pilot release — 9 November 2026

## What students get

The dashboard highlights one next step and at most two unfinished items. Progress,
recent feedback and the complete tool list are expandable. Mobile navigation keeps
the page readable. Public visitors get a clear explanation and an illustrative
feedback example, without invented testimonials or usage numbers.

Forgot password has a generic acknowledgement, fixed server-controlled return URL,
rate limits and a dedicated recovery page. The page strips recovery tokens from
the address bar, never uses a normal login as a recovery grant, and does not consume
a link until the user submits. Successful recovery clears this tab's login and
requires sign-in again. Global sign-out is best effort; already-issued access
tokens can remain valid until expiry. Twelve characters are required for new
passwords; existing shorter-password sign-ins still work.

Target jobs are saved before any AI request. Students explicitly choose a resume
to compare, inspect exact job excerpts and linked resume facts, mark requirements
reviewed, and launch focused interview or speaking practice. Comparison never
changes the global preparation-resume choice. AI interpretation can be wrong:
source IDs establish traceability, not semantic correctness. A requirement absent
from the resume is labelled missing evidence, not a missing skill. Comparisons
select at most twelve requirements from the first forty text sections, with that
limit explained on the page. Save failures, idempotent comparison retries and
concurrent-version conflicts preserve the saved job.

Students can submit feedback/problems and see their status. No document or
transcript is attached automatically. AI allowance shows provider calls rather
than promising a fixed number of interviews per day.

## What the owner gets

`/admin` is enforced on the backend using server-configured user UUIDs. It cannot
be unlocked with a client header or editable user profile. The dedicated account
requested by the user is configured locally; copy the UUID to the production
backend's `PREPMATE_ADMIN_USER_IDS` when deploying. The shared demo remains a
student. Both internal accounts and marked verification accounts are excluded
from traction totals.

Counts distinguish historical saved records from new tracked activity. Historical
first-use dates, visits and abandonment are not reconstructed. Meaningful active
users currently mean successful saved resumes/jobs, completed interview/speaking
practice, assessed answer retries or completed plan tasks. Merely opening a page
does not qualify. Feature action counts cover these instrumented actions; they
are not exhaustive counts of every tool use. Signed-in views are separate; no
anonymous visitor count is claimed.

Week-two practice return uses the first tracked interview/speaking completion,
requires fourteen days of observation, and looks for another completion on days
7–13. No eligible cohort means “Not enough history”. Saved self-reported task
completion and higher AI scores do not establish improved hiring performance.

AI reservations are atomic across workers, including retries. Defaults are forty
calls/account/day, one thousand globally/day, and eight/provider-request chain.
Bounded context and output sizes limit individual work. Failed and reserved calls
consume allowance; saved work remains readable. UTC boundaries are used and shown
in the student's local time. A provider failure with no token metadata has unknown
cost. `AI_MODEL_PRICES` is deliberately empty until current rates are configured:
unknown is never displayed as zero. Optional known-estimate budget stopping is
not a hard billing cap because in-flight and unpriced calls can exceed it. Provider
quotas and billing alerts remain operational controls. Reports show HTTP failures
and request latency; a 200 response is not evidence of useful feedback.

Telemetry stores IDs, enums, timings and token counts, not answers, resumes,
audio, passwords, recovery links or raw IP/email identifiers. Abuse buckets use a
stable server-secret HMAC. If deploying behind a proxy, configure trusted proxy
handling deliberately; do not trust arbitrary forwarded-IP headers.

## Verification

- Final local checks: **133 backend tests and 105 frontend tests passed** (45
  helper tests plus 60 rendered-component tests); frontend lint and production
  build passed. Thirty-two approved live checks passed. Retention preview queried
  the real database successfully without deleting records.
- Migration 008 applied transactionally to the configured project; Supabase showed
  “Success. No rows returned”. All nine new tables have RLS and explicit grants.
- `pilot-live-2026-11-09.json` records the approved live checks, including direct
  PostgREST isolation, denied client telemetry writes/RPCs, a real synthetic Gemini
  comparison, duplicate retry without another model call, generated-link recovery,
  rejected old password, accepted new password, consumed-link rejection, and ten
  simultaneous reservations stopping at three. Both marked accounts and their
  saved records were removed. No real student's password was changed.
- Desktop/mobile browser review covered the dashboard, collapsed progress, mobile
  navigation, target-job form, recovery entry, allowance and student admin denial.
  The real owner's browser session was not impersonated; owner access was tested
  using a temporary server-side designation in the API test only.
- The synthetic evaluation worksheet has six cases and five adversarial contract
  probes. The probes pass; **zero independent human reviews have been completed**.
  This does not establish scoring accuracy, audio transcription quality or fairness.

## Deployment and operational work

This release is committed locally. Nothing is pushed or deployed automatically.
The database and approved auth URL configuration are live; they do not deploy
the new frontend/backend. Finish these steps when pushing the release:

1. Deploy the backend and frontend from the same commits. Use backend `.env.example`
   as a checklist, preserve existing secrets, set production `FRONTEND_BASE_URL` to
   the HTTPS website, configure exact CORS origins, owner UUID, a stable hash secret
   and chosen allowances. No service key belongs in Vite environment variables.
2. Build with the intended `VITE_API_URL`. Verify public `/health`, landing and
   `/reset-password` report `pilot-v1` using `verify_release.py`. This checks release
   identity only; run the auth/privacy/AI checks separately before inviting users.
   The existing public frontend returned 404 for `/reset-password`; the repository
   now includes `frontend/vercel.json` with the SPA rewrite from the
   [official Vercel Vite instructions](https://vercel.com/docs/frameworks/frontend/vite).
   Use `frontend` as the Vercel project root so that configuration is loaded.
   The public backend health probe timed out and the public homepage lacked the
   new release marker. These checks do not establish the current public API's
   overall availability; they establish that this release is not verified there.
3. Supabase Site URL is the public PrepMate origin. Recovery redirect allowlist
   uses exact production and local `/reset-password` URLs, no wildcards. Test an
   actual inbox delivery and browser click on a consenting account after deployment.
   Generated recovery links prove token handling, **not SMTP deliverability**.
4. Run `python pilot_maintenance.py` to preview ninety-day telemetry retention.
   `--apply` removes only expired telemetry and abuse buckets. Saved preparation,
   reports, jobs and first-practice timestamps remain until account deletion.
   Arrange a daily deployment maintenance job; none is scheduled by repository code.
5. Use `python evaluate_feedback.py` for contract probes and the worksheet. Have
   independent reviewers read each answer and rubric, supply actual model outputs
   with `--results`, then reviewer judgments with `--labels`. Do not fill labels
   with the model's own scores. Review unsupported claims, usefulness and score
   disagreements before making quality claims. Audio needs a separate consented
   recording/transcription evaluation across accents and recording conditions.

## Four-week pilot

Invite 20–30 students only after deployment checks. That is a proposed cohort, not
current traction. Observe the first session, ask for one completed practice and
one retry, then compare weekly meaningful activity and week-two return. Read user
reports, inspect failures, and measure priced AI spend before choosing paid quotas.
Capture voluntary usefulness feedback and optional self-reported outcomes. Publish
only genuine counts with their date range and metric definitions. No payment,
revenue, user improvement or employment claim has been validated by this release.
