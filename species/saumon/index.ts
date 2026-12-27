import espece from './species.json';
import affirmations from './claims.json';
import licences from './assets/licences.json';
import banques from './assets/voix.json';
import voix from './assets/voix.mp3?url';
import textes from './chapitres/film.json';
import { Saumon, raconter } from './chapitres/film';
import { recette, type Animal } from '../../src/animal';

export const saumon: Animal = {
  id: 'saumon', nom: 'Saumon', espece: espece as Animal['espece'], affirmations: affirmations as Animal['affirmations'], licences,
  voix: { banques: banques as Animal['voix']['banques'], adresses: { voix } },
  chapitres: [recette({ id: 'film', textes, exposition: 1.3, neuf: true, charger: async () => null, decor: (_, mobile) => new Saumon(mobile), creer: raconter })],
};
