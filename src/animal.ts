import type { Affirmation, Espece } from './types';
import type { Decor, Sortie } from './engine/chapitre';
import type { Commandes } from './engine/commandes';
import type { Banques, Son } from './engine/son';
import type { Regard } from './scenes/regard';
import type { Sens } from './scenes/sens';

// La fiche que chaque espèce remet au film. Rien d'autre ne change d'un animal à l'autre.

/** Ce que l'écran demande à une histoire, quelle que soit la façon dont elle est écrite. */
export interface Histoire { etape: string; t: number; calme: boolean; maj(dt: number): void; aller(e: string): void }
export interface Textes { titre: string; annonce: string; encore: string; phrases: Record<string, string[]>; fin: string[]; faits: string[] }
export interface Recette<F = unknown, M extends Decor = Decor> {
  id: string; textes: Textes; exposition: number; /** Reconstruire le décor à chaque entrée, si l'histoire l'abîme. */ neuf?: boolean;
  charger(): Promise<F>; decor(fichiers: F, mobile: boolean): M;
  creer(decor: M, r: Regard, sens: Sens, son: Son, cmd: Commandes, sortie: Sortie): Histoire;
}
export interface Animal {
  id: string; nom: string; espece: Pick<Espece, 'id' | 'nom' | 'nomScientifique' | 'vision'>; affirmations: Affirmation[]; licences: { fichier: string; titre: string; source: string; licence: string }[];
  voix: { banques: Banques; adresses: Record<string, string> }; chapitres: Recette[];
}
/** Vérifie les types d'une recette, puis les oublie : le film n'a pas à connaître ses fichiers. */
export const recette = <F, M extends Decor>(r: Recette<F, M>) => r as unknown as Recette;
