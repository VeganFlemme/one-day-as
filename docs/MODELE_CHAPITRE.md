# Fabriquer le film d'un animal

On vit à la place de l'animal, on ne le contrôle pas. Le film avance tout seul, 70 à 90 secondes. On tourne la tête, rien d'autre. Les autres sens se dessinent **par-dessus** ce que l'animal voit, un à la fois.

## Les fichiers, dans `species/<espece>/`

| Fichier | Contenu |
|---|---|
| `species.json` | `id`, `nom`, `nomScientifique`, `vision` : champ, acuité décimale (30 cycles par degré = 1), matrice de couleurs |
| `claims.json` | ses faits, avec niveau et source ; les sources vont dans `sources/bibliographie.json` |
| `assets/` | sons, images, modèles, `voix.json` (repères des sons) et `licences.json` (une entrée par fichier) |
| `chapitres/film.json` | `titre`, `annonce`, `encore`, `phrases` (`clé: [texte, identifiant du fait]`), `fin` (2 phrases et le fait de la durée de vie), `faits` |
| `chapitres/film.ts` | la scène (étend `Plateau`) et le scénario (rend un `Vecu`) |
| `index.ts` | la fiche `Animal` ; elle s'ajoute à `species/index.ts` |

## Le scénario (`src/engine/vecu.ts`)

- `cles` : à l'instant `t`, l'œil est en `p` et regarde `vers`. Le mouvement entre deux clés est continu. Rester lent : un tour brusque donne la nausée, surtout plus tard avec un casque de réalité virtuelle.
- `corps` : période du cœur et du souffle en secondes, `allure` (`pas`, `vol`, `nage`, `aucune`).
- `moments` : ce qui arrive, à la seconde près. Outils de `f` : `phrase(clé, durée)`, `autresSens(0 à 1, durée)`, `onde(point, couleur, force, sous-titre)`, `odeur(points, force, couleur)`, `toucher(force)`, `ouvrirChamp(1 à 1,6, durée)`, `chaleur(k)`, `plusTard(s, ...)`, `sousTitre(texte)`.
- `chaque(dt, t, f, k)` : à chaque image, ce qui bouge. `k` vaut 0,25 quand la personne a demandé moins de mouvement.
- `sens.echo(1)` : l'onde ne laisse que des points de lumière (écholocalisation). `sens.allure(v)` : vitesse des ondes.
- `son` : `voix(banque, groupe, point, {gain, hauteur})`, `boucle(banque, groupe, gain, point)`, `bourdon(fréquence, gain, point)`, `rumeur(fréquence, q, gain, point)`, `souffle`, `note`, `metal`, `ouvrir(fréquence, durée)` pour étouffer (sous l'eau).

- `coupe: true` sur une clé : on arrive d'un coup dans un autre lieu, dans le noir. `f.porter(groupe)`, dans `chaque`, attache des formes à la tête (museau, bras, antennes) : x à droite, y en haut, -z devant.

## Les formes (`src/scenes/atelier.ts`)

`matiere` (peau, roche, bois, sans image), `corps` (sections le long de +z), `tube`, `bossuer`, `fondre`, `Foule` (des centaines de corps en un dessin), `jambes` et `main` (les humains), `particules`, `lampe` (avec ombre), `poisson` et `nageuse` (corps qui ondulent), `surface` (l'eau vue d'en dessous), `hasard`, `Plateau`.

## Échelle

Construire à la taille de l'œil, pas en mètres réels : le corps de l'animal fait 0,3 à 1 unité, le décor tient dans 14 unités (`loin` pour davantage). Les ondes, l'odeur et le son spatial sont réglés pour cette échelle.

## Règles

- Première sensation en moins de 5 secondes. Une phrase courte à la fois, 6 à 9 en tout.
- L'image se comprend en 3 secondes, en portrait comme en paysage : le sujet reste au centre.
- Les humains : bottes, gants, mains, ombres. Pas de visage, pas de caricature. Pas de sang.
- Chaque phrase renvoie à un fait de `claims.json`, sinon la compilation échoue.
- Moins de 150 dessins et 300 000 triangles par image ; ombres d'une seule lampe.

« Naître » (cochon) est plus ancien : il utilise `src/engine/chapitre.ts`, un chapitre dont la marche suit l'odeur.
