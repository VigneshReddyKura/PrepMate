# Phase 12 · Free access and pilot readiness

Guest practice is available at /practice with no signup, API or model call. Four five-question sets have separate in-memory progress, explanations and missed-item retries. Reloading or leaving clears the page. The frontend needs to load over the network. Guest attempts do not affect saved scores.

A provider-wide mail quota response starts a local wait across signup, recovery and confirmation resend. Only an expiry timestamp is stored. Sign-in stays available. The UI never sends automatically at expiry. This does not increase email capacity. Address-specific responses retain existing behavior.

Open the Production readiness workflow summary to see the latest four first-attempt scheduled checks on main. The current scheduled run uses its probe result until the workflow finishes. The report ignores manual checks, rejects stale evidence and requires no gaps above 16 hours within a rolling 48-hour window, because GitHub often starts scheduled jobs late. Manual checks can show healthy services while the scheduled history still says to hold invitations. Missing Actions history also means hold.

Keep the pilot closed pending the separate campus access, confirmation and recovery inbox, email capacity, volunteer rehearsal and recovery checks in phase10.md and controlled-pilot.md. No enrollment or service plan changes occur automatically.

No database migration is needed. To roll back, revert this release and redeploy the web app and API. The previous login ignores the timestamp.
