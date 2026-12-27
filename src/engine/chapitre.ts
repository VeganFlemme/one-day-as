import * as THREE from 'three';
import type { Regard } from '../scenes/regard';
import type { Sens } from '../scenes/sens';
import type { Commandes, Geste } from './commandes';
import { vibrer, type Son } from './son';
import { chemin } from './chemin';

// Ce que tous les chapitres ont en commun, quelle que soit l'espèce : un corps qui bat et respire, une tête qui tourne,
// une marche qui dérive vers l'odeur, des sons qui se voient, les yeux qu'on ferme, une phrase à la fois.
// Un chapitre décrit seulement son histoire et ce que son corps a de particulier. Voir docs/MODELE_CHAPITRE.md.

export interface Sortie {
  phrase(cle: string | null, duree?: number): void; sousTitre(texte: string, cote: number): void; bouton(b: 'agir' | 'voix' | 'yeux', visible: boolean, insister?: boolean): void;
  yeux(fermes: boolean): void; aide(a: 'avancer' | null): void; bord(cote: number, force: number): void; fin(): void;
}
/** Ce que l'écran a besoin de savoir d'un décor. */
export interface Decor { scene: THREE.Scene; hauteurEcran(h: number): void }
/** Les mesures du corps, en mètres. */
export interface Corps { oeil: number; rayon: number; foulee: number; effortCoeur: [number, number]; frequenceCoeur: number }
export interface Pouls { periode: number; force: number; frequence?: number; eclat: number; vibration?: number; souffle: boolean }

export const S = THREE.MathUtils.smoothstep, D = THREE.MathUtils.damp, C = THREE.MathUtils.clamp;
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export abstract class Chapitre<E extends string = string> {
  etape: E; t = 0; total = 0; p = new THREE.Vector3(); cap = 0; tangage = 0; calme = false; fermes = false;
  protected marche = 0; protected pas = 0; protected immobile = 0; protected touche = 0; protected roulis = 0; protected battre = 0; protected route: THREE.Vector3[] = []; protected routeT = 9; protected v = new THREE.Vector3();
  private coeurT = 0; private souffleT = 0; private dernierChoc = -9; private fait = new Set<string>(); private suite: { t: number; f: () => void }[] = []; private phraseT = -9;

  constructor(debut: E, protected corps: Corps, protected libre: (x: number, z: number, r: number) => boolean, protected r: Regard, protected sens: Sens, protected son: Son, protected cmd: Commandes, protected s: Sortie) { this.etape = debut; }

  // À écrire pour chaque chapitre.
  /** L'histoire : ce qui arrive à chaque étape. */
  protected abstract scenario(dt: number): void;
  /** Va directement à une étape : pour les essais et les captures. */
  abstract aller(e: E): void;
  /** Où l'odeur mène, d'où elle vient, et combien elle se voit (0 à 1). */
  protected abstract but(): THREE.Vector3;
  protected abstract source(): THREE.Vector3;
  protected abstract odeurVisible(): number;
  protected abstract agir(): void;
  protected abstract parler(): void;

  // À remplacer seulement si le corps ou la scène le demande.
  protected regardLibre() { return true; }
  protected peutMarcher() { return true; }
  protected vitesse() { return 0.13; }
  protected balancement() { return 1; }
  /** Tremblement ajouté au roulis de la tête ; petit va-et-vient ajouté à sa position. */
  protected frisson() { return 0; }
  protected vaEtVient(_k: number) { return 0; }
  protected hauteur() { return this.corps.oeil; }
  protected chaleur() { return 0; }
  protected effort() { return this.marche * 0.5 + this.touche * 0.3; }
  protected pouls(effort: number): Pouls { const [repos, plus] = this.corps.effortCoeur; return { periode: repos - plus * effort, force: 0.13 + 0.09 * effort, frequence: this.corps.frequenceCoeur, eclat: 0.5, souffle: true }; }
  /** Les autres animaux, le décor, la place du corps, son propre corps à l'écran. */
  protected autres(_dt: number) {}
  protected decor(_dt: number, _k: number) {}
  protected placer(_dt: number) {}
  protected monCorps(_h: number) {}
  protected yeuxFermes() {}
  protected fini() { return false; }

  passer(e: E) { this.etape = e; this.t = 0; this.immobile = 0; this.routeT = 9; }
  geste(g: Geste) {
    if (this.fini() || g === 'pause') return;
    if (g === 'yeux') { if (this.r.paupieres > 0.9) return; this.fermes = !this.fermes; this.s.yeux(this.fermes); this.s.phrase(null); this.s.bouton('yeux', true, false); this.son.souffle(null, 260, 0.6, 0.12, 0.25, 0.6); vibrer(12); if (this.fermes) this.yeuxFermes(); }
    if (g === 'voix') this.parler();
    if (g === 'agir') this.agir();
  }

  // Les outils de l'histoire.
  /** Ne fait la chose qu'une fois. */
  protected une(cle: string, f: () => void) { if (this.fait.has(cle)) return false; this.fait.add(cle); f(); return true; }
  protected dejaFait(...cles: string[]) { for (const c of cles) this.fait.add(c); }
  protected plusTard(d: number, f: () => void) { this.suite.push({ t: this.total + d, f }); }
  /** Une phrase à la fois, et le temps de la lire : la suivante attend. */
  protected dire(cle: string, duree: number) { this.une('p-' + cle, () => { const a = Math.max(0, this.phraseT + 3.8 - this.total); this.phraseT = this.total + a; this.plusTard(a, () => this.s.phrase(cle, duree)); }); }
  /** Un son que l'on voit : onde, sous-titre, et lueur au bord si sa source est hors champ. */
  protected entendre(texte: string, p: THREE.Vector3, couleur: number, force: number) { const c = this.cote(p); this.sens.onde(p, couleur, force); this.s.sousTitre(texte, c); if (Math.abs(c) > this.demiChamp()) this.s.bord(Math.sign(c), force); }
  /** Angle vers un point ; positif à gauche. */
  protected cote(p: THREE.Vector3) { return angle(Math.atan2(p.x - this.p.x, p.z - this.p.z) - this.cap); }
  private demiChamp() { return Math.atan(Math.tan(THREE.MathUtils.degToRad(this.r.camera.fov / 2)) * this.r.camera.aspect); }
  /** Temps écoulé depuis que la personne a tourné la tête : on ne guide jamais son regard contre elle. */
  protected sansRegarder() { return performance.now() / 1000 - this.cmd.dernierRegard; }

  private marcher(dt: number, avant: number, cote: number) {
    const v = this.peutMarcher() ? Math.min(1, Math.hypot(avant, cote)) : 0, vitesse = this.vitesse(); this.marche = D(this.marche, v, 6, dt); if (this.marche < 0.02) return void (this.immobile += dt);
    if (v) this.immobile = 0; const hesite = this.calme ? 1 : 0.8 + 0.3 * Math.sin(this.pas * 2); let c = this.cap + Math.atan2(-cote, avant || (cote ? 0 : 1)); if (v && avant > 0 && this.route.length > 2) { // il dérive un peu vers l'odeur : personne ne se perd
      const q = this.route[Math.min(4, this.route.length - 1)], vers = angle(Math.atan2(q.x - this.p.x, q.z - this.p.z) - this.cap); if (Math.abs(vers) < 1.9) c += vers * 0.55; if (this.sansRegarder() > 0.35 || this.cmd.tactile) this.cap += C(vers, -1, 1) * dt * 1.5 * v;
    }
    const d = vitesse * hesite * this.marche * dt, x = Math.sin(c) * d, z = Math.cos(c) * d, r = this.corps.rayon, avantX = this.p.x, avantZ = this.p.z;
    if (this.libre(this.p.x + x, this.p.z + z, r)) { this.p.x += x; this.p.z += z; } else { let ok = false; for (const a of [0.5, -0.5, 1, -1, 1.45, -1.45]) { const u = Math.sin(c + a) * d, w = Math.cos(c + a) * d; if (this.libre(this.p.x + u, this.p.z + w, r)) { this.p.x += u; this.p.z += w; ok = true; break; } } if (!ok && !this.libre(this.p.x, this.p.z, r)) { this.p.x += x; this.p.z += z; } if (this.total - this.dernierChoc > 1.6) { this.dernierChoc = this.total; this.son.souffle(null, 190, 0.8, 0.3, 0.3, 0.7); this.touche = 0.7; vibrer(18); } }
    const fait = Math.hypot(this.p.x - avantX, this.p.z - avantZ), av = this.pas; this.pas += fait / this.corps.foulee; if (Math.floor(this.pas / Math.PI) !== Math.floor(av / Math.PI)) this.son.souffle(null, 1500, 1.5, 0.09, 0.05, 0.6);
  }
  /** Le corps, toujours audible : son cœur, son souffle. */
  private battements(dt: number) {
    const e = this.effort(), b = this.pouls(e); this.coeurT -= dt; this.souffleT -= dt; if (this.coeurT < 0) { this.coeurT = b.periode; this.son.coeur(b.force, b.frequence); this.battre = b.eclat; if (b.vibration) vibrer(b.vibration); }
    if (b.souffle && this.souffleT < 0) { const d = 0.75 - 0.3 * e; this.souffleT = d * 2; this.son.souffle(null, 950, 0.7, 0.1 + 0.09 * e, d * 0.8, 1.5); this.plusTard(d, () => this.son.souffle(null, 700, 0.7, 0.08 + 0.07 * e, d * 0.9, 0.6)); } this.battre = Math.max(0, this.battre - dt * 2.4);
  }
  /** L'odeur dérive depuis sa source, le long du chemin libre. */
  private odeur(dt: number) {
    this.routeT += dt; if (this.routeT > 0.4) { this.routeT = 0; this.route = chemin(this.libre, this.p, this.but(), 0.05); const R = this.route.length > 1 ? this.route : [this.p, this.but()], n = (u: number) => R[Math.round(u * (R.length - 1))].clone().setY(0.09 + 0.03 * Math.sin(u * 7)); this.sens.odeur([this.source().clone(), n(0.8), n(0.6), n(0.4), n(0.2), n(0).setY(0.06)], this.sens.forceOdeur); }
    this.sens.forceOdeur = D(this.sens.forceOdeur, this.odeurVisible() * (this.fermes ? 1.7 : 1), 2.5, dt);
  }

  maj(dt: number) {
    this.t += dt; this.total += dt; const r = this.r, k = this.calme ? 0.25 : 1, L = this.cmd.lire(), cam = r.camera; for (const b of this.suite.filter((x) => x.t <= this.total)) { this.suite.splice(this.suite.indexOf(b), 1); b.f(); }
    const rad = THREE.MathUtils.degToRad(cam.fov) / innerHeight; if (this.regardLibre()) { this.cap = this.cap - L.dx * rad * 1.05; this.tangage = C(this.tangage - L.dy * rad, -0.7, 0.75); }
    this.battements(dt); this.scenario(dt); this.marcher(dt, this.cmd.avant, this.cmd.cote); this.autres(dt); this.odeur(dt); this.decor(dt, k); this.placer(dt);
    // Où sont mes yeux.
    this.roulis = D(this.roulis, this.calme ? 0 : Math.sin(this.pas) * 0.05 * this.marche * this.balancement() + this.frisson(), 12, dt); this.touche = Math.max(0, this.touche - dt * 1.8);
    const h = this.hauteur(), tr = this.calme ? 0 : this.touche * 0.006; cam.position.set(this.p.x + tr * Math.sin(this.total * 71) + this.vaEtVient(k), h + Math.abs(Math.sin(this.pas)) * 0.004 * this.marche * k + Math.sin(this.total * 2.4) * 0.0012 * k, this.p.z + tr * Math.cos(this.total * 63));
    cam.rotation.set(this.tangage + Math.sin(this.total * 0.6) * 0.005 * k, this.cap + Math.PI, this.roulis, 'YXZ'); this.monCorps(h);
    this.sens.maj(dt, cam.position, cam, this.fermes ? 0.35 : 1); this.son.oreille(cam.position, new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion));
    r.yeux = D(r.yeux, this.fermes ? 0 : 1, 5.5, dt); if (r.yeux < 0.004) r.yeux = 0; if (r.yeux > 0.996) r.yeux = 1; r.chaleur = D(r.chaleur, this.chaleur(), 1.5, dt);
  }
}
