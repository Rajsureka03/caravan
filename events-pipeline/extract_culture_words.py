"""Re-extract culture word lists from the app's caravan-events.js into culture_words.json.

    python3 extract_culture_words.py
"""
import ast
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(HERE), 'caravan-events.js')


def grab(s, name):
    i = s.index('var %s = {' % name)
    j = i + len('var %s = ' % name)
    depth = 0
    for k in range(j, len(s)):
        if s[k] == '{':
            depth += 1
        elif s[k] == '}':
            depth -= 1
            if depth == 0:
                return s[j:k + 1]


def main():
    s = open(SRC, encoding='utf-8').read()
    out = {'_source': 'extracted from caravan-events.js (REGIONS, COMMUNITY, NOT_COMMUNITY, RELIGIOUS)'}
    for n in ('REGIONS', 'COMMUNITY'):
        t = re.sub(r'//[^\n]*', '', grab(s, n)).replace('null', 'None')
        out[n] = ast.literal_eval(t)
    out['NOT_COMMUNITY'] = re.search(r'var NOT_COMMUNITY = /(.*?)/i;', s).group(1)
    out['RELIGIOUS'] = re.search(r'var RELIGIOUS = /(.*?)/i;', s).group(1)
    with open(os.path.join(HERE, 'culture_words.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print('wrote culture_words.json: %d countries' % len(out['COMMUNITY']))


if __name__ == '__main__':
    main()
