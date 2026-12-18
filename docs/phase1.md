# Placement coach release · placement-v2

## Behaviour

Full interviews remain the default. The dashboard shortcut opens three-question practice for students with a saved resume. Setup also offers both lengths for job-specific interviews. The limit lives in the opening transcript context. Old sessions default to eight. Quick sessions close locally after saving answer three to avoid a paid closing turn. Assessment still requires an explicit click. No schema change or historical score rewrite is required.

New uploaded resume totals use the arithmetic mean of clarity, technical depth, ATS friendliness and impact scaled to 100. Each dimension contributes 25%. The model still estimates each dimension.

Interview, speaking and resume ratings use the existing support endpoint and its shared ten submissions per day. Only the feature, choice, category and random request ID are submitted. The detailed choice is in the message field. Helpful maps to useful and the three other choices map to not_useful. Analyse the message for partial credit. A retry reuses its request ID. A reopened report can receive another rating, so counts represent submissions.

## Deployment

The [public probe](phase1-public.json) found the previous web release and an HTTP 503 from the API. Inspect the Render service status and logs before rollout. Deploy the backend first, then the frontend with its VITE_API_URL pointing at that API. Confirm FRONTEND_BASE_URL and the Supabase recovery allowlist. Run this from backend and require a matching release and quick capability.

    python verify_release.py --api https://prepmate-backend-wjn4.onrender.com --frontend https://prepmate-ruddy.vercel.app

For the [standard Gemini API rate](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite), absent or blank AI_MODEL_PRICES uses USD 0.30 input, 0.03 cached input and 2.50 output per million tokens, including thoughts. An explicit JSON object replaces defaults. Remove the old empty object to enable estimates. Other models stay unpriced until configured. Estimates exclude storage, discounts and free allowances. Check provider billing separately.

The opt-in retention workflow needs the production environment secrets SUPABASE_URL and SUPABASE_SECRET_KEY, and repository variable PREPMATE_RETENTION_ENABLED set to true. Manual execution previews only. Scheduled execution at 03:23 UTC deletes eligible telemetry over 90 days old and expired abuse buckets. Avoid running a second scheduler. Local live preview found 19 expired buckets and zero expired telemetry. No deletion was applied by that preview.

## Verification and gaps

137 backend and 108 frontend tests passed. Lint and production build passed. Headless Chrome exercised the sample, three answers, assessment and rating at 320, 390, 768 and 1366 CSS pixels with synthetic responses. No horizontal page overflow was measured. Repeat on physical Android Chrome and iOS Safari with real keyboard, microphone permission, interruption, resume and network recovery.

Two disposable Supabase users exercised sign-in, retry-safe ratings, direct row isolation, generated-link reset, old password denial, new password login and link replay denial through the local API. Both users were removed. Six anonymous table reads were denied. This did not test email delivery or the deployed API.

All six [synthetic assessments](phase1-feedback.json) passed structural validation after retries for transient provider failures. Independent reviewers should complete the [blind worksheet](phase1-review.md) and [labels](phase1-labels.template.json). Compare their scores with computed_score only after independent marking. Check whether the plain-language case was penalized for omitting details the question did not ask for. No human ratings, speech accuracy or placement outcomes are established.
