# Four-week student pilot

## Invitation

Preparing for placements? Join a four-week trial at https://prepmate-ruddy.vercel.app. On your dashboard, choose or change your goal, select a daily time budget, and tick “Join the four-week student pilot” before saving. Try a practice session, then improve one answer. Tell us where you got stuck using the pilot feedback link. Participation is voluntary. Leave at any time by clearing the checkbox and saving.

## Running the pilot

Recruit 20–30 volunteers. Include students with and without a resume and a mix of mobile and desktop users. Do not collect their passwords, documents or recordings. Ask separately for permission to observe a first session. Let students navigate independently, pausing observation during authentication or when personal material is on screen. Take anonymous notes about the task, time to first useful feedback, confusing wording and the point where someone stops.

- Week 1 — Observe onboarding, one practice attempt and a retry. Ask what feedback they would act on.
- Week 2 — Ask students to return to their daily plan. Record whether the plan fits the time available and if the deadline changed their priorities.
- Week 3 — Try a real job description and practise a pitch. Ask whether users understood the difference between an unsaved score and a saved evidence comparison.
- Week 4 — Collect voluntary feedback. Ask what students would keep using and what they still need help with. Review the results against the first-week observations.

The owner can load the pilot panel in /admin. Pilot comments start with [Student pilot] in the existing feedback queue. Read comments as qualitative evidence. Ratings and visits are not hiring outcomes. Report actual participant counts with dates and denominators. Avoid conclusions from tiny subgroups.

## Measurement and rollout

Goal dates use the student's local calendar. The dashboard proposes work within a 5, 15 or 25 minute budget. Estimated times may vary. Today's progress counts tracked saved activity types, not mastery or the completion of one particular question. The last two days of event timestamps are filtered on the device. A missing activity feed leaves saved work available.

Only current volunteers who opted in within the last 90 days are counted. The report examines their first 28 days. Disabling participation clears enrollment. Rejoining starts a new window. Existing retention and test account exclusions apply. First-day and second-week rates consider students with at least 1 and 14 days of observation respectively. The open-interview rate is a follow-up signal, not confirmed abandonment. Report counts use present interview state. Retry counts require a tracked report followed by any assessed retry, possibly from another interview. The repeated-use table counts distinct UTC days and only instrumented actions. Reporting is intended for small cohorts and fails explicitly above 100 recent enrollments or 10,000 rows per activity source.

No schema migration. Deploy the API first and check that /health includes phase 2. The previous /jd-match URL opens Quick match. The original /match-jd API still accepts a description alone. The pitch script stays in tab memory and disappears on reload. The workflow for cleaning expired telemetry is unchanged.
