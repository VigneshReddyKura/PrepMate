# Phase 5 · Core practice

Students can open /core without a resume. They need a signed-in account and connectivity to PrepMate, but no Gemini credentials or AI allowance. The existing AI interview and speaking tools stay separate.

## Practice

- Study by topic, difficulty, concept or question text. Revealing an answer does not create an attempt.
- Daily five selects five different topics using the local calendar day. A custom quiz samples without replacement and uses all matches if fewer than the requested number are available.
- Choose one option per question. Each correct choice earns one point. Review every explanation, repeat the set or retry missed questions. Retry scores are separate attempts.
- One unfinished quiz is stored per account in browser storage. Reload or reopen Core on that device to resume. Discard or use the logout cleanup option to remove it.
- The latest 100 completed sets are saved with the student's private preparation settings. Older attempts roll off. Accuracy weights all submitted answers equally, including repeats. Coverage counts distinct questions within that history. Core scores stay separate from model feedback. Phase 6 adds a Core quiz count to weekly activity. See [the learning plan](phase6.md).

## Implementation

The bank contains 100 original multiple choice questions in 10 topics. Each has a stable ID, concept, difficulty, four choices, zero-based answer index and explanation. Preserve version 1 IDs, option ordering and keys for historical reports. Introduce a new version with a compatible reader when changing them. The content needs independent educator review before use for assessment.

GET /core returns public question text and the signed-in student's summaries. GET /core/reference/{key} provides one study answer. POST /core/attempts accepts a UUID, bank version, unique question IDs and ordered choices. The backend validates and grades, deduplicates submissions within retained history and merges using the existing settings version. GET /core/attempts/{id} reopens only an owned result. This is a self-study tool. Answers are accessible in study mode.

No schema changes are required. Account exports include core_history. Keep the Phase 5 settings writer when rolling back clients so goal edits preserve quiz history. The bounded JSON history is suitable for a pilot. Migrate to dedicated attempt records before expanding retention or introducing detailed longitudinal analysis.

## Release checks

Run backend unittest discovery, frontend tests, lint and build. Verify /health reports phase 5 and core_bank 1 before publishing the client. Use a disposable account to check a scored quiz, duplicate submission, goal edit, reload, export and zero new AI calls. Check the question bank on a narrow viewport and confirm an existing interview can still open.
