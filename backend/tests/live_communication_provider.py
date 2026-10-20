"""Opt-in Gemini checks using only locally generated synthetic speech."""
import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path


def run(report_path):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from communication_assessment import assess_audio
    from main import generate_communication
    directory = Path(__file__).resolve().parents[1] / '.test-audio'
    topic = 'Explain a project you built to someone without a technical background.'
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'audio_source': 'Local Windows synthetic speech; no human recordings', 'samples': {}, 'checks': []}
    def check(name, passed):
        report['checks'].append({'name': name, 'passed': bool(passed)})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)
    try:
        for name in ['first','improved','unrelated','first_repeat']:
            data = (directory / (('first' if name == 'first_repeat' else name) + '.wav')).read_bytes()
            result = assess_audio(data, topic, generate_communication)
            report['samples'][name] = result
            check(name + ': grounded score and transcript', 0 <= result['score'] <= 100 and len(result['transcript']) > 20)
            print(f"{name}: score={result['score']}, words={result['metrics']['word_count']}", flush=True)
        samples = report['samples']
        relevance = lambda key: samples[key]['categories'][0]['points']
        check('Relevant answer receives more relevance points than unrelated speech', relevance('improved') > relevance('unrelated') + 10)
        check('More specific answer scores at least as well as vague first attempt', samples['improved']['score'] >= samples['first']['score'])
        check('Repeat score variation within 15 points for this sample', abs(samples['first']['score'] - samples['first_repeat']['score']) <= 15)
    except Exception as error:
        report['execution_error'] = type(error).__name__
        if type(error) is ValueError:
            report['validation_error'] = str(error)
            print('Validation: ' + str(error), flush=True)
        if hasattr(error, 'code'):
            report['provider_code'] = error.code
            message = str(getattr(error, 'message', ''))
            for key in ['GEMINI_API_KEY','SUPABASE_SECRET_KEY']:
                if os.environ.get(key): message = message.replace(os.environ[key], '[redacted]')
            report['provider_message'] = message[:500]
            print(f"Provider {error.code}: {message[:500]}", flush=True)
        check('Provider pipeline completed', False)
    finally:
        Path(report_path).write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    return 0 if all(item['passed'] for item in report['checks']) else 1


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', action='store_true')
    parser.add_argument('--report', default='../docs/communication-provider-2026-10-20.json')
    args = parser.parse_args()
    if not args.run: parser.error('Use --run to send synthetic audio to Gemini and consume provider quota.')
    raise SystemExit(run(args.report))
