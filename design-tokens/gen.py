#!/usr/bin/env python3
"""Turn design-tokens/liquid-glass.json into the two token files (deterministic: same JSON, same bytes).
  prototype-v2/redesign/~~h-liquid-tokens.css      old app: Navy (dark) on :root, light under html[data-theme="light"]
  caravan-next/apps/web/app/liquid-tokens.css      new app: white glass (light) only; scheme night kept in the JSON, unused
  caravan-next/apps/web/lib/liquid.ts              motion values for Framer Motion
Both CSS files carry the same fallbacks, written at the variable level, so every rule that reads a --lg-* variable
goes solid without blur when transparency is reduced, backdrop-filter is missing, or contrast is raised."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = json.load(open(os.path.join(ROOT, 'design-tokens', 'liquid-glass.json')))
PAIRED = ['solid', 'solid2', 'canvas', 'ink', 'ink2', 'accent', 'focus', 'edge', 'edgeStrong', 'specular', 'rimTopLeft', 'rimBottomRight', 'shadow1', 'shadow2', 'contrastEdge']
kebab = lambda s: ''.join('-' + c.lower() if c.isupper() else c for c in s)

def scheme(mode):
    out = []
    for name, t in T['tiers'].items():
        out.append(f'--lg-{name}-fill: {t[mode]};')
        out.append(f"--lg-{name}-blur: blur({t['blur']}) saturate({t['saturate']});")
    out += [f'--lg-{kebab(k)}: {T[k][mode]};' for k in PAIRED]
    return out

def fixed():
    out = [f'--lg-r-{k}: {v};' for k, v in T['radius'].items()]
    m = T['motion']
    out += [f"--lg-ease: {m['ease']};", f"--lg-snap: {m['snap']};", f"--lg-fast: {m['fast']};", f"--lg-base: {m['base']};", f"--lg-slow: {m['slow']};",
            f"--lg-perspective: {T['perspective']};"]
    return out

def fallbacks(sel):
    solid = []
    for name in T['tiers']:
        solid += [f'--lg-{name}-fill: var(--lg-solid);', f'--lg-{name}-blur: none;']
    s = ' '.join(solid)
    return [
        f'@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {{ {sel} {{ {s} }} }}',
        f'@media (prefers-reduced-transparency: reduce) {{ {sel} {{ {s} }} }}',
        f'@media (prefers-contrast: more) {{ {sel} {{ {s} --lg-edge: var(--lg-contrast-edge); --lg-edge-strong: var(--lg-contrast-edge); --lg-specular: transparent; }} }}',
        f'@media (forced-colors: active) {{ {sel} {{ {s} --lg-edge: CanvasText; --lg-edge-strong: CanvasText; --lg-specular: transparent; --lg-shadow1: none; --lg-shadow2: none; }} }}',
    ]

HEAD = '/* GENERATED from design-tokens/liquid-glass.json by design-tokens/gen.py. Do not edit by hand. */\n'
def block(sel, lines): return sel + ' {\n  ' + '\n  '.join(lines) + '\n}\n'

old = HEAD + '@layer cv-system {\n' + block(':root', scheme('dark') + fixed()) + block('html[data-theme="light"]', scheme('light')) + \
      '\n'.join(fallbacks(':root, html[data-theme="light"]')) + '\n}\n'
new = HEAD + block(':root', scheme('light') + fixed()) + '\n'.join(fallbacks(':root')) + '\n'
sp = T['motion']['spring']
ts = HEAD.replace('/*', '//').replace(' */', '') + \
     f"export const lgSpring = {{ type: 'spring', stiffness: {sp['stiffness']}, damping: {sp['damping']}, mass: {sp['mass']} }} as const;\n" + \
     f"export const lgEase = [{T['motion']['ease'][13:-1]}] as const;\n" + \
     f"export const lgPerspective = {int(T['perspective'][:-2])};\n"

for path, text in [('prototype-v2/redesign/~~h-liquid-tokens.css', old), ('caravan-next/apps/web/app/liquid-tokens.css', new), ('caravan-next/apps/web/lib/liquid.ts', ts)]:
    with open(os.path.join(ROOT, path), 'w', encoding='utf-8') as f: f.write(text)
    print('wrote', path)
