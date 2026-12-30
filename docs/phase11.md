# Phase 11 rollout

The dashboard combines the student's chosen objective, role, experience, interview date, daily budget and existing Core progress. The API ranks reviews before new material and reserves a place for discovery when possible. Experience only guides unseen topics. The optional diagnostic uses previously unseen foundation questions and counts as a saved attempt. Students can still choose the shared Daily Five, custom sets or direct practice.

The browser accounts for local calendar days and unsent device drafts. Estimates use one minute per quiz question, ten per completed mock or new lab pass and fixed career task estimates. These are planning weights, not measurements. The dashboard uses recent activity, up to 100 sets and 20 mocks. Older lab passes lack completion times and are not backdated. Pilot windows follow server time. A running mock or pending work can exceed the chosen budget and is labelled separately.

No new database migration, provider, email send or LLM call is required. Existing settings support older clients. Keep both services on their existing free plans. During a backend outage direct students to /practice for two sets of five examples. Answers disappear on reload and never sync. This route still needs the frontend to load.

Before inviting students, verify the scheduled readiness history over 48 hours and confirm email delivery capacity for signup and recovery. A manual readiness pass cannot prove sustained availability. Do not retry a throttled wake in a loop. Inspect the routing header and any Retry-After hint. Keep enrollment closed until gates pass. For rollback revert the release and redeploy both services together. Preserve student settings and progress.
