# Une journée de… : règles du projet

Répondre et écrire en français. Le cahier des charges complet fait foi ; ces règles priment.

1. **La journée la plus probable.** Montrer la journée statistiquement la plus probable pour l'espèce et le pays. Sans statistique, prendre le cas le mieux documenté et le dire à l'écran.
2. **Ni édulcorer, ni exagérer.** L'ennui et l'attente font partie de l'expérience.
3. **Aucune affirmation sans source ouverte et lue.** Ne jamais inventer un chiffre, une citation ou une adresse. Sinon, écrire que la donnée n'a pas été trouvée.
4. **Trois niveaux toujours visibles** : établi, probable, imaginé. Le ressenti n'est jamais « établi ».
5. **Zéro euro** de ressources et de services.

Autres décisions : abattage dans un épilogue facultatif, jamais dans la journée ; dès 13 ans ; intensité « Doux » par défaut ; téléphone d'abord ; rien n'est mis en ligne sans l'accord du porteur du projet ; arrêt à la fin de chaque étape.

## Commandes

- `npm install` puis `npm run dev` : développement
- `npm run check` : contrôle des affirmations, sources et licences, puis des types
- `npm run build` : site statique dans `dist/`
- `npm run build:fichier` : une seule page HTML dans `dist-fichier/`, qui s'ouvre sans serveur
- `node tools/vision-matrix.mjs 439 556` : matrice de couleurs pour deux pics de cônes

## Repères

- `src/engine/` et `src/senses/` ne nomment aucune espèce ; tout ce qui est propre à l'une d'elles est dans `species/<espece>/`.
- Un nouveau fait affiché va dans `claims.json`, sa référence dans `sources/bibliographie.json`.
- L'adresse terminée par `#essai` expose `window.essai` ; `jeu().avancerDe(dt)` et `dessiner(dt)` permettent de tester image par image.
- Pas de multi-échantillonnage sur la cible cubique : three.js ne le gère pas.
