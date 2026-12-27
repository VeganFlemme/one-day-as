import espece from './species.json';
import affirmations from './claims.json';
import licences from './assets/licences.json';
import banques from './assets/voix.json';
import voix from './assets/voix.mp3?url';
import textes from './chapitres/film.json';
import { Cachalot, raconter } from './chapitres/film';
import { recette, type Animal } from '../../src/animal';

export const cachalot: Animal = {
  id: 'cachalot', nom: 'Cachalot', espece: espece as Animal['espece'], affirmations: affirmations as Animal['affirmations'], licences,
  voix: { banques: banques as Animal['voix']['banques'], adresses: { voix } },
  chapitres: [recette({ id: 'film', textes, exposition: 1.4, neuf: true, charger: async () => null, decor: (_, mobile) => new Cachalot(mobile), creer: raconter })],
};
