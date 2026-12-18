"""Read-only release identity probe. Does not prove auth, SMTP, RLS or AI availability."""
import argparse
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import httpx

class ReleaseMeta(HTMLParser):
    release=None
    def handle_starttag(self,tag,attrs):
        values=dict(attrs)
        if tag=='meta' and values.get('name')=='prepmate-release':self.release=values.get('content')

def probe(api,frontend):
    results={'checked_at':datetime.now(timezone.utc).isoformat(),'expected_release':'placement-v2','api':api,'frontend':frontend,'checks':[]}
    with httpx.Client(timeout=30,follow_redirects=True) as client:
        for name,url,kind in [('Backend release identity',api.rstrip('/')+'/health','api'),('Frontend release identity',frontend,'web'),('Recovery deep link',frontend.rstrip('/')+'/reset-password','web')]:
            try:
                response=client.get(url)
                if kind=='api':
                    body = response.json() if response.status_code == 200 else {}
                    version = body.get('release')
                    results['checks'].append({'name':'Quick practice enabled','passed':body.get('quick_interview') is True})
                else:parser=ReleaseMeta();parser.feed(response.text);version=parser.release
                passed=response.status_code==200 and version==results['expected_release']
                results['checks'].append({'name':name,'passed':passed,'status':response.status_code,'release':version})
            except Exception as error:results['checks'].append({'name':name,'passed':False,'error_class':type(error).__name__})
    results['release_matches']=all(c['passed'] for c in results['checks'])
    return results

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--api',required=True);parser.add_argument('--frontend',required=True);parser.add_argument('--report',type=Path);args=parser.parse_args()
    report=probe(args.api,args.frontend)
    if args.report:args.report.write_text(json.dumps(report,indent=2))
    print(json.dumps(report,indent=2))
    if not report['release_matches']:raise SystemExit(1)
