import type { Affirmation, Corps, Espece, Journee, PaquetEspece } from './types';

// Chaque dossier de species/ est découvert ici ; le moteur ne connaît aucune espèce par son nom.
const json = import.meta.glob('../species/**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const images = import.meta.glob('../species/*/assets/*.{jpg,png,webp}', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;

export function chargerEspece(id: string, pays: string): PaquetEspece {
  const base = `../species/${id}/`;
  const lire = <T>(f: string) => {
    const v = json[base + f];
    if (!v) throw new Error(`Fichier manquant : ${base}${f}`);
    return v as T;
  };
  const textures: Record<string, string> = {};
  for (const [k, v] of Object.entries(images)) if (k.startsWith(`${base}assets/`)) textures[k.split('/').pop()!] = v;
  return {
    espece: lire<Espece>('species.json'), corps: lire<Corps>('body.json'), affirmations: lire<Affirmation[]>('claims.json'),
    journee: lire<Journee>(`days/${pays}.json`), licences: lire<PaquetEspece['licences']>('assets/licences.json'), textures,
  };
}
