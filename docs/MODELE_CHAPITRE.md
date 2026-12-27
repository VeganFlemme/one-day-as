# Fabriquer un chapitre, pour n'importe quel animal

Un chapitre décrit son histoire. Tout le reste est commun.

## Ce qui est déjà fait pour tous

`src/engine/chapitre.ts` donne à chaque animal :

- un cœur et un souffle toujours audibles, qui suivent l'effort ;
- la tête qui tourne et la marche, qui dérive un peu vers l'odeur pour que personne ne se perde ;
- la brume d'odeur, les sons qui se voient (onde, sous-titre, lueur au bord), le toucher ;
- « Fermer les yeux » ;
- une phrase à la fois, avec le temps de la lire ;
- les mouvements réduits.

`src/film.ts` donne les écrans, la pause, les réglages, la qualité automatique, les sources et les crédits.

## Ce qu'une espèce apporte, dans `species/<espece>/`

| Fichier | Contenu |
|---|---|
| `species.json` | sa vision : couleurs, netteté, champ |
| `claims.json` | ses faits, avec niveau et source |
| `assets/` | modèles, sons, `licences.json` |
| `chapitres/<nom>.json` | annonce, noms des gestes, phrases, fin, faits montrés |
| `chapitres/<nom>.ts` | l'histoire |
| `index.ts` | la fiche qui rassemble tout (`src/animal.ts` en donne la forme) |

La fiche s'ajoute à la liste `animaux` de `src/film.ts`. `index.html#animal=cochon&chapitre=naitre` ouvre un chapitre précis.

## Écrire l'histoire

Étendre `Chapitre`. Sept choses à écrire :

| Méthode | Question |
|---|---|
| `scenario(dt)` | Que se passe-t-il à chaque étape ? |
| `but()` | Où l'odeur mène-t-elle ? |
| `source()` | D'où vient-elle ? |
| `odeurVisible()` | Se voit-elle beaucoup, de 0 à 1 ? |
| `agir()` | Que fait son corps : téter, fouiller, butiner ? |
| `parler()` | Que se passe-t-il quand il appelle ? |
| `aller(etape)` | Comment ouvrir directement une étape, pour les essais ? |

Les mesures du corps (hauteur de l'œil, rayon, foulée, cœur) sont données au départ. Le reste a une valeur par défaut, à remplacer seulement si ce corps le demande : `vitesse`, `hauteur`, `pouls`, `peutMarcher`, `regardLibre`, `decor`, `autres`.

`species/cochon/chapitres/naitre.ts` sert d'exemple.

## Règles d'écriture

- Rien n'arrive jamais trop tard : si la personne ne fait rien, l'histoire l'appelle et attend.
- On ne tourne jamais la tête contre sa volonté : vérifier `sansRegarder()`.
- Chaque phrase renvoie à un fait de `claims.json`, sinon la compilation échoue.

## Pas encore prévu

- Voler, nager ou plonger : la marche se fait au sol.
- Les briques propres à d'autres sens (ultraviolet, clics qui dessinent les formes, courants d'eau, organe qui explore), listées à la fin de [BIOLOGIE.md](BIOLOGIE.md).
- Le choix entre plusieurs yeux à l'accueil.
- Le modèle n'a servi qu'à un seul animal : le deuxième dira ce qu'il lui manque.
