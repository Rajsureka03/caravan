# Culture tab: 3D world landmarks

`culture3d.js` is the built bundle (three.js + the ten landmark scenes + page and viewer CSS). `build.py` inlines it
into `index.html` at `/*__CULTURE__*/`; the claude.ai artifact serves it as its own file, `culture3d.js`.

Sources: `culture.js` (Culture page, 3D viewer, stories, Day/Sunset/Night, tour), `models.js` (the landmarks, all built
from simple shapes in code), `style.css`, `thumbs.json` (card pictures rendered from the scenes).

Rebuild after editing (needs Node):

    npm install
    npx esbuild culture.js --bundle --format=iife --minify --loader:.css=text --target=es2019 --outfile=culture3d.js

To refresh the card pictures, render each scene with `CaravanCulture.snap(id)` in a browser and save the results
into `thumbs.json`, then rebuild.
