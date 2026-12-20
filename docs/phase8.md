# Phase 8 · Timed placement practice

Open /core?tab=mocks. The general, TCS, Infosys, Accenture and Wipro tracks are independent PrepMate topic mixes. These do not reproduce or predict an employer exam. Each includes five topics, two questions each, with five foundation, three intermediate and two challenge items. Selection avoids the last retained mock in that track. The 60 additions in core_placement.json keep prior IDs unchanged. Six optional coding exercises extend the existing career paths without changing completion criteria.

## Timing and scores

One active attempt per account. POST /core/mocks/start/{track} returns the existing session if present. GET /core/mocks returns the server clock, session and score summaries. PUT /core/mocks/{id}/answer saves one indexed choice. The server accepts answers only before the ten-minute deadline. POST /core/mocks/{id}/finish grades saved answers. Repeated submissions return the original report while retained. GET /core/mocks/{id} reopens an owned report.

Leaving the page does not pause time. An expired attempt is graded when the timer finishes in the open client, the student returns to Timed mocks, or a late answer reaches the API. Only acknowledged answers are guaranteed to count. Use a single tab and a stable connection. A correct answer earns one point. Wrong and unanswered items earn zero. The latest 20 reports across tracks are stored with private settings and exported with the account. Score changes compare adjacent retained attempts on the same track. They cannot establish skill gain or predict selection.

The timed score does not change regular quiz mastery. The student can retry misses as a normal quiz once any paused quiz is complete. This keeps time pressure and pauses separate from adaptive review evidence.

## Release checks

Deploy API first. Verify /health timed_mocks 1 and /ready, then deploy the client. Check reload, cross-account isolation, expiry, historical reports, settings updates, account export and a separate quiz draft. Keep the expanded bank, lab IDs and settings preservation on API rollback. The bank is for self-study and needs independent educator review before formal assessment.
