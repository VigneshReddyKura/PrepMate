# Phase 7 · Career paths and practical Python

Open /core?tab=paths. The initial path uses the saved role if it mentions data, analysis or testing, with software engineering as the default. Explicit selection takes precedence. Each path pairs three Core quiz topics with three practical tasks. A step requires three distinct current successes in the topic and a passing exercise. A miss can reopen a step without losing exercise credit.

The 40 additional items live in core_extension.json under new topic IDs. The previous 100 IDs, choices and mastery denominators are unchanged. All 140 questions participate in daily, custom and adaptive practice. The expanded bank changes overall coverage. Independent calculation tests check new answer keys. Educator validation is still pending.

## Assessment boundaries

POST /core/labs/{topic} accepts source and a boolean submit. This is a small Python subset for integer-list exercises, interpreted from a checked syntax tree. It does not run arbitrary Python. Each example has a fresh environment, bounded arithmetic and a 2,500-step limit. Two examples are available before submission. All six cases and expected results are shown after submission for learning. A pass is evidence on these cases only. Do not use this as a proctored assessment.

Only the selected core_path and core_passed exercise IDs are added to private settings. Draft source stays in React state and is sent for checking. There is no source history. Use a new task ID if replacing a task. No migration or Gemini credentials are required.

## Operations

Run backend unittest discovery and frontend tests, lint and build. Deploy the API before the web client. Check /health for career_paths 1, /ready, then try examples, submit, complete a path quiz and reload. Confirm old quizzes still open and account export contains progress without source. Roll back the client independently. After new questions have been answered, keep an API that knows the expanded bank and preserves the two settings fields.
