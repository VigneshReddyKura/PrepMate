"""Build core_company.json. Run: python question_source/build.py (from backend)."""
import importlib
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TARGET = HERE.parent / 'core_company.json'


def collect():
    sys.path.insert(0, str(HERE))
    import kit
    kit.TOPICS.clear()
    kit.ERRORS.clear()
    for name in ('quant', 'quant_more', 'reasoning', 'reasoning_more', 'verbal', 'reading', 'technical', 'extra'):
        if (HERE / (name + '.py')).exists():
            if name in sys.modules:
                importlib.reload(sys.modules[name])
            else:
                importlib.import_module(name)
    if kit.ERRORS:
        raise SystemExit('\n\n'.join(kit.ERRORS))
    return kit.TOPICS


def render(topics):
    return json.dumps(topics, ensure_ascii=False, indent=1) + '\n'


if __name__ == '__main__':
    topics = collect()
    for key, data in topics.items():
        levels = [q['difficulty'][0] for q in data['items']]
        print(f"{key:14}{len(levels):4}  F{levels.count('F')} I{levels.count('I')} C{levels.count('C')}")
    print('total', sum(len(t['items']) for t in topics.values()))
    TARGET.write_text(render(topics), encoding='utf8', newline='\n')
