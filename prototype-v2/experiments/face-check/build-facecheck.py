# EXPERIMENT (Nov 23, 2026): builds a face-check preview of Caravan v2 that is NOT deployed.
# Reads ../../index.html (the normal build output), adds facecheck.css + facecheck.js, writes ./index.html here.
# preview-site/build-site.sh only copies prototype-v2/index.html, so nothing in this folder reaches the public site.
import os
d = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(d, '..', '..', 'index.html'), encoding='utf-8').read()
css = open(os.path.join(d, 'facecheck.css'), encoding='utf-8').read()
js = open(os.path.join(d, 'facecheck.js'), encoding='utf-8').read().replace('</', '<\\/')
i = src.find('</head>'); j = src.rfind('</body>')
assert i > 0 and j > 0, 'index.html has no </head> or </body>'
out = src[:i] + '<style id="fc-css">' + css + '</style>\n' + src[i:j] + '<script id="fc-js">' + js + '</script>\n' + src[j:]
open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(out)
print('face-check preview built:', os.path.join(d, 'index.html'), len(out))
