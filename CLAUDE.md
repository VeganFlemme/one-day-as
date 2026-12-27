# Dans sa peau : règles du projet

Répondre et écrire en français. Lire d'abord [docs/CAHIER_DES_CHARGES.md](docs/CAHIER_DES_CHARGES.md) : il fait foi. Ce fichier n'en est que le résumé. Nom public : « Dans sa peau » ; le dépôt reste `one-day-as`.

**But** : un film à la première personne, au casque, où l'on est l'animal du premier au dernier instant. **On vit et on ressent à sa place, on ne le contrôle pas** : l'histoire avance seule ; on tourne la tête et on peut fermer les yeux, rien d'autre. D'abord une version simple de tous les animaux, puis on affine. La qualité de l'image et du son est la priorité.

1. **La journée la plus probable** pour l'espèce, l'âge et le pays, ni édulcorée ni exagérée. Sans statistique, prendre le cas le mieux documenté et le dire. L'ennui et l'attente en font partie.
2. **Aucune affirmation sans source ouverte et lue.** Ne jamais inventer un chiffre, une citation ou une adresse. Sinon, écrire que la donnée n'a pas été trouvée.
3. **Trois niveaux** : établi, probable, imaginé. Le ressenti n'est jamais « établi ». Pendant l'expérience, peu de texte : une phrase courte à la fois. Niveaux et sources à la demande ou à la fin.
4. **Téléphone et ordinateur ensemble**, à chaque étape : même code, cadrage composé pour chaque format.
5. **Une vue lisible** : fenêtre normale par défaut, champ total de l'animal à certains moments seulement. Les sens arrivent un par un.
6. **Zéro euro par défaut.** Un achat se propose avec son prix et attend l'accord. Le dépôt est public : aucun fichier payant, aucune clé, aucune donnée personnelle.
7. **Rien de public sans accord explicite.** Dès 13 ans, pas de sang, abattage seulement dans un épilogue facultatif.
8. **Accessibilité** : sous-titres des sons, mouvements réduits, pause et sortie toujours possibles ; compréhensible sans le son.

## Méthode

- Messages courts, une seule chose à regarder, une seule question à la fois.
- Regarder soi-même les captures aux deux formats et corriger avant de montrer. Dire ce qui est raté ou non testé.
- Une branche et une pull request par étape, arrêt à la fin de chacune. Fusion seulement quand les contrôles passent et que l'étape est validée.

## État

Étapes 0 à 2 faites. Étape 3 en cours : les huit animaux ont chacun un film guidé, encore brut pour les sept nouveaux (vache, poule, abeille, rat, saumon, cachalot, poulpe). Restent la relecture de leurs faits, les finitions, puis le test par cinq personnes ([docs/TESTS.md](docs/TESTS.md)). Le modèle de chapitre commun est tiré de « Naître » : [docs/MODELE_CHAPITRE.md](docs/MODELE_CHAPITRE.md). `prototype.html` est l'ancien prototype, `direction.html` l'étude de l'étape 1. Espèces suivantes : [docs/ESPECES.md](docs/ESPECES.md). Leurs sens, leur intelligence, leurs liens et leurs ressentis : [docs/BIOLOGIE.md](docs/BIOLOGIE.md).

## Commandes

- `npm install` puis `npm run dev` : développement
- `npm run check` : contrôle des affirmations, sources et licences, puis des types
- `npm run build` : site statique dans `dist/`
- `npm run build:fichier` : une seule page HTML dans `dist-fichier/`, qui s'ouvre sans serveur
- `npm run build:etude` : l'étude visuelle en une seule page, dans `dist-etude/`
- `tools/blender/tout.sh` : refabrique la truie et les porcelets (Python 3.13 avec `bpy`, et `gltf-transform`)
- `node tools/vision-matrix.mjs 439 556` : matrice de couleurs pour deux pics de cônes

## Repères

- `src/engine/` et `src/senses/` ne nomment aucune espèce ; tout ce qui est propre à l'une d'elles est dans `species/<espece>/`.
- `src/scenes/` : décor et animaux de la case (`maternite.ts`), peau et soies (`peau.ts`), yeux humains ou de cochon (`regard.ts`).
- `src/film.ts` : écrans, réglages, boucle. `src/engine/chapitre.ts` : ce que tous les chapitres partagent. `src/animal.ts` : la fiche qu'une espèce remet au film. `species/cochon/chapitres/naitre.ts` : l'histoire, étape par étape. `src/scenes/sens.ts` : ondes, odeur, toucher.
- `species/cochon/chapitres/naitre.json` : phrases et faits du chapitre, chacun lié à `claims.json`.
- `index.html#essai&etape=tetee` ouvre une étape sans l'animer : `essai.avancerDe(dt)`, puis `essai.dessiner(dt)`.
- `direction.html#fixe=cochon&nu=1` fige l'image pour une capture ; `oeil=`, `vise=`, `fov=` déplacent la caméra.
- Un nouveau fait affiché va dans `claims.json`, sa référence dans `sources/bibliographie.json`.
- `prototype.html#essai` expose `window.essai` ; `jeu().avancerDe(dt)` et `dessiner(dt)` permettent de tester image par image.
- Pas de multi-échantillonnage sur la cible cubique : three.js ne le gère pas.
