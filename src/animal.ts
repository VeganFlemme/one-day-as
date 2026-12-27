import type { Affirmation, Espece } from './types';
import type { Chapitre, Decor, Sortie } from './engine/chapitre';
import type { Commandes } from './engine/commandes';
import type { Banques, Son } from './engine/son';
import type { Regard } from './scenes/regard';
import type { Sens } from './scenes/sens';

// La fiche que chaque espèce remet au film. Rien d'autre ne change d'un animal à l'autre.

export interface Textes { titre: string; annonce: string; encore: string; gestes: { agir: string; voix: string }; phrases: Record<string, string[]>; fin: string[]; faits: string[] }
export interface Recette<F = unknown, M extends Decor = Decor> {
  id: string; textes: Textes; exposition: number;
  charger(): Promise<F>; decor(fichiers: F, mobile: boolean): M;
  creer(decor: M, r: Regard, sens: Sens, son: Son, cmd: Commandes, sortie: Sortie): Chapitre;
}
export interface Animal {
  id: string; espece: Espece; affirmations: Affirmation[]; licences: { fichier: string; titre: string; source: string; licence: string }[];
  voix: { banques: Banques; adresses: Record<string, string> }; chapitres: Recette[];
}
/** Vérifie les types d'une recette, puis les oublie : le film n'a pas à connaître ses fichiers. */
export const recette = <F, M extends Decor>(r: Recette<F, M>) => r as unknown as Recette;
