import type { Animal } from '../src/animal';
import { abeille } from './abeille';
import { cachalot } from './cachalot';
import { cochon } from './cochon';
import { poule } from './poule';
import { poulpe } from './poulpe';
import { rat } from './rat';
import { saumon } from './saumon';
import { vache } from './vache';

/** Les animaux à incarner, dans l'ordre de l'accueil. */
export const animaux: Animal[] = [cochon, vache, poule, abeille, rat, saumon, cachalot, poulpe];
