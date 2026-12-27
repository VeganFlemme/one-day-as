# Étape suivante : construire le film de ton animal

Tu connais déjà ton animal et ton dossier. Construis maintenant une PREMIÈRE VERSION SIMPLE et complète de son film, dans /home/user/one-day-as/species/<espece>/. L'utilisateur veut la vue d'ensemble de tous les animaux ; on affinera plus tard. Vise l'essentiel : le ressenti et les sens. Ne passe pas de temps sur un détail.

1. Lis : docs/MODELE_CHAPITRE.md (mode d'emploi), src/engine/vecu.ts, src/scenes/atelier.ts, src/scenes/sens.ts, src/engine/son.ts, species/cochon/index.ts, species/cochon/chapitres/naitre.json, et l'exemple minimal /tmp/claude-0/s/773396537748/scratchpad/exemple/index.ts.txt.
2. Écris species/<espece>/ : species.json, claims.json, assets/ (voix.json, licences.json, sons en mp3 mono 64 kb/s, 600 Ko en tout au plus), chapitres/film.json, chapitres/film.ts, index.ts (exporte `<espece>: Animal`). voix.json : { "banque": { "fichier": "x.mp3", "voix": { "groupe": [[début, durée], ...] } } }. voix.json et licences.json ont aussi leur entrée dans licences.json (voir le cochon). Pour une boucle, choisis un passage régulier et fonds les bords.
3. Tes seules écritures dans le dépôt : species/<espece>/. NE TOUCHE À RIEN D'AUTRE (ni src/, ni species/index.ts, ni sources/) : d'autres agents travaillent en même temps. Laisse ta bibliographie dans ton dossier prep. S'il te manque quelque chose dans src/, écris-le toi-même dans ton film.ts, ou dis-le dans ta réponse finale. Aucune commande git.
4. Teste seul : copie /tmp/claude-0/s/773396537748/scratchpad/prep/essai.sh, elle lance un serveur à toi avec ton animal seul. Usage :
     bash /tmp/claude-0/s/773396537748/scratchpad/prep/essai.sh <espece> <port> pc     (puis tel)
   Elle joue tout le film, capture une image toutes les 6 s dans prep/<espece>/vues/ et fait une planche prep/<espece>/vues/planche-pc.png. Ports : abeille 4301, vache 4302, rat 4303, poule 4304, cachalot 4305, saumon 4306, poulpe 4307.
   Regarde VRAIMENT la planche (outil Read) aux deux formats, comme quelqu'un qui ne sait rien : comprend-on en 3 secondes où l'on est et ce qu'on sent ? L'image est-elle trop noire, vide, plastique, bouchée par un objet collé à l'œil ? Corrige, 3 à 5 passes au plus.
5. Vérifie les types : `cd /home/user/one-day-as && npx tsc --noEmit -p . | grep species/<espece>` ne doit rien afficher.

Pièges connus :
- Pas trop sombre : on doit distinguer les formes. Règle l'exposition (1 à 2) et une lampe principale. Le sol doit avoir de la matière.
- L'acuité réelle rend l'image très floue pour certaines espèces : r.flou (dans creer, avant ou après le Vecu) de 0,3 à 1 garde l'image lisible ; dis-le dans un fait « imagine ».
- Couleurs : la matrice transforme les couleurs humaines. Pour calculer deux pics de cônes : node tools/vision-matrix.mjs <court> <long>. Pour l'ultraviolet, peins directement tes matières en fausses couleurs, mets l'identité, et dis-le dans un fait « imagine ».
- Un commentaire // au milieu d'une longue ligne coupe tout ce qui suit.
- Pas de bouton d'action, pas de voix off, pas de musique, pas de sang, pas de visage humain, pas de texte à l'écran en dehors des phrases.
- « autresSens » : une ou deux fois dans le film, jamais tout du long. Un seul sens à la fois.
- Une phrase ne doit pas affirmer un ressenti comme établi. Le fait de la durée de vie sert à « fin ».

Réponse finale (10 lignes au plus) : ce qui marche, ce qui est raté ou approximatif, nombre de faits, taille des sons, ce qui manque dans src/.
