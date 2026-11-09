"""Explicit retention maintenance. Preview by default; never deletes saved preparation."""
import argparse
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client, ClientOptions

def maintain(db, apply=False, now=None):
    now=now or datetime.now(timezone.utc)
    report={'applied':apply,'cutoff':(now-timedelta(days=90)).isoformat(),'tables':{}}
    for table,column,cutoff in [('pilot_events','occurred_at',report['cutoff']),('ai_calls','created_at',report['cutoff']),('app_requests','created_at',report['cutoff']),('security_buckets','expires_at',now.isoformat())]:
        count=db.table(table).select('*',count='exact',head=True).lt(column,cutoff).execute().count
        report['tables'][table]={'eligible':count}
        if apply:
            # Same server-side predicate, so concurrent new rows cannot be removed.
            db.table(table).delete().lt(column,cutoff).execute()
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--apply',action='store_true');args=parser.parse_args()
    load_dotenv(Path(__file__).with_name('.env'))
    db=create_client(os.environ['SUPABASE_URL'],os.environ['SUPABASE_SECRET_KEY'],options=ClientOptions(auto_refresh_token=False,persist_session=False))
    print(json.dumps(maintain(db,args.apply),indent=2))
