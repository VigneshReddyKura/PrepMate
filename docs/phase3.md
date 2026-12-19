# Phase 3 release

Deploy the API before the client. Check that GET /health reports phase 3. The placement-v2 compatibility marker remains in place for existing checks. No database migration is required.

## What students see

- My progress reads the latest 30 completed interviews and 30 speaking sessions per account. Rubric trends use the latest evaluated retry where available. Two scores below 70% in the last five assessed sessions for a skill flag it for practice. This is a coaching heuristic, not a hiring prediction.
- Students choose which suggested practice tasks to add. The original roadmap and interview scores stay intact.
- Weekly summaries group up to 5,000 recent activity records into eight rolling seven-day windows. Missing activity records can lead to undercounts. Students can download the summary in the app. No email is scheduled.
- Interview audio is transcribed on request. Review the editable draft before sending. PrepMate does not save the recording. Typed answers remain available.
- Saved jobs keep their stage, deadline and next action in the existing job document. A conflicting edit requires a refresh. No application is submitted externally.
- Resume comparisons use extracted facts or saved builder export lines. They exclude private builder notes and ignore line order.

## Release checks

Verify account isolation for progress, job edits and transcription. Use a disposable account and synthetic speech. Confirm that transcription alone leaves the stored interview unchanged, adding a suggested task persists after reload, and a stale job edit returns HTTP 409. Check narrow and desktop layouts. Keep pilot outcome reporting separate from these technical checks.
