import espece from './species.json';
import affirmations from './claims.json';
import tetines from './tetines.json';
import licences from './assets/licences.json';
import banques from './assets/voix.json';
import truie from './assets/truie.glb?url';
import tete from './assets/porcelet-tete.glb?url';
import couche from './assets/porcelet-couche.glb?url';
import debout from './assets/porcelet-debout.glb?url';
import mur from './assets/concrete_wall_008_diff.jpg?url';
import voixTruie from './assets/voix-truie.mp3?url';
import voixPorcelets from './assets/voix-porcelets.mp3?url';
import naitre from './chapitres/naitre.json';
import { Naitre, PLACEMENT } from './chapitres/naitre';
import { recette, type Animal } from '../../src/animal';
import { image, modele } from '../../src/engine/fichiers';
import { Maternite, QUALITES } from '../../src/scenes/maternite';

export const cochon: Animal = {
  id: 'cochon', nom: 'Cochon', espece: espece as unknown as Animal['espece'], affirmations: affirmations as Animal['affirmations'], licences,
  voix: { banques: banques as unknown as Animal['voix']['banques'], adresses: { truie: voixTruie, porcelets: voixPorcelets } },
  chapitres: [recette({
    id: 'naitre', textes: naitre, exposition: 1.6,
    charger: () => Promise.all([modele(truie), modele(tete), modele(couche), modele(debout), image(mur)]),
    decor: ([a, b, c, d, g], mobile) => new Maternite({ truie: a, tete: b, couche: c, debout: d, tetines, mur: g }, mobile ? QUALITES.mobile : QUALITES.haute, undefined, PLACEMENT),
    creer: (m, r, sens, son, cmd, sortie) => new Naitre(m, r, sens, son, cmd, sortie, tetines),
  })],
};
