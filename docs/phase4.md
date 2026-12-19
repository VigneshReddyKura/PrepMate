# Phase 4 · Placement research

The optional survey is at /research. The owner can load the latest counts in /admin. The free exercises at /guides.html are static and do not require sign-in. No billing, subscription, increased allowance or college access is enabled by this release.

## How to interpret the experiment

Each account can save, replace or remove one preference. The proposed passes are ₹49 for seven days, ₹149 for 30 days and ₹299 for 90 days. They bundle additional practice over different durations. This measures stated choice among bundles. It cannot isolate the effect of price, predict revenue or demonstrate purchases. Discovery is optional self-report. Use the guide URL and search performance reports to check organic traffic separately.

Test and excluded accounts are omitted. Survey counts are current across all dates. At 101 stored responses the report stops to avoid returning truncated results. Before that point, migrate aggregation to a database function using the existing exclusion rule. The company decision is an exploratory screen. Wait for at least 20 responses. If at least half prefer employer practice and five choose a particular employer, test one small set with volunteers before investing in a dedicated product. Confirm ties with interviews. The employer names imply no affiliation.

For 7, 30 or 90 days, divide estimated cost of recorded non-excluded calls by distinct non-excluded accounts with a preparation action. Page views do not count. Check missing pricing and tracking start dates. To reconcile with actual spend, use only a matching provider billing export in USD for the same time range and population. Exclude test and unrelated charges. If charges cannot be separated, leave the input blank. The browser does not persist the amount. A paid decision should also consider support, hosting, taxes and payment fees.

## Future college pilot

1. Agree with one placement coordinator on a four-week start date, voluntary participation, a support contact and a goal of 20–30 participants. Use a distinct, non-personal group label for every intake. The owner dashboard remains private.
2. Set PREPMATE_COLLEGE_NAME to the public group label and PREPMATE_COLLEGE_CODE to a fresh random invitation of at least 12 characters in the backend environment. Redeploy. Distribute the code privately to volunteers. The code controls enrollment only. It does not verify student identity.
3. Ask volunteers to sign in, open Shape PrepMate, check the named group, review the terms and enter the code. No survey answer or general student pilot enrollment is required. Rotate the code after recruitment to keep reports available while preventing use of the old code.
4. Week one, run an introduction and one mock interview. Week two, retry a weak answer. Week three, work through the public project guide and repeat a speaking attempt. Week four, compare saved work and collect voluntary feedback. Never request resumes, recordings or passwords.
5. Load the owner report after five eligible participants. Day-one and week-two rates require one and fourteen days of observation respectively. The retry metric counts a later retry after a completed interview. Review participation and qualitative feedback before proposing an extension. Share only agreed aggregate findings with adequately sized groups. Suppress small cells, including complements below five.
6. Remove the two environment variables after review. Students can leave even when enrollment is closed. Leaving drops the membership from future reports. The report uses the first 28 days after each enrollment and includes enrollments from the last 90 days. Membership remains in account settings until withdrawal or account deletion.

### Invitation draft

Would you like to practise placement interviews for four weeks? Joining is voluntary and has no effect on your grades or placement eligibility. The PrepMate owner will review group participation. Your college does not receive your private answers or resume. You can leave through Shape PrepMate at any time. For details and an invitation code, contact your coordinator.

## Release and rollback

Check /health for phase 4 before publishing the client. Settings use the existing version check. No schema change is required. Keep the Phase 4 settings writer when reverting UI changes so older goal saves preserve research and membership. Disable enrollment by clearing the college environment values. Keep withdrawal available for existing participants.
