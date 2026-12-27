#!/bin/bash
# essai.sh <espece> <port> <pc|tel> : construit l'animal seul, joue son film, fait une planche. Ne touche pas au dépôt.
R=$(cd "$(dirname "$0")/../.." && pwd); S=${ESSAIS:-/tmp/peau-essais}; E=$1; P=$2; F=${3:-pc}; W=$S/prep/$E/essai; mkdir -p $W $S/prep/$E/vues
if [ ! -e $W/index.html ]; then for x in src sources docs public node_modules package.json tsconfig.json; do [ -e $R/$x ] && ln -sfn $R/$x $W/$x; done; mkdir -p $W/species; ln -sfn $R/species/$E $W/species/$E; cp $R/index.html $W/index.html
printf "import type { Animal } from '/src/animal';\nimport { $E } from '$R/species/$E';\nexport const animaux: Animal[] = [$E];\n" > $W/species/index.ts
cat > $W/vite.config.mjs <<V
export default { root: '$W', server: { port: $P, strictPort: true, host: '127.0.0.1', fs: { strict: false }, hmr: false }, resolve: { alias: [{ find: '../species', replacement: '$W/species/index.ts' }] }, cacheDir: '$W/.vite', optimizeDeps: { entries: ['index.html'] } }
V
fi
if ! curl -s -m 2 -o /dev/null http://127.0.0.1:$P/index.html; then (cd $W && setsid nohup $R/node_modules/.bin/vite --config $W/vite.config.mjs > $W/serveur.log 2>&1 < /dev/null &) ; for i in $(seq 20); do sleep .5; curl -s -m 2 -o /dev/null http://127.0.0.1:$P/index.html && break; done; fi
rm -f $S/prep/$E/vues/$E-$F-*.png; URL_FILM=http://127.0.0.1:$P/index.html timeout 100 node $R/tools/films/jouer.cjs $E $F $S/prep/$E/vues 6
montage $S/prep/$E/vues/$E-$F-*.png -tile $([ $F = pc ] && echo 4x || echo 8x) -geometry $([ $F = pc ] && echo 440x || echo 200x)+3+3 $S/prep/$E/vues/planche-$F.png && echo planche : $S/prep/$E/vues/planche-$F.png
