"""Report scheduled readiness evidence without changing enrollment or sending email."""
from datetime import datetime, timezone
import json
import os
from urllib.request import Request, urlopen

HOUR = 3600
# GitHub starts scheduled jobs late. Six-hourly checks have arrived up to 15.6 hours apart.
MAX_GAP = 16*HOUR
WINDOW = 48*HOUR


def evaluate(runs, now):
    eligible = [r for r in runs if r['event'] == 'schedule' and r['head_branch'] == 'main']
    ordered = sorted(eligible, key=lambda r: r['created_at'], reverse=True)
    streak = []
    previous = now
    for row in ordered:
        stamp = datetime.fromisoformat(row['created_at'].replace('Z', '+00:00'))
        gap = (previous - stamp).total_seconds()
        if gap < 0 or gap > MAX_GAP or (now-stamp).total_seconds() > WINDOW:
            break
        if row.get('conclusion') != 'success' or row.get('run_attempt', 1) != 1:
            break
        streak.append(row)
        previous = stamp
    return streak[:4], ordered[:4]


def report(runs, now):
    streak, recent = evaluate(runs, now)
    state = 'Scheduled checks passed' if len(streak) == 4 else 'Hold invitations'
    lines = ['## Pilot readiness', f'**{state}** · {len(streak)}/4 consecutive scheduled successes in the past 48 hours.',
             'Only first attempts on main count. A gap over 16 hours breaks the streak.',
             '', '| Scheduled run (UTC) | Result | Attempt |', '|---|---|---|']
    for row in recent:
        lines.append(f"| {row['created_at']} | {row.get('conclusion') or 'pending'} | {row.get('run_attempt', 1)} |")
    lines.extend(['', 'Manual checks do not count. Verify campus access, confirmation and recovery inbox delivery, sender capacity and the volunteer rehearsal separately. Enrollment stays unchanged.'])
    return '\n'.join(lines)


def main():
    repo = os.environ['GITHUB_REPOSITORY']
    run_id = int(os.environ['GITHUB_RUN_ID'])
    url = f'https://api.github.com/repos/{repo}/actions/workflows/readiness.yml/runs?branch=main&event=schedule&per_page=20'
    request = Request(url, headers={'Authorization': 'Bearer '+os.environ['GH_TOKEN']})
    try:
        with urlopen(request, timeout=20) as response:
            rows = [r for r in json.load(response)['workflow_runs'] if r['id'] != run_id]
        now = datetime.now(timezone.utc)
        if os.environ['GITHUB_EVENT_NAME'] == 'schedule':
            # The current workflow has no final conclusion until this step finishes.
            with urlopen(Request(f'https://api.github.com/repos/{repo}/actions/runs/{run_id}',
                                 headers=request.headers), timeout=20) as response:
                current = json.load(response)
            current['conclusion'] = os.environ['PROBE_RESULT']
            rows.append(current)
        summary = report(rows, now)
    except (OSError, ValueError, KeyError, TypeError):
        summary = '## Hold invitations\nScheduled history unavailable. Check Actions before recruitment.'
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf8') as output:
        print(summary, file=output)
    print(summary)


if __name__ == '__main__':
    main()
