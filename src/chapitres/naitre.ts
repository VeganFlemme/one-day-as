import * as THREE from 'three';
import type { Maternite, Petit, Placement } from '../scenes/maternite';
import type { Regard } from '../scenes/regard';
import type { Sens } from '../scenes/sens';
import type { Commandes, Geste } from '../engine/commandes';
import { vibrer, type Son } from '../engine/son';
import { chemin } from '../engine/chemin';

// Chapitre « Naître ». Ni score, ni échec, ni chronomètre : si rien n'est fait, la mère appelle, l'odeur se renforce, et l'histoire attend.

export const PLACEMENT: Placement = { places: [
  { pose: 'debout', x: 0, z: 0, role: 'moi' }, { pose: 'debout', x: 0.66, z: -0.86, cap: -0.1, role: 'guide' },
  { pose: 'tete', tetine: 14, cap: -0.05 }, { pose: 'tete', tetine: 10, cap: 0.1 }, { pose: 'tete', tetine: 4, cap: -0.12 }, { pose: 'tete', tetine: 2, cap: 0.05 }, { pose: 'tete', tetine: 0, cap: -0.2 },
  { pose: 'couche', x: 0.755, z: 0.8, y: 0.012, cap: 4.35 },
] };
const LIBRE = 6; // la seule tétine libre
export type Etape = 'ventre' | 'froid' | 'chemin' | 'mamelle' | 'tetee' | 'appel' | 'tete' | 'fin';
export interface Sortie {
  phrase(cle: string | null, duree?: number): void; sousTitre(texte: string, cote: number): void; bouton(b: 'agir' | 'voix' | 'yeux', visible: boolean, insister?: boolean): void;
  yeux(fermes: boolean): void; aide(a: 'avancer' | null): void; bord(cote: number, force: number): void; fin(): void;
}
const S = THREE.MathUtils.smoothstep, D = THREE.MathUtils.damp, C = THREE.MathUtils.clamp, ROSE = 0xff5a72, OR = 0xffb469, MOI = 0x8fc7ff;
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Naitre {
  etape: Etape = 'ventre'; t = 0; total = 0; p = new THREE.Vector3(0.78, 0, -1.08); cap = -0.42; tangage = 0; calme = false; fermes = false; dejaFerme = false;
  private libre: (x: number, z: number, r: number) => boolean; private moi: Petit; private guide: Petit; private groin: THREE.Vector3; private tetine: THREE.Vector3; private route: THREE.Vector3[] = []; private routeT = 9; private routeGuide: THREE.Vector3[]; private guideS = 0;
  private marche = 0; private pas = 0; private coeurT = 0; private souffleT = 0; private mereT = 2; private petitsT = 1; private succionT = 0; private fait = new Set<string>(); private v = new THREE.Vector3(); private immobile = 0; private appels = 0; private lait = 0; private gueuleT = 0; private touche = 0; private grogneT: number[] = []; private effort = 0; private regardFixe = 0; private roulis = 0; private ici = new THREE.Vector3(); private efforts = 0; private bruits: { t: number; f: () => void }[] = [];

  constructor(private m: Maternite, private r: Regard, private sens: Sens, private son: Son, private cmd: Commandes, private s: Sortie, tetines: { p: number[] }[]) {
    this.moi = m.petits.find((q) => q.role === 'moi')!; this.guide = m.petits.find((q) => q.role === 'guide')!; this.groin = m.groin(); this.libre = m.obstacles(); const T = tetines[LIBRE].p; this.tetine = new THREE.Vector3(T[0], T[1], T[2]);
    this.routeGuide = chemin(this.libre, new THREE.Vector3(0.68, 0, -0.62), new THREE.Vector3(0.6, 0, 1.2), 0.05); this.r.paupieres = 1; this.r.flou = 0.4; this.r.versAnimal = true; this.r.animal = 1; this.guider(0);
  }
  /** Va directement à une étape : pour les essais et les captures. */
  aller(e: Etape) {
    this.r.paupieres = 0; this.r.fond.set(0, 0, 0); this.son.ouvrir(18000, 0.01); this.sens.forceOdeur = 0.5; const x: Partial<Record<Etape, [number, number, number]>> = { chemin: [0.78, -1.08, -0.42], mamelle: [0.64, -0.42, -0.6], tetee: [0.51, -0.09, -1.3], appel: [0.51, -0.09, -0.9], tete: [0.66, 0.2, -0.3] };
    if (x[e]) { this.p.set(x[e]![0], 0, x[e]![1]); this.cap = x[e]![2]; } if (e !== 'froid' && e !== 'chemin') { this.guideS = 99; for (const b of ['mere', 'yeux', 'poil']) this.fait.add(b); this.s.bouton('yeux', true); } if (e === 'tete') this.appels = 2; this.passer(e);
  }
  passer(e: Etape) { this.etape = e; this.t = 0; this.immobile = 0; this.routeT = 9; if (e === 'tetee') { this.s.bouton('agir', true); this.s.bouton('voix', false); this.s.phrase(null); } if (e === 'appel') { this.s.bouton('agir', false); this.s.bouton('voix', true, true); } }
  private une(cle: string, f: () => void) { if (this.fait.has(cle)) return false; this.fait.add(cle); f(); return true; }
  /** Une phrase à la fois, et le temps de la lire : la suivante attend. */
  private phraseT = -9; private dire(cle: string, duree: number) { this.une('p-' + cle, () => { const a = Math.max(0, this.phraseT + 3.8 - this.total); this.phraseT = this.total + a; this.plusTard(a, () => this.s.phrase(cle, duree)); }); }
  private plusTard(d: number, f: () => void) { this.bruits.push({ t: this.total + d, f }); }

  private but() { return this.etape === 'tete' || this.etape === 'fin' ? this.debutEffort && this.total - this.debutEffort > 7.5 ? this.v.set(0.43, 0, 0.93).clone() : this.v.set(0.66, 0, 0.7).clone() : new THREE.Vector3(this.tetine.x + 0.2, 0, this.tetine.z); }
  private cote(p: THREE.Vector3) { return angle(Math.atan2(p.x - this.p.x, p.z - this.p.z) - this.cap); } // positif : à gauche
  private entendre(texte: string, p: THREE.Vector3, couleur: number, force: number) { const c = this.cote(p); this.sens.onde(p, couleur, force); this.s.sousTitre(texte, c); if (Math.abs(c) > this.demi()) this.s.bord(Math.sign(c), force); }
  private demi() { return Math.atan(Math.tan(THREE.MathUtils.degToRad(this.r.camera.fov / 2)) * this.r.camera.aspect); }

  /** La mère grogne : le son part, l'onde se voit, sa gueule bouge. */
  mere(force = 1, texte = 'grognement grave') { const d = this.son.voix('truie', 'grogne', this.groin, { gain: 1.25 * force, hauteur: 0.92 }); this.gueuleT = d; this.entendre(texte, this.groin, OR, force); return d; }

  geste(g: Geste) {
    if (this.etape === 'fin' || g === 'pause') return;
    if (g === 'yeux') { if (this.r.paupieres > 0.9) return; this.fermes = !this.fermes; this.dejaFerme = true; this.s.yeux(this.fermes); this.s.phrase(null); this.s.bouton('yeux', true, false); this.son.souffle(null, 260, 0.6, 0.12, 0.25, 0.6); vibrer(12); if (this.fermes) this.plusTard(0.7, () => this.mere(1)); }
    if (g === 'voix' && this.etape !== 'ventre') this.appeler();
    if (g === 'agir') this.teter();
  }
  private appeler() {
    const t0 = this.derniereVoix; if (this.total - t0 < 0.7) return; this.derniereVoix = this.total; this.son.voix('porcelets', 'moi', null, { gain: 0.75 }); const o = this.r.camera.position.clone(); this.sens.onde(o, MOI, 0.9); this.s.sousTitre('ta voix', 0); this.touche = Math.max(this.touche, 0.25);
    if (this.etape === 'appel') { const n = ++this.appels; this.plusTard(0.9, () => { this.mere(1.15, 'ta mère répond'); if (n >= 2) this.une('entendu', () => { this.s.phrase('entendu', 4); this.plusTard(2.6, () => { this.s.bouton('voix', true, false); this.passer('tete'); }); }); }); } else if (this.etape !== 'tetee') this.plusTard(1, () => this.mere(1, 'elle répond'));
  }
  private derniereVoix = -9;
  private teter() {
    if (this.etape === 'tetee') { this.lait += 0.05; this.succion(1.4); return; } if (this.etape !== 'mamelle' && this.etape !== 'chemin') return;
    if (this.p.distanceTo(new THREE.Vector3(this.tetine.x, 0, this.tetine.z)) < 0.27) { this.ici.copy(this.p); this.regardFixe = 0; this.passer('tetee'); }
  }
  private succion(f: number) { this.son.souffle(null, 520, 1.2, 0.4 * f, 0.12, 1.7); this.touche = Math.max(this.touche, 0.12 * f); }

  private marcher(dt: number, avant: number, cote: number) {
    const e = this.etape, permis = e === 'froid' ? this.t > 2 : e === 'chemin' || e === 'mamelle' || (e === 'tete' && !this.debutEffort); let v = permis ? Math.min(1, Math.hypot(avant, cote)) : 0; const faible = e === 'froid' || e === 'chemin' ? S(this.p.z, -1.3, -0.2) : 1; const vitesse = 0.08 + 0.05 * faible;
    if (this.cherche(e, avant)) v = Math.min(v, 1); this.marche = D(this.marche, v, 6, dt); if (this.marche < 0.02) return void (this.immobile += dt);
    if (v) this.immobile = 0; const hesite = this.calme ? 1 : 0.8 + 0.3 * Math.sin(this.pas * 2); let c = this.cap + Math.atan2(-cote, avant || (cote ? 0 : 1)); if (v && avant > 0 && this.route.length > 2) { // il dérive un peu vers l'odeur : personne ne se perd
      const q = this.route[Math.min(4, this.route.length - 1)], vers = angle(Math.atan2(q.x - this.p.x, q.z - this.p.z) - this.cap); if (Math.abs(vers) < 1.9) c += vers * 0.55; if (performance.now() / 1000 - this.cmd.dernierRegard > 0.35 || this.cmd.tactile) this.cap += C(vers, -1, 1) * dt * 1.5 * v;
    }
    const d = vitesse * hesite * this.marche * dt, x = Math.sin(c) * d, z = Math.cos(c) * d, r = 0.045, avantX = this.p.x, avantZ = this.p.z;
    if (this.libre(this.p.x + x, this.p.z + z, r)) { this.p.x += x; this.p.z += z; } else { let ok = false; for (const a of [0.5, -0.5, 1, -1, 1.45, -1.45]) { const u = Math.sin(c + a) * d, w = Math.cos(c + a) * d; if (this.libre(this.p.x + u, this.p.z + w, r)) { this.p.x += u; this.p.z += w; ok = true; break; } } if (!ok && !this.libre(this.p.x, this.p.z, r)) { this.p.x += x; this.p.z += z; } if (this.total - this.dernierChoc > 1.6) { this.dernierChoc = this.total; this.son.souffle(null, 190, 0.8, 0.3, 0.3, 0.7); this.touche = 0.7; vibrer(18); } }
    const fait = Math.hypot(this.p.x - avantX, this.p.z - avantZ), av = this.pas; this.pas += fait / 0.022; if (Math.floor(this.pas / Math.PI) !== Math.floor(av / Math.PI)) this.son.souffle(null, 1500, 1.5, 0.09, 0.05, 0.6);
  }
  private dernierChoc = -9;
  private cherche(e: Etape, a: number) { return e === 'mamelle' && a > 0; }

  private guider(dt: number) {
    let L = 0; const R = this.routeGuide; for (let i = 1; i < R.length; i++) L += R[i].distanceTo(R[i - 1]); const vise = this.etape === 'ventre' || this.etape === 'froid' ? 0.03 : L; const loin = this.guide.racine.position.distanceTo(this.p), v = this.guideS < vise && (loin < 0.7 || this.guideS > 0.9) ? (loin < 0.4 ? 0.26 : 0.14) : 0; // il reste devant, sans boucher la vue
    this.guideS = Math.min(this.guideS + v * dt, L); let s = this.guideS, i = 1; while (i < R.length - 1 && s > R[i].distanceTo(R[i - 1])) s -= R[i].distanceTo(R[i - 1]), i++;
    const a = R[i - 1], b = R[i], g = this.guide; g.racine.position.lerpVectors(a, b, C(s / Math.max(1e-4, a.distanceTo(b)), 0, 1)); const fini = this.guideS >= L - 0.01, vers = fini ? Math.atan2(this.groin.x - g.racine.position.x, this.groin.z - g.racine.position.z) : Math.atan2(R[Math.min(i + 3, R.length - 1)].x - a.x, R[Math.min(i + 3, R.length - 1)].z - a.z); g.racine.rotation.y += angle(vers - g.racine.rotation.y) * (dt ? 1 - Math.exp(-dt * 5) : 1); g.pas = D(g.pas, v ? 1 : 0, 7, dt || 9); g.phase += v * dt * 5.2;
  }

  maj(dt: number) {
    this.t += dt; this.total += dt; const { r, m, t } = { r: this.r, m: this.m, t: this.t }, k = this.calme ? 0.25 : 1, L = this.cmd.lire(), cam = r.camera; for (const b of this.bruits.filter((x) => x.t <= this.total)) { this.bruits.splice(this.bruits.indexOf(b), 1); b.f(); }
    const rad = THREE.MathUtils.degToRad(cam.fov) / innerHeight; if (this.etape !== 'ventre') { this.cap = this.cap - L.dx * rad * 1.05; this.tangage = C(this.tangage - L.dy * rad, -0.7, 0.75); }
    const pose = this.etape === 'tetee' || this.etape === 'appel';
    // Le corps, toujours audible : son cœur, son souffle.
    const effortCorps = this.marche * 0.5 + (this.etape === 'froid' ? 0.5 : 0) + this.touche * 0.3; this.coeurT -= dt; this.souffleT -= dt;
    if (this.etape === 'ventre') { if (this.coeurT < 0) { this.coeurT = 0.72; this.son.coeur(0.85); this.battre = 1; vibrer(22); } }
    else { if (this.coeurT < 0) { this.coeurT = pose ? 0.42 : 0.34 - 0.06 * effortCorps; this.son.coeur(pose ? 0.1 : 0.13 + 0.09 * effortCorps, 62); this.battre = 0.5; } if (this.souffleT < 0) { const d = 0.75 - 0.3 * effortCorps; this.souffleT = d * 2; this.son.souffle(null, 950, 0.7, 0.1 + 0.09 * effortCorps, d * 0.8, 1.5); this.plusTard(d, () => this.son.souffle(null, 700, 0.7, 0.08 + 0.07 * effortCorps, d * 0.9, 0.6)); } }
    this.battre = Math.max(0, this.battre - dt * 2.4);
    this.scenario(dt); this.marcher(dt, L.dx || !pose ? this.cmd.avant : this.cmd.avant, this.cmd.cote); this.guider(dt);

    // Odeur : elle dérive depuis la mamelle, le long du chemin libre.
    this.routeT += dt; if (this.routeT > 0.4) { this.routeT = 0; this.route = chemin(this.libre, this.p, this.but(), 0.05); const R = this.route.length > 1 ? this.route : [this.p, this.but()], n = (u: number) => R[Math.round(u * (R.length - 1))].clone().setY(0.09 + 0.03 * Math.sin(u * 7)); const source = this.etape === 'tete' ? this.groin.clone() : this.tetine.clone(); this.sens.odeur([source, n(0.8), n(0.6), n(0.4), n(0.2), n(0).setY(0.06)], this.sens.forceOdeur); }
    const vis = { ventre: 0, froid: S(t, 4, 7) * 0.5, chemin: 0.5 + S(this.immobile, 3, 8) * 0.4, mamelle: 0.45, tetee: 0.18, appel: 0.1, tete: 0.12, fin: 0 }[this.etape] * (this.fermes ? 1.7 : 1); this.sens.forceOdeur = D(this.sens.forceOdeur, vis, 2.5, dt);

    // Truie : attention, gueule, effort contre les barres.
    const att = this.etape === 'tete' || this.etape === 'fin' ? 1 : this.etape === 'appel' ? [0, 0.35, 0.8][Math.min(2, this.appels)] : 0; m.attention = D(m.attention, att, 1.6, dt); this.gueuleT -= dt; m.gueule = D(m.gueule, this.gueuleT > 0 ? 0.6 + 0.4 * Math.sin(this.total * 17) : 0, 14, dt); m.effort = this.effort; m.maj(dt, k);
    // Où sont mes yeux.
    if (this.etape === 'tetee' || this.etape === 'appel') { const u = S((this.regardFixe += dt), 0, 1.4), q = this.v.set(this.tetine.x + 0.155, 0, this.tetine.z - 0.005); this.p.lerpVectors(this.ici.lengthSq() ? this.ici : q, q, u); if (this.etape === 'tetee') { const libre = performance.now() / 1000 - this.cmd.dernierRegard > 1.2; if (libre) this.cap += angle(-0.98 - this.cap) * (1 - Math.exp(-dt * 2.2)); } }
    const roule = this.calme ? 0 : Math.sin(this.pas) * 0.05 * this.marche * (1.3 - S(this.p.z, -1.2, 0) * 0.7) + (this.etape === 'froid' ? Math.sin(t * 31) * 0.004 * S(t, 0.5, 1.5) : 0); this.roulis = D(this.roulis, roule, 12, dt); this.touche = Math.max(0, this.touche - dt * 1.8);
    const h = this.etape === 'froid' ? 0.055 + 0.075 * S(t, 1.5, 4.5) : pose ? 0.128 : 0.13, tr = this.calme ? 0 : this.touche * 0.006, secoue = tr * Math.sin(this.total * 71), suce = this.etape === 'tetee' ? Math.sin(this.total * (this.lait > 0.6 ? 26 : 10)) * 0.0016 * k : 0;
    cam.position.set(this.p.x + secoue + suce, h + Math.abs(Math.sin(this.pas)) * 0.004 * this.marche * k + Math.sin(this.total * 2.4) * 0.0012 * k, this.p.z + tr * Math.cos(this.total * 63));
    cam.rotation.set(this.tangage + Math.sin(this.total * 0.6) * 0.005 * k, this.cap + Math.PI, this.roulis, 'YXZ');
    const g = this.moi.racine, c = this.cap; g.visible = !pose || true; g.rotation.set(0, c, 0); g.position.set(this.p.x - Math.sin(c) * this.recul[0] - Math.cos(c) * this.recul[2], h - this.recul[1] + (this.calme ? 0 : Math.max(0, Math.sin(this.total * 2.1)) * Math.sin(this.total * 24) * 0.0012), this.p.z - Math.cos(c) * this.recul[0] + Math.sin(c) * this.recul[2]); this.moi.pas = this.marche * 0.8; this.moi.phase = this.pas / 9; this.cou(L, dt);

    this.sens.maj(dt, cam.position, cam, this.fermes ? 0.35 : 1); const avant = this.v.set(0, 0, -1).applyQuaternion(cam.quaternion).clone(); this.son.oreille(cam.position, avant, new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion));
    r.yeux = D(r.yeux, this.fermes ? 0 : 1, 5.5, dt); if (r.yeux < 0.004) r.yeux = 0; if (r.yeux > 0.996) r.yeux = 1; r.chaleur = D(r.chaleur, this.etape === 'tetee' ? 0.12 + 0.5 * S(this.lait, 0.5, 1) + 0.08 * this.battre : this.etape === 'appel' ? 0.12 : 0, 1.5, dt);
  }
  recul = [0.155, 0.158, 0.012]; private battre = 0; private cou(_: unknown, __: number) { /* la tête suit le regard : le corps entier tourne, comme chez un nouveau-né */ }

  private petits(dt: number, groupe: string) { this.petitsT -= dt; if (this.petitsT > 0) return; this.petitsT = 0.5 + Math.random() * 1.6; const L = this.m.petits.filter((p) => p.pose === 'tete'), p = L[Math.floor(Math.random() * L.length)], q = p.racine.position.clone().setY(0.08); this.son.voix('porcelets', groupe, q, { gain: 1, hauteur: 1.05 }); this.sens.onde(q, ROSE, this.fermes ? 0.5 : 0.22); }

  private scenario(dt: number) {
    const { t, r, s, son } = this; this.mereT -= dt;
    if (this.etape === 'ventre') { // le noir, la chaleur, un battement
      const n = S(t, 7.2, 9.2), b = this.battre ** 1.5; r.fond.set(0.10 + 0.13 * b, 0.022 + 0.03 * b, 0.014 + 0.012 * b).multiplyScalar(S(t, 0.2, 2.5) * (1 - S(t, 8.4, 9.6))).addScalar(0.05 * n * (1 - S(t, 9, 9.6)));
      if (t > 1.2) this.une('chaleur', () => s.phrase('chaleur', 3.6)); if (t > 4.6) this.une('mere0', () => son.voix('truie', 'grogne', new THREE.Vector3(0.24, 0.3, -0.6), { gain: 2.6, hauteur: 0.8 })); if (t > 7) this.une('pousse', () => { son.ouvrir(18000, 2.4); son.salleAuLoin(0.22, 3); son.souffle(null, 240, 0.5, 0.7, 2.2, 3); vibrer([40, 60, 90, 60, 160]); this.touche = 1; }); if (t > 9.6) { r.fond.set(0, 0, 0); this.passer('froid'); } return;
    }
    if (this.etape === 'froid') { // les yeux s'ouvrent, par à-coups
      const cl = (a: number, d: number) => 1 - S(Math.abs(t - a), 0, d); r.paupieres = this.calme ? 1 - S(t, 0, 2.5) : C(1 - 0.45 * S(t, 0.2, 0.9) - 0.55 * S(t, 1.5, 2.6) + 0.55 * cl(1.2, 0.35) + 0.8 * cl(3.4, 0.16), 0, 1); r.flou = 1.4 - S(t, 1, 5);
      if (t > 0.4) this.une('cri', () => { son.voix('porcelets', 'moi', null, { gain: 0.6, hauteur: 1.1 }); s.sousTitre('ton premier souffle', 0); }); if (t > 1.6) this.une('froid', () => s.phrase('froid', 3)); if (t > 4.4) this.une('mere', () => { this.mere(1, 'une voix grave, plus loin'); this.mereT = 4; }); if (t > 6.2) { this.une('odeur', () => { s.phrase('odeur', 5); s.aide('avancer'); s.bouton('voix', true); }); this.passer('chemin'); } return;
    }
    r.paupieres = 0; r.flou = 0.4;
    if (this.etape === 'chemin' || this.etape === 'mamelle') {
      if (this.mereT < 0) { this.mere(this.immobile > 6 ? 1.2 : 0.9); this.mereT = 3.6 + Math.random() * 1.2; } this.petits(dt, 'avant'); if (this.pas > 7) s.aide(null); else if (this.immobile > 5) s.aide('avancer');
      if (this.p.z > -0.9) this.une('yeux', () => { s.bouton('yeux', true, true); this.dire('yeux', 5); });
      if (this.p.z > -0.62) this.une('poil', () => { this.dire('poil', 4); this.touche = 0.5; });
      if (this.etape === 'chemin' && this.p.z > -0.42 && this.p.x > 0.4) this.passer('mamelle');
      if (this.etape === 'mamelle') { if (t > 0.8) this.une('places', () => { this.dire('places', 3.5); const q = this.m.petits.find((p) => p.tetine === 10)!.racine.position.clone().setY(0.09); son.voix('porcelets', 'dispute', q, { gain: 0.7 }); this.entendre('ils se disputent', q, ROSE, 0.8); }); const pres = Math.hypot(this.p.x - this.tetine.x, this.p.z - this.tetine.z) < 0.27; s.bouton('agir', pres, true); if (pres && this.marche > 0.5 && t > 2.5 && Math.hypot(this.p.x - this.tetine.x, this.p.z - this.tetine.z) < 0.2) this.teter(); }
      return;
    }
    if (this.etape === 'tetee') { // ses grognements accélèrent, puis le lait vient
      this.lait = Math.min(1.6, this.lait + dt * 0.062); this.succionT -= dt; if (this.succionT < 0) { const vite = this.lait > 0.62 && this.lait < 1.15; this.succionT = vite ? 0.23 : 0.62; this.succion(vite ? 1 : 0.7); }
      if (this.mereT < 0) { const u = this.lait < 0.62 ? S(this.lait, 0, 0.62) : 1 - S(this.lait, 0.8, 1.2); const d = son.voix('truie', 'grogne', this.groin, { gain: 0.8, hauteur: 0.95 + 0.12 * u }); this.gueuleT = d * 0.6; this.sens.onde(this.groin, OR, 0.5); if (u < 0.1) s.sousTitre('grognements réguliers', this.cote(this.groin)); else if (u > 0.5) this.une('st-vite', () => s.sousTitre('ses grognements accélèrent', this.cote(this.groin))); this.mereT = Math.max(0.42, 1.5 - 1.1 * u) ; }
      if (this.lait > 0.62) this.une('lait', () => { s.phrase('lait', 4); vibrer([20, 200, 20, 200, 20]); }); if (this.lait > 0.9) this.petits(dt, 'apres'); if (this.lait > 1.2) { this.passer('appel'); this.mereT = 99; } return;
    }
    if (this.etape === 'appel') { if (t > 1) this.une('appel', () => s.phrase('appel', 30)); if (this.appels) this.une('appel1', () => s.phrase(null)); if (t > 14 && !this.appels && this.une('appel-seul', () => this.appeler())) { /* si personne n'appelle, le petit appelle seul */ } if (t > 21 && this.appels === 1) this.une('appel-seul2', () => this.appeler()); this.petits(dt, 'apres'); return; }
    if (this.etape === 'tete') {
      const d = Math.hypot(this.p.x - this.groin.x, this.p.z - this.groin.z), pres = d < 0.62 || t > 14; if (t > 1 && this.p.z < 0.25 && this.immobile > 3) s.aide('avancer'); else if (this.marche > 0.5) s.aide(null);
      if (this.mereT > 50) this.mereT = 2; if (this.mereT < 0) { this.mere(0.95); this.mereT = 3.4; } if (pres) this.debutEffort ||= this.total; const e = this.debutEffort ? this.total - this.debutEffort : -1; this.effort = 0;
      const tentative = (a: number, f: number, n: number) => { this.effort += f * S(e, a, a + 0.9) * (1 - S(e, a + 1.7, a + 2.6)); if (e > a + 0.75 && this.efforts < n) { this.efforts = n; const q = new THREE.Vector3(0.32, 0.45, 0.62); son.metal(q, 1.3 * f); son.souffle(q, 160, 0.6, 0.5, 0.35, 0.6); this.entendre('elle heurte les barreaux', q, 0xbfe0ff, 1); this.touche = 0.9 * f; vibrer([30, 40, 60]); } };
      if ((e > 0 || d < 0.75) && performance.now() / 1000 - this.cmd.dernierRegard > 0.9) { // le regard va vers elle, sauf si tu regardes ailleurs
        const pres2 = e > 7.5, ox = pres2 ? this.groin.x : 0.08, oz = pres2 ? this.groin.z : 0.8, vers = Math.atan2(ox - this.p.x, oz - this.p.z), haut = Math.atan2((pres2 ? this.groin.y : 0.36) - 0.13, Math.hypot(ox - this.p.x, oz - this.p.z)) * 0.8; this.cap += angle(vers - this.cap) * (1 - Math.exp(-dt * 2)); this.tangage = D(this.tangage, haut, 1.8, dt);
      }
      if (e > 0.2) this.une('tourner', () => s.phrase('tourner', 3)); tentative(1.2, 0.8, 1); tentative(4.4, 1, 2); if (e > 5.8) this.une('barreaux', () => s.phrase('barreaux', 4));
      if (e > 7.5) { const u = S(e, 7.5, 9.5); if (d > 0.2) { const q = this.but(); this.p.x += (q.x - this.p.x) * dt * 0.7 * u; this.p.z += (q.z - this.p.z) * dt * 0.7 * u; } r.chaleur = D(r.chaleur, 0.35 * u, 1.5, dt); }
      if (e > 10) this.une('groin', () => { son.voix('truie', 'souffle', this.groin, { gain: 1.4 }); s.sousTitre('son souffle, tout près', 0); this.touche = 0.4; vibrer(30); this.sens.onde(this.groin, OR, 0.7); });
      if (e > 12.6) { this.passer('fin'); s.fin(); } return;
    }
  }
  private debutEffort = 0;
}
