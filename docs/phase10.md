# Production reliability and student trust

## Entry and hosting

Run the Production readiness workflow on main before any session. Inspect each row for the first latency, number of attempts and HTTP result. Unattributed 429s have no recognizable application request ID. They need provider or edge log correlation. Check independently from the campus network and compare timestamps with application logs. Never log headers, responses, invitation codes or login links. Use GitHub Actions failure notifications and confirm that the on-call owner receives alerts before recruitment.

A slow first check can indicate instance wake-up. The server defers the AI SDK until the first model request. The student page starts one shared probe, waits before sending mutations and offers standalone guides. This cannot guarantee an always-on host. Confirm an appropriate always-on Render instance and monitor first-question latency after idle periods. Do not use synthetic activity to defeat provider sleep.

For a release run backend unit discovery, npm ci, npm run lint, npm test, npm run build and node tests/browser-release.mjs from the respective project folders. The Chrome test intercepts all network requests and checks the production security policy locally. Run python monitor_release.py from backend for a read-only second observation. Use verify_release.py for the release marker and password-reset deep link. Keep the previous deployment available for rollback. This change requires no database migration.

## Campus delivery gate

The app has separate ten-minute IP budgets for signup, login, refresh, reset and combined mail requests. Login and refresh permit 600 requests, signup 200, and reset and mail 60. Sign-in also stops for an IP after 60 failed passwords in ten minutes. Successful sign-ins do not count towards that limit. Per-address limits stay active. Provider quotas are independent. The offline 50-student test uses mock storage and authentication. It cannot establish real simultaneous delivery or production throughput.

1. Verify the sender, authentication links, custom SMTP connection, sender-domain records and actual hourly allowance in Supabase and the email provider. Use a transactional sender with capacity for the whole batch plus retries and recovery. Never put credentials in the repo or chat.
2. Test confirmation and recovery using consenting Gmail and campus recipients, including inbox placement and expiry. A 200 response alone does not prove delivery. If a provider reports an email quota error, stop sending until the limit resets or capacity is increased. Preserve the generic response for individual account failures.
3. Check all scheduled readiness probes, rehearse with five volunteers outside the batch and confirm the public help contact works. Require four consecutive successful scheduled runs and a successful campus check before opening the 30–50 student window.
4. Check shared mode across tabs, timed inactivity, re-entry and downloaded files. Use synthetic profiles only for export, deletion and recovery drills. Test database restore in an isolated environment with approved backup access, then verify record counts, account boundaries and owner settings. Never restore over live records during a drill.
5. Follow controlled-pilot.md for consent, incident handling, withdrawal and the day-35 decision. Do not open enrollment on deployment.

## General mock review

The General blueprint uses rates, reasoning, charts, arrays and SQL. The automated answer contract checks the 50 keys against independently computed results and reference answers, four distinct choices per item and a nonempty explanation. Version 1 answer positions and saved scores have not changed. The automated review cannot certify teaching quality.

Before inviting students, ask an independent educator to solve each item without the key, then record item ID, bank version, answer, alternatives, ambiguity, explanation quality, estimated difficulty, reviewer and date. Resolve discrepancies and rerun the tests. Pay particular attention to units in rates, indexing assumptions in arrays, ranking ties and NULL handling in SQL. Use the results for formative practice only.
