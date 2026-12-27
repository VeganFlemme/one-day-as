import * as THREE from 'three';
import type { Maternite, Petit, Placement } from '../../../src/scenes/maternite';
import type { Regard } from '../../../src/scenes/regard';
import type { Sens } from '../../../src/scenes/sens';
import type { Commandes } from '../../../src/engine/commandes';
import { angle, C, Chapitre, D, S, type Corps, type Pouls, type Sortie } from '../../../src/engine/chapitre';
import { vibrer, type Son } from '../../../src/engine/son';
import { chemin } from '../../../src/engine/chemin';

// Chapitre « Naître ». L'histoire avance seule : on regarde, on écoute.
// Le corps, la marche, l'odeur et les autres sens viennent de src/engine/chapitre.ts.

export const PLACEMENT: Placement = { places: [
  { pose: 'debout', x: 0, z: 0, role: 'moi' }, { pose: 'debout', x: 0.66, z: -0.86, cap: -0.1, role: 'guide' },
  { pose: 'tete', tetine: 14, cap: -0.05 }, { pose: 'tete', tetine: 10, cap: 0.1 }, { pose: 'tete', tetine: 4, cap: -0.12 }, { pose: 'tete', tetine: 2, cap: 0.05 }, { pose: 'tete', tetine: 0, cap: -0.2 },
  { pose: 'couche', x: 0.755, z: 0.8, y: 0.012, cap: 4.35 },
] };
const LIBRE = 6; // la seule tétine libre
export type Etape = 'ventre' | 'froid' | 'chemin' | 'mamelle' | 'tetee' | 'appel' | 'tete' | 'fin';
const GOUTTE = new THREE.SphereGeometry(0.0032, 10, 8), LAIT = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.46, 1.36) });
const ROSE = 0xff5a72, OR = 0xffb469, MOI = 0x8fc7ff, NOUVEAU_NE: Corps = { oeil: 0.13, rayon: 0.045, foulee: 0.022, effortCoeur: [0.34, 0.06], frequenceCoeur: 62 }, FACE = -1.5, BAISSE = -0.35, RECUL = [0.155, 0.158, 0.012]; // face à la tétine, tête baissée ; du corps du petit derrière la caméra

export class Naitre extends Chapitre<Etape> {
  private moi: Petit; private guide: Petit; private groin: THREE.Vector3; private tetine: THREE.Vector3; private routeGuide: THREE.Vector3[]; private guideS = 0; private ici = new THREE.Vector3(); private regardFixe = 0;
  private mereT = 2; private petitsT = 1; private succionT = 0; private gueuleT = 0; private appels = 0; private lait = 0; private pousse = 0; private efforts = 0; private debutEffort = 0; private derniereVoix = -9; private coup = 0; private gouttes: { o: THREE.Mesh; v: THREE.Vector3; t: number }[] = []; private perle!: THREE.Mesh; private tendu = 0;

  constructor(private m: Maternite, r: Regard, sens: Sens, son: Son, cmd: Commandes, s: Sortie, tetines: { p: number[] }[]) {
    super('ventre', NOUVEAU_NE, m.obstacles(), r, sens, son, cmd, s); this.p.set(0.78, 0, -1.08); this.cap = -0.42; m.attention = m.effort = 0;
    this.moi = m.petits.find((q) => q.role === 'moi')!; this.guide = m.petits.find((q) => q.role === 'guide')!; this.groin = m.groin(); const T = tetines[LIBRE].p; this.tetine = new THREE.Vector3(T[0], T[1], T[2]);
    this.perle = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 16, 12).scale(1, 0.75, 1.5), LAIT); this.perle.position.set(T[0] + 0.006, T[1] + 0.001, T[2]); this.perle.visible = false; m.scene.add(this.perle); m.elan = 0;
    this.routeGuide = chemin(this.libre, new THREE.Vector3(0.68, 0, -0.62), new THREE.Vector3(0.6, 0, 1.2), 0.05); r.paupieres = 1; r.flou = 0.4; r.versAnimal = true; r.animal = 1; r.autresSens = 0; son.ouvrir(170, 0.01); this.guider(0);
  }
  aller(e: Etape) {
    this.r.paupieres = 0; this.r.fond.set(0, 0, 0); this.son.ouvrir(18000, 0.01); this.sens.forceOdeur = 0.5; const x: Partial<Record<Etape, [number, number, number]>> = { chemin: [0.78, -1.08, -0.42], mamelle: [0.64, -0.42, -0.6], tetee: [0.51, -0.09, FACE], appel: [0.51, -0.09, FACE], tete: [0.66, 0.2, -0.3] };
    if (x[e]) { this.p.set(x[e]![0], 0, x[e]![1]); this.cap = x[e]![2]; } if (e !== 'froid' && e !== 'chemin') { this.guideS = 99; this.dejaFait('mere', 'yeux', 'poil'); } if (e === 'tete') this.appels = 2; this.passer(e);
  }
  passer(e: Etape) { super.passer(e); if (e === 'tetee') { this.s.phrase('tete', 5); } if (e === 'appel') {  } }

  // Ce corps-là, étape par étape.
  private tient() { return this.etape === 'tetee' || this.etape === 'appel'; } // la tétine en bouche
  protected regardLibre() { return this.etape !== 'ventre'; }
  protected peutMarcher() { const e = this.etape; return e === 'froid' ? this.t > 2 : e === 'chemin' || e === 'mamelle' || (e === 'tete' && !this.debutEffort); }
  protected vitesse() { return 0.08 + 0.05 * (this.etape === 'froid' || this.etape === 'chemin' ? S(this.p.z, -1.3, -0.2) : 1); } // il s'affermit en marchant
  protected balancement() { return 1.3 - S(this.p.z, -1.2, 0) * 0.7; }
  protected frisson() { return this.etape === 'froid' ? Math.sin(this.t * 31) * 0.004 * S(this.t, 0.5, 1.5) : 0; }
  protected vaEtVient(k: number) { return this.etape === 'tetee' ? Math.sin(this.total * (this.lait > 0.6 ? 26 : 10)) * 0.0016 * k - this.coup * 0.016 * k : 0; } // chaque tétée pousse le groin contre elle
  protected hauteur() { return this.etape === 'froid' ? 0.055 + 0.075 * S(this.t, 1.5, 4.5) : this.tient() ? 0.128 : 0.13; }
  protected effort() { return super.effort() + (this.etape === 'froid' ? 0.5 : 0); }
  protected pouls(e: number): Pouls { return this.etape === 'ventre' ? { periode: 0.72, force: 0.85, eclat: 1, vibration: 22, souffle: false } : this.tient() ? { ...super.pouls(e), periode: 0.42, force: 0.1 } : super.pouls(e); } // dans le ventre, c'est le cœur de sa mère
  protected chaleur() { return this.etape === 'tetee' ? 0.12 + 0.5 * S(this.lait, 0.5, 1) + 0.08 * this.battre : this.etape === 'appel' ? 0.12 : 0; }
  protected but() { return this.etape === 'tete' || this.etape === 'fin' ? this.debutEffort && this.total - this.debutEffort > 7.5 ? new THREE.Vector3(0.43, 0, 0.93) : new THREE.Vector3(0.66, 0, 0.7) : new THREE.Vector3(this.tetine.x + 0.2, 0, this.tetine.z); }
  protected source() { return this.etape === 'tete' ? this.groin : this.tetine; }
  protected odeurVisible() { return { ventre: 0, froid: S(this.t, 4, 7) * 0.5, chemin: 0.5 + S(this.immobile, 3, 8) * 0.4, mamelle: 0.45, tetee: 0.18, appel: 0.1, tete: 0.12, fin: 0 }[this.etape]; }

  /** La mère grogne : le son part, l'onde se voit, sa gueule bouge. */
  mere(force = 1, texte = 'grognement grave') { const d = this.son.voix('truie', 'grogne', this.groin, { gain: 1.25 * force, hauteur: 0.92 }); this.gueuleT = d; this.entendre(texte, this.groin, OR, force); return d; }
  private parler() {
    if (this.etape === 'ventre') return;
    const t0 = this.derniereVoix; if (this.total - t0 < 0.7) return; this.derniereVoix = this.total; this.son.voix('porcelets', 'moi', null, { gain: 0.75 }); const o = this.r.camera.position.clone(); this.sens.onde(o, MOI, 0.9); this.s.sousTitre('ta voix', 0); this.touche = Math.max(this.touche, 0.25);
    if (this.etape === 'appel') { const n = ++this.appels; this.plusTard(0.9, () => { this.mere(1.15, 'ta mère répond'); if (n >= 2) this.une('entendu', () => { this.s.phrase('entendu', 4); this.plusTard(2.6, () => { this.passer('tete'); }); }); }); } else if (this.etape !== 'tetee') this.plusTard(1, () => this.mere(1, 'elle répond'));
  }
  private teter() {
    if (this.etape === 'tetee') { this.succion(1.4); this.coup = 1; this.r.chaleur = Math.min(0.9, this.r.chaleur + 0.2 + 0.2 * S(this.lait, 0.3, 0.7)); vibrer(18); return; } if (this.etape !== 'mamelle' && this.etape !== 'chemin') return;
    if (this.p.distanceTo(new THREE.Vector3(this.tetine.x, 0, this.tetine.z)) < 0.27) { this.ici.copy(this.p); this.regardFixe = 0; this.passer('tetee'); }
  }
  /** Le lait se voit : des gouttes blanches au coin de sa bouche, qui tombent sur la grille. */
  private couler(n: number) {
    for (let i = 0; i < n; i++) { let g = this.gouttes.find((x) => x.t <= 0); if (!g) { if (this.gouttes.length > 40) return; g = { o: new THREE.Mesh(GOUTTE, LAIT), v: new THREE.Vector3(), t: 0 }; this.m.scene.add(g.o); this.gouttes.push(g); }
      const c = Math.random() < 0.5 ? -1 : 1; g.t = 1; g.o.visible = true; g.o.scale.setScalar(0.6 + Math.random() * 0.9); g.o.position.set(this.tetine.x + 0.012 + Math.random() * 0.012, this.tetine.y + 0.004, this.tetine.z + c * (0.006 + Math.random() * 0.012)); g.v.set(0.05 + Math.random() * 0.12, 0.05 + Math.random() * 0.12, c * (0.05 + Math.random() * 0.13)); }
  }
  private goutter(dt: number) { const k = this.lait > 0.62 && this.etape === 'tetee' ? 1 : 0; this.perle.visible = k > 0; if (k) this.perle.scale.setScalar(0.8 + 0.35 * Math.abs(Math.sin(this.total * 9)) + 0.4 * this.coup); for (const g of this.gouttes) if (g.t > 0) { g.t -= dt; g.v.y -= 1.9 * dt; g.o.position.addScaledVector(g.v, dt); if (g.t <= 0 || g.o.position.y < -0.05) { g.t = 0; g.o.visible = false; } } }
  private succion(f: number) { this.coup = Math.max(this.coup, 0.3 * f); this.son.souffle(null, 520, 1.2, 0.4 * f, 0.12, 1.7); this.touche = Math.max(this.touche, 0.12 * f); }

  private guider(dt: number) {
    let L = 0; const R = this.routeGuide; for (let i = 1; i < R.length; i++) L += R[i].distanceTo(R[i - 1]); const vise = this.etape === 'ventre' || this.etape === 'froid' ? 0.03 : L; const loin = this.guide.racine.position.distanceTo(this.p), v = this.guideS < vise && (loin < 0.7 || this.guideS > 0.9) ? (loin < 0.4 ? 0.26 : 0.14) : 0; // il reste devant, sans boucher la vue
    this.guideS = Math.min(this.guideS + v * dt, L); let s = this.guideS, i = 1; while (i < R.length - 1 && s > R[i].distanceTo(R[i - 1])) s -= R[i].distanceTo(R[i - 1]), i++;
    const a = R[i - 1], b = R[i], g = this.guide; g.racine.position.lerpVectors(a, b, C(s / Math.max(1e-4, a.distanceTo(b)), 0, 1)); const fini = this.guideS >= L - 0.01, vers = fini ? Math.atan2(this.groin.x - g.racine.position.x, this.groin.z - g.racine.position.z) : Math.atan2(R[Math.min(i + 3, R.length - 1)].x - a.x, R[Math.min(i + 3, R.length - 1)].z - a.z); g.racine.rotation.y += angle(vers - g.racine.rotation.y) * (dt ? 1 - Math.exp(-dt * 5) : 1); g.pas = D(g.pas, v ? 1 : 0, 7, dt || 9); g.phase += v * dt * 5.2;
  }
  protected autres(dt: number) { this.guider(dt); this.tendu = D(this.tendu, this.tient() ? 1 : 0, 3.2, dt); this.goutter(dt); } // à la mamelle, son groin vient sur la tétine
  protected decor(dt: number, k: number) { // truie : attention, gueule, effort contre les barres
    const m = this.m, att = this.etape === 'tete' || this.etape === 'fin' ? 1 : this.etape === 'appel' ? [0, 0.35, 0.8][Math.min(2, this.appels)] : 0; m.attention = D(m.attention, att, 1.6, dt); this.gueuleT -= dt; m.gueule = D(m.gueule, this.gueuleT > 0 ? 0.6 + 0.4 * Math.sin(this.total * 17) : 0, 14, dt); m.effort = this.pousse; m.maj(dt, k);
  }
  protected placer(dt: number) {
    if (!this.tient()) return; const u = S((this.regardFixe += dt), 0, 1.4), q = this.v.set(this.tetine.x + 0.135, 0, this.tetine.z - 0.004); this.p.lerpVectors(this.ici.lengthSq() ? this.ici : q, q, u); this.coup = Math.max(0, this.coup - dt * 4);
    if (this.etape === 'tetee' && (u < 1 || this.sansRegarder() > 1.2)) { const f = 1 - Math.exp(-dt * 2.6); this.cap += angle(FACE - this.cap) * f; this.tangage += (BAISSE - this.tangage) * f; }
    if (u >= 1) this.cap = FACE + C(angle(this.cap - FACE), -0.75, 0.75); // la tétine en bouche, la tête ne tourne pas plus loin
  }
  protected monCorps(h: number) { // la tête suit le regard : le corps entier tourne, comme chez un nouveau-né
    const g = this.moi.racine, c = this.cap - 0.28 * this.tendu, [x, y, z] = RECUL; g.rotation.set(0, c, 0); g.position.set(this.p.x - this.coup * 0.016 * (this.calme ? 0.25 : 1) - Math.sin(c) * x - Math.cos(c) * z, h - y + (this.calme ? 0 : Math.max(0, Math.sin(this.total * 2.1)) * Math.sin(this.total * 24) * 0.0012), this.p.z - Math.cos(c) * x + Math.sin(c) * z); this.moi.pas = this.marche * 0.8; this.moi.phase = this.pas / 9;
  }

  private petits(dt: number, groupe: string) { this.petitsT -= dt; if (this.petitsT > 0) return; this.petitsT = 0.5 + Math.random() * 1.6; const L = this.m.petits.filter((p) => p.pose === 'tete'), p = L[Math.floor(Math.random() * L.length)], q = p.racine.position.clone().setY(0.08); this.son.voix('porcelets', groupe, q, { gain: 1, hauteur: 1.05 }); this.sens.onde(q, ROSE, 0.22 + 0.4 * this.autresSens); }

  protected scenario(dt: number) {
    const { t, r, s, son } = this; this.mereT -= dt;
    if (this.etape === 'ventre') { // le noir, la chaleur, un battement
      const n = S(t, 7.2, 9.2), b = this.battre ** 1.5; r.fond.set(0.10 + 0.13 * b, 0.022 + 0.03 * b, 0.014 + 0.012 * b).multiplyScalar(S(t, 0.2, 2.5) * (1 - S(t, 8.4, 9.6))).addScalar(0.05 * n * (1 - S(t, 9, 9.6)));
      if (t > 1.2) this.une('chaleur', () => s.phrase('chaleur', 3.6)); if (t > 4.6) this.une('mere0', () => son.voix('truie', 'grogne', new THREE.Vector3(0.24, 0.3, -0.6), { gain: 2.6, hauteur: 0.8 })); if (t > 7) this.une('pousse', () => { son.ouvrir(18000, 2.4); son.salleAuLoin(0.22, 3); son.souffle(null, 240, 0.5, 0.7, 2.2, 3); vibrer([40, 60, 90, 60, 160]); this.touche = 1; }); if (t > 9.6) { r.fond.set(0, 0, 0); this.passer('froid'); } return;
    }
    if (this.etape === 'froid') { // les yeux s'ouvrent, par à-coups
      const cl = (a: number, d: number) => 1 - S(Math.abs(t - a), 0, d); r.paupieres = this.calme ? 1 - S(t, 0, 2.5) : C(1 - 0.45 * S(t, 0.2, 0.9) - 0.55 * S(t, 1.5, 2.6) + 0.55 * cl(1.2, 0.35) + 0.8 * cl(3.4, 0.16), 0, 1); r.flou = 1.4 - S(t, 1, 5);
      if (t > 0.4) this.une('cri', () => { son.voix('porcelets', 'moi', null, { gain: 0.6, hauteur: 1.1 }); s.sousTitre('ton premier souffle', 0); }); if (t > 1.6) this.une('froid', () => s.phrase('froid', 3)); if (t > 4.4) this.une('mere', () => { this.mere(1, 'une voix grave, plus loin'); this.mereT = 4; }); if (t > 6.2) { this.une('odeur', () => { s.phrase('odeur', 5); }); this.passer('chemin'); } return;
    }
    r.paupieres = 0; r.flou = 0.4;
    if (this.etape === 'chemin' || this.etape === 'mamelle') {
      if (this.mereT < 0) { this.mere(this.immobile > 6 ? 1.2 : 0.9); this.mereT = 3.6 + Math.random() * 1.2; } this.petits(dt, 'avant');
      if (this.p.z > -0.9) this.une('yeux', () => { this.dire('yeux', 5); this.autresSens = 0.85; this.plusTard(0.7, () => this.mere(1)); this.plusTard(11, () => (this.autresSens = 0)); });
      if (this.p.z > -0.62) this.une('poil', () => { this.dire('poil', 4); this.touche = 0.5; });
      if (this.etape === 'chemin' && this.p.z > -0.42 && this.p.x > 0.4) this.passer('mamelle');
      if (this.etape === 'mamelle') { if (t > 0.8) this.une('places', () => { this.dire('places', 3.5); const q = this.m.petits.find((p) => p.tetine === 10)!.racine.position.clone().setY(0.09); son.voix('porcelets', 'dispute', q, { gain: 0.7 }); this.entendre('ils se disputent', q, ROSE, 0.8); }); const pres = Math.hypot(this.p.x - this.tetine.x, this.p.z - this.tetine.z) < 0.27; if (pres && this.marche > 0.5 && t > 2.5 && Math.hypot(this.p.x - this.tetine.x, this.p.z - this.tetine.z) < 0.2) this.teter(); }
      return;
    }
    if (this.etape === 'tetee') { // ses grognements accélèrent, puis le lait vient
      this.lait = Math.min(1.6, this.lait + dt * 0.066);  if (this.lait > 0.62 && this.lait < 1.15 && Math.random() < dt * 9) this.couler(1); this.succionT -= dt; if (this.succionT < 0) { const vite = this.lait > 0.62 && this.lait < 1.15; this.succionT = vite ? 0.23 : 0.62; this.succion(vite ? 1 : 0.7); }
      if (this.mereT < 0) { const u = this.lait < 0.62 ? S(this.lait, 0, 0.62) : 1 - S(this.lait, 0.8, 1.2); const d = son.voix('truie', 'grogne', this.groin, { gain: 0.8, hauteur: 0.95 + 0.12 * u }); this.gueuleT = d * 0.6; this.sens.onde(this.groin, OR, 0.5); if (u < 0.1) s.sousTitre('grognements réguliers', this.cote(this.groin)); else if (u > 0.5) this.une('st-vite', () => s.sousTitre('ses grognements accélèrent', this.cote(this.groin))); this.mereT = Math.max(0.42, 1.5 - 1.1 * u) ; }
      if (this.lait > 0.62) this.une('lait', () => { s.phrase('lait', 5); this.couler(9); this.m.elan = 1; r.chaleur = 0.9; vibrer([20, 200, 20, 200, 20]); }); if (this.lait > 0.9) this.petits(dt, 'apres'); if (this.lait > 1.2) { this.m.elan = 0; this.passer('appel'); this.mereT = 99; } return;
    }
    if (this.etape === 'appel') { if (t > 1) this.une('appel', () => s.phrase('appel', 30)); if (this.appels) this.une('appel1', () => s.phrase(null)); if (t > 1.8) this.une('appel-1', () => this.parler()); if (t > 6 && this.appels === 1) this.une('appel-2', () => this.parler()); this.petits(dt, 'apres'); return; }
    if (this.etape === 'tete') {
      const d = Math.hypot(this.p.x - this.groin.x, this.p.z - this.groin.z), pres = d < 0.62 || t > 14;
      if (this.mereT > 50) this.mereT = 2; if (this.mereT < 0) { this.mere(0.95); this.mereT = 3.4; } if (pres) this.debutEffort ||= this.total; const e = this.debutEffort ? this.total - this.debutEffort : -1; this.pousse = 0;
      const tentative = (a: number, f: number, n: number) => { this.pousse += f * S(e, a, a + 0.9) * (1 - S(e, a + 1.7, a + 2.6)); if (e > a + 0.75 && this.efforts < n) { this.efforts = n; const q = new THREE.Vector3(0.32, 0.45, 0.62); son.metal(q, 1.3 * f); son.souffle(q, 160, 0.6, 0.5, 0.35, 0.6); this.entendre('elle heurte les barreaux', q, 0xbfe0ff, 1); this.touche = 0.9 * f; vibrer([30, 40, 60]); } };
      if ((e > 0 || d < 0.75) && this.sansRegarder() > 0.9) { // le regard va vers elle, sauf si tu regardes ailleurs
        const pres2 = e > 7.5, ox = pres2 ? this.groin.x : 0.08, oz = pres2 ? this.groin.z : 0.8, vers = Math.atan2(ox - this.p.x, oz - this.p.z), haut = Math.atan2((pres2 ? this.groin.y : 0.36) - 0.13, Math.hypot(ox - this.p.x, oz - this.p.z)) * 0.8; this.cap += angle(vers - this.cap) * (1 - Math.exp(-dt * 2)); this.tangage = D(this.tangage, haut, 1.8, dt);
      }
      if (e > 0.2) this.une('tourner', () => s.phrase('tourner', 3)); tentative(1.2, 0.8, 1); tentative(4.4, 1, 2); if (e > 5.8) this.une('barreaux', () => s.phrase('barreaux', 4));
      if (e > 7.5) { const u = S(e, 7.5, 9.5); if (d > 0.2) { const q = this.but(); this.p.x += (q.x - this.p.x) * dt * 0.7 * u; this.p.z += (q.z - this.p.z) * dt * 0.7 * u; } r.chaleur = D(r.chaleur, 0.35 * u, 1.5, dt); }
      if (e > 10) this.une('groin', () => { son.voix('truie', 'souffle', this.groin, { gain: 1.4 }); s.sousTitre('son souffle, tout près', 0); this.touche = 0.4; vibrer(30); this.sens.onde(this.groin, OR, 0.7); });
      if (e > 12.6) { this.passer('fin'); s.fin(); } return;
    }
  }
}
