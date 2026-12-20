# Phase 9 · PrepMate Intelligence Engine

Open [Core coach](https://prepmate-ruddy.vercel.app/intelligence) after signing in. Existing AI tools remain available. Coaching is a separate deterministic workflow. Moving to it does not submit an AI request or automatically copy unsaved text from another tool.

## Student workflows

- Check resume text against seven equally weighted indicators. Verify extracted text and edit an action, method and result before appending a bullet. Text checks cannot inspect visual layout or predict applicant tracking outcomes.
- Compare job requirements with the resume. Expand skill rows to see source text. A recognized term contributes its highest weight once, with required 3, ordinary 2 and preferred 1. Missing vocabulary, negation and alternatives can affect the result. Coverage is a keyword measure.
- Choose one of six role paths. Each follows four ordered study steps, with Core review evidence adjusting the session count. Use a 5, 15 or 25 minute budget, check off exercises and download the plan. Existing AI roadmaps are unchanged.
- Practise six prompts per path drawn from a shared bank. Review three concept checks, add a targeted follow-up and compare attempts. A phrase match does not evaluate accuracy. Use the original interview tool for open-ended AI feedback.
- Check duration and approximate quiet intervals using the existing audio decoder. Word rate and possible fillers use a manually entered transcript. Pace suggestions are practice cues, not validated language scores.
- Build a letter or pitch using personal facts. Review and download drafts. The pitch can open speaking rehearsal. AI assessment is optional and separate.

## Data and deployment

Signed-in browser text processing requires no provider key. Coach drafts are scoped to the account and stored in session storage in this tab. Clear drafts before handing over a device. Speaking input is transient. Private inputs are not added to AI practice records. Downloads are personal files. Existing services handle authentication, saved jobs, resume access and learning history.

GET /intelligence/resumes/{id} reads only the caller's stored text, which may be incomplete for older builder resumes. POST /intelligence/pdf accepts a text PDF up to 5 MB and 10 pages. POST /intelligence/delivery accepts up to 10 MB and 8–130 seconds. Each file tool allows 30 requests per account per hour. File responses are uncached. The app does not retain uploads to these endpoints. No new database schema, external dependency or deployment variable is required.

Deploy API first and check /health for intelligence 1 and /ready. Run backend tests and the frontend tests, lint and build. Verify signed-in desktop and mobile workflows on a temporary account, confirm zero new AI calls during coach use and remove the account. The interface can be rolled back independently.
