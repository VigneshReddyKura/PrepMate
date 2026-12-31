# Running the invitation-only PrepMate Core pilot

## Before invitations

Use [owner controls](https://prepmate-ruddy.vercel.app/admin) → Invite-only Core pilot → Load pilot controls. The interview and speaking checkbox and the college survey are separate programs. Students can continue regular practice without joining.

1. Nominate a coordinator and a support contact. Choose a recruitment week and a follow-up week that avoid exams. Confirm the participants can consent under the partner's requirements. Explain that participation is voluntary and unrelated to selection or grades. Arrange independent review of question wording and keys. Use this only for formative practice.
2. Check signup, recovery and sign-in on the mail domains students will use. Stagger signup sessions, especially on shared campus Wi-Fi. One network can make 200 signups and 600 sign-ins in ten minutes. Sign-in pauses for that network after 60 failed passwords. Email provider limits are separate and often lower. Check support and provider availability. The Core path does not need Gemini.
3. Choose a fixed batch of 30–50 invitations. The default is 40. Confirm preparation once. Save the private download before leaving the page. The owner cannot redisplay individual codes. Clear them from the page. Preparation leaves enrollment paused.
4. Open enrollment only when ready. The seven-day window begins at the first opening. Pausing blocks new claims without extending the deadline. To replace codes, pause, replace all unused codes and redistribute only the replacements. Previously unused codes become invalid. Used codes stay spent even after withdrawal. A failed save after a reservation can also consume a code. Check the student's status before issuing a spare.
5. Send each volunteer one code privately. Codes are bearer invitations, not identity checks. Keep them out of group chats, analytics, URLs and shared screenshots. Never collect passwords, login links, answers, resumes or recordings. Discard the private list after enrollment closes.

### Invitation draft

Would you like to try PrepMate Core for four weeks? Plan for two short sessions of about 15 minutes each week. You can practise without AI credits or a resume. Participation is voluntary and has no effect on grades or placement decisions.

Sign in at [PrepMate](https://prepmate-ruddy.vercel.app), then open [the pilot page](https://prepmate-ruddy.vercel.app/pilot) before [closing date and time]. Review the reporting terms and join only if you agree. Your private single-use code is [code]. Please do not forward it. You can leave through Account & privacy at any time. For help contact [coordinator] or use Feedback & support.

## Weekly check-ins

Use each student's own seven-day periods starting from joining. The dashboard links back to the plan. Reminders below are drafts and are not sent automatically.

| Week | Prompt | What counts |
| --- | --- | --- |
| 1 | Finish a General placement mock. Review the explanations. | First General mock started after joining with all ten answers saved and completed in week 1. |
| 2 | Try an adaptive set, then return on another day for a review. | A submitted quiz, new lab pass or mock with at least one answer. |
| 3 | Pick a career path. Try a new exercise or a path quiz. | Only first-time exercise passes count as lab activity. |
| 4 | Finish another General mock and optionally rate Core. | First fully answered General mock completed in week 4. |

Only one timed mock runs at once. Finish any previous session before starting General. The server deadline remains active after leaving. Confirm the saved count before submitting. All tracks remain available. A missed week cannot be backfilled. There is no penalty for leaving or skipping a task.

## Monitor and decide

Check owner analytics, pilot results and written feedback daily in recruitment week, then twice weekly. Written feedback is identifiable and separate from the optional group rating. Respond to access problems promptly. Pause enrollment on evidence of cross-account exposure, consent failures, lost work or systematic grading errors. Record the time, route and support ID without student answers. Resolve and retest before resuming. Pausing does not interrupt existing members.

At 35 days after first opening, review the group. Use the following as proposed decision thresholds, not validated outcome criteria.

- Aim for at least 30 volunteers. Report the number of codes consumed separately from retained participants. Withdrawals, excluded accounts and deleted accounts affect denominators.
- Look for 70% completing an eligible action in the first 24 hours, 50% active in week two and 40% finishing both General mocks. Review missing scores before interpreting any change.
- Look for at least 70% positive ratings among at least 10 respondents. Identify the three most frequent problems and resolve all serious defects before expanding.
- Compare mean score change in percentage points only among paired students. Each answer is ten points. Different items, repeat practice and self-selection limit interpretation. Do not rank individuals or claim causation. A dash can mean insufficient observation or a suppressed cell. Do not infer small counts from differences between snapshots.

The owner sees enrollment totals. Rates require at least five eligible students and hide nonzero cells or complements below five. Matched means require five pairs. Results exclude accounts flagged for testing and joins at least 90 days old. A student can withdraw even after enrollment closes. This removes their participation record and rating from future reports while preserving ordinary practice. Participation stays in the account export until withdrawal or deletion.

## Operations

One batch is supported. Keep the first PREPMATE_ADMIN_USER_IDS account stable. Its private settings hold capacity, deadlines and unused code digests. No student roster is stored there. Do not reorder or delete that owner during the pilot. No additional database schema is needed. Keep pilot-aware settings writers on rollback. Check /health for controlled_pilot 1, /ready and the student page after deployment. Rehearse with disposable accounts and an isolated local owner configuration before opening the real batch.
