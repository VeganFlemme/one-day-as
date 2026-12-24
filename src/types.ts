export type Niveau = 'etabli' | 'probable' | 'imagine';
export interface Affirmation {
  id: string; niveau: Niveau; texte: string; explication: string;
  source?: string; passage?: string; population?: string; pays?: string; annee?: string; verifie?: string;
}
export interface Source { titre: string; auteur: string; annee: string; url: string; lu: string }
export type Vec3 = [number, number, number];
export type Intensite = 'doux' | 'realiste' | 'intense';

export interface Espece {
  id: string; nom: string; nomScientifique: string;
  vision: { champDegres: number; binoculaireDegres: number; acuiteDecimale: number; matriceCouleurs: number[][] };
  corps: { oeilDebout: number; oeilCouche: number; avantOeil: number; rayon: number; vitesse: number; museau: boolean };
  action: Record<string, string>;
  communication: {
    bouton: string; aide: string; reponse: string;
    court: { son: string; affirmation: string }; long: { son: string; affirmation: string };
  };
  affirmationsPerception: string[];
}
export interface Volume { os: string; a: Vec3; b: Vec3; ra: number; rb: number; sz: number }
export interface Pose { y: number; roulis: number; os: Record<string, Vec3> }
export interface Corps {
  maille: number; mailleLoin: number; fusion: number;
  os: { nom: string; parent: string | null; pos: Vec3 }[];
  volumes: Volume[];
  oreilles: { os: string; base: Vec3; longueur: number; largeur: number; direction: Vec3 };
  yeux: { os: string; pos: Vec3; r: number };
  narines: { os: string; pos: Vec3; r: number };
  queue: { os: string; a: Vec3; b: Vec3; r: number };
  couleurs: Record<'peau' | 'clair' | 'chaud' | 'sale', Vec3>;
  poses: Record<string, Pose>;
}
export interface Objet { type: string; pos: Vec3; angle?: number }
export interface Evenement { h: number; type: string; carte?: string; cote?: number; secondes?: Record<Intensite, number> }
export interface Journee {
  pays: string; resume: string; justification: string[];
  debut: number; fin: number; dureeSecondes: number;
  proportionsReference: { inactif: number; alimentation: number; autre: number };
  avertissement: string[];
  lumiere: { allumage: number; extinction: number };
  phases: { h: number; nom: string; actif: boolean }[];
  cartes: { h: number; id: string }[];
  evenements: Evenement[];
  toucher: Record<string, string>; contexte: Record<string, string>;
  lieu: {
    type: string; enclos: [number, number]; latte: number; fente: number;
    salle: { hauteur: number; couloir: number }; groupe: number; voisins: number;
    objets: Objet[]; ventilateurs: Vec3[];
    textures: { sol: string; solRelief: string; mur: string };
  };
  odeurs: { id: string; source: string; couleur: Vec3; nombre: number; force: number }[];
}
export interface PaquetEspece {
  espece: Espece; corps: Corps; affirmations: Affirmation[]; journee: Journee;
  licences: { fichier: string; titre: string; source: string; licence: string; modification: string }[];
  textures: Record<string, string>;
}
