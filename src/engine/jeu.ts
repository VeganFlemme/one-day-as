import * as THREE from 'three';
import type { Evenement, Intensite, PaquetEspece } from '../types';
import { creerLieu, type Lieu } from './place';
import { matierePeau } from './body';
import { Troupeau, type Congenere } from './troupeau';
import { Vision } from '../senses/vision';
import { Odorat } from '../senses/odorat';
import { LIBELLES, type Ouie } from '../senses/ouie';
import { sentir } from '../senses/toucher';

export interface Repas { inactif: number; alimentation: number; autre: number }
export interface Affichage {
  carte(id: string): void; son(libelle: string, u: number, visible: boolean): void;
  etat(e: { heure: number; phase: string; action: string; couche: boolean; derriere: { angle: number; d: number }[] }): void;
  fin(): void;
}
const FORCE: Record<Intensite, number> = { doux: 0.3, realiste: 0.75, intense: 1 };
const { clamp, damp } = THREE.MathUtils;

export class Jeu {
  scene = new THREE.Scene(); rendu: THREE.WebGLRenderer; vision: Vision;
  private lieu: Lieu; private troupeau: Troupeau; private odorat: Odorat; private groin: THREE.Mesh | null = null;
  heure: number; t = 0; marche = false; enPause = true; intensite: Intensite = 'doux'; confort = false;
  temps: Repas = { inactif: 0, alimentation: 0, autre: 0 }; vues = new Set<string>();
  avancer = false; agir = false;
  private j = { x: 0.35, z: 0.35, cap: 2.5, couche: true };
  private oeil = 0.24; private fouille = 0; private touche = 0; private toucheVoulue = 0; private toucheFin = 0;
  private lum = 0; private noir = 0; private prochainPas = 0; private prochainSon = 0; private prochaineToux = 9; private oisif = 0; private derniereAction = ''; private balance = 0;
  private faits = new Set<Evenement>(); private indexCarte = -1; private boucle = 0; private avant = 0; private lent = 0; private mesures = 0; private finie = false;
  private visiteur: { c: Congenere; e: Evenement; debut: number; fin: number; suivant: number } | null = null;

  constructor(canvas: HTMLCanvasElement, private p: PaquetEspece, private ouie: Ouie, private vue: Affichage, pret: () => void) {
    this.rendu = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.rendu.shadowMap.enabled = true; this.rendu.shadowMap.type = THREE.PCFShadowMap; this.rendu.shadowMap.autoUpdate = false;
    const g = new THREE.LoadingManager(pret);
    this.lieu = creerLieu(p.journee, p.textures, g); this.scene.add(this.lieu.groupe);
    this.vision = new Vision(this.rendu, p.espece);
    this.troupeau = new Troupeau(p.espece, p.corps, p.journee, this.lieu, this.scene, (type, x, y, z, f) => this.bruit(type, x, y, z, f));
    this.odorat = new Odorat(p.journee, this.lieu); this.scene.add(this.odorat.groupe);
    if (p.espece.corps.museau) {
      const geo = new THREE.CapsuleGeometry(0.036, 0.12, 10, 24).rotateX(-Math.PI / 2 + 0.24), n = geo.attributes.position.count, c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const k = THREE.MathUtils.smoothstep(-geo.attributes.position.getZ(i), 0.05, 0.1); for (let q = 0; q < 3; q++) c[i * 3 + q] = THREE.MathUtils.lerp(p.corps.couleurs.peau[q], p.corps.couleurs.chaud[q], k); }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      this.groin = new THREE.Mesh(geo, matierePeau(p.corps.couleurs.sale, 4)); this.groin.layers.set(1); this.scene.add(this.groin);
    }
    this.scene.traverse((o) => { if (o instanceof THREE.Light) o.layers.enable(1); });
    this.heure = p.journee.debut; this.vision.lacet = this.j.cap;
    for (let i = 0; i < 90; i++) this.troupeau.pousser(this.j);
    this.lieu.lumiere(0);
  }

  get vitesse() { const j = this.p.journee; return (j.fin - j.debut) / j.dureeSecondes; }
  phase() { return [...this.p.journee.phases].reverse().find((f) => this.heure >= f.h) ?? this.p.journee.phases[0]; }

  demarrer(heure?: number) {
    this.temps = { inactif: 0, alimentation: 0, autre: 0 }; this.vues.clear(); this.finie = false; this.noir = 0; this.j.couche = true;
    this.allerA(heure ?? this.p.journee.debut); this.enPause = false; this.marche = true; this.avant = performance.now();
    cancelAnimationFrame(this.boucle); this.boucle = requestAnimationFrame(this.image);
  }
  arreter() { this.marche = false; cancelAnimationFrame(this.boucle); this.rendu.setRenderTarget(null); this.rendu.setClearColor(0, 1); this.rendu.clear(); }
  pause(p: boolean) { this.enPause = p; this.avant = performance.now(); this.avancer = this.agir = false; }

  allerA(h: number) {
    const j = this.p.journee; this.heure = h; this.faits = new Set(j.evenements.filter((e) => e.h < h));
    this.indexCarte = -2; this.lum = this.eclairage(); this.visiteur = null; this.toucheVoulue = 0;
  }
  suivante() { const f = this.p.journee.phases.find((q) => q.h > this.heure + 0.01); if (f) this.allerA(f.h); else this.heure = this.p.journee.fin; }

  tourner(dx: number, dy: number) {
    const k = this.vision.parPixel; this.vision.lacet += dx * k; this.vision.tangage = clamp(this.vision.tangage + dy * k, -0.9, 0.7);
    if (this.j.couche) this.vision.lacet = this.j.cap + clamp(Math.atan2(Math.sin(this.vision.lacet - this.j.cap), Math.cos(this.vision.lacet - this.j.cap)), -1.3, 1.3);
  }

  communiquer(long: boolean) {
    const c = this.p.espece.communication, s = long ? c.long : c.court; this.oisif = 0;
    this.ouie.jouer(s.son, null, long ? 0.6 : 0.8); this.vue.carte(s.affirmation); this.vues.add(s.affirmation); sentir(long ? 60 : 25);
    const r = this.troupeau.entendre(this.j.x, this.j.z, long, this.t);
    if (r) setTimeout(() => { if (this.marche && !this.enPause) { this.bruit('grognement', r.x, 0.4, r.z, 0.8); this.montrer(c.reponse); } }, long ? 1900 : 1600);
  }

  montrer(id: string) { this.vues.add(id); this.vue.carte(id); }

  /** Ce que touche un appui long. */
  designer(px: number, py: number): string | null {
    const d = this.vision.rayon(px, py); if (!d) return null;
    const o = this.vision.position, r = new THREE.Ray(o, d), p = new THREE.Vector3(); let mieux = 1e9, type = '';
    const essai = (c: THREE.Vector3, rayon: number, t: string) => { const q = r.intersectSphere(new THREE.Sphere(c, rayon), p); if (q) { const l = q.distanceTo(o); if (l < mieux) { mieux = l; type = t; } } };
    for (const c of this.troupeau.membres) for (const k of [0.45, 0, -0.35]) essai(new THREE.Vector3(c.x + Math.cos(c.cap) * k, c.etat === 'repos' ? 0.17 : 0.42, c.z - Math.sin(c.cap) * k), 0.2, 'porc');
    for (const q of this.lieu.reperes) essai(q.pos, q.rayon, q.type);
    if (d.y < -0.02) { const l = -o.y / d.y, x = o.x + d.x * l, z = o.z + d.z * l; if (l < mieux && Math.abs(x) < this.lieu.demi[0] && Math.abs(z) < this.lieu.demi[1]) type = Math.random() < 0.5 ? 'sol' : 'fentes'; else if (l < mieux) type = 'voisin'; }
    return this.p.journee.toucher[type || 'voisin'] ?? null;
  }

  private bruit(type: string, x: number, y: number, z: number, force = 1) {
    this.ouie.jouer(type, [x, y, z], force); const l = LIBELLES[type]; if (l && this.marche) { const p = this.vision.placer(x, z); this.vue.son(l, p.u, p.visible); }
  }
  private eclairage() { const l = this.p.journee.lumiere; return this.heure >= l.allumage && this.heure < l.extinction ? 1 : 0; }

  private contexte() {
    const l = this.vision.lacet, nx = this.vision.position.x + Math.cos(l) * 0.24, nz = this.vision.position.z - Math.sin(l) * 0.24;
    let mieux = 'defaut', d = 0.42;
    if (this.j.couche) return { type: 'defaut', c: null };
    for (const r of this.lieu.reperes) if (r.pos.y < 1) { const e = Math.hypot(r.pos.x - nx, r.pos.z - nz); if (e < d) { d = e; mieux = r.type; } }
    if (mieux !== 'defaut') return { type: mieux, c: null };
    const c = this.troupeau.membres.find((m) => [0.5, 0, -0.4].some((k) => Math.hypot(m.x + Math.cos(m.cap) * k - nx, m.z - Math.sin(m.cap) * k - nz) < 0.25));
    return { type: c ? 'porc' : 'defaut', c: c ?? null };
  }

  /** Fait avancer la simulation. Public pour pouvoir être testé image par image. */
  avancerDe(dt: number) {
    this.t += dt; const j = this.p.journee, e = this.p.espece, J = this.j; this.heure += dt * this.vitesse;
    const ph = this.phase(); this.troupeau.animer(ph.actif, this.t);
    // La lumière change en douceur : aucun éclair.
    this.lum = damp(this.lum, this.eclairage(), 1.1, dt); this.lieu.lumiere(this.lum);

    // Posture : le corps se lève pendant les périodes actives et se recouche quand le joueur ne fait plus rien.
    if (this.avancer || this.agir) this.oisif = 0; else this.oisif += dt;
    if (J.couche && (this.avancer || (ph.actif && this.derniereAction !== ph.nom + ph.h))) { J.couche = false; this.oisif = 0; }
    if (ph.actif) this.derniereAction = ph.nom + ph.h;
    if (!J.couche && !ph.actif && this.oisif > 5) J.couche = true;

    const ctx = this.contexte(); let pas = 0;
    if (this.avancer && !this.agir && this.oeil > e.corps.oeilDebout - 0.12) {
      const d = Math.atan2(Math.sin(this.vision.lacet - J.cap), Math.cos(this.vision.lacet - J.cap)); J.cap += clamp(d, -2.2 * dt, 2.2 * dt);
      pas = Math.max(0, Math.cos(d)); J.x += Math.cos(J.cap) * e.corps.vitesse * pas * dt; J.z -= Math.sin(J.cap) * e.corps.vitesse * pas * dt;
      this.prochainPas -= dt * pas; if (this.prochainPas < 0) { this.prochainPas = 0.4; this.ouie.jouer('pas', null, 0.3); }
    }
    this.balance += dt * pas * 8;
    this.fouille = damp(this.fouille, this.agir ? 1 : 0, 6, dt);
    if (this.agir && this.t > this.prochainSon) {
      this.prochainSon = this.t + 0.6; const son = ({ mangeoire: 'mastication', abreuvoir: 'eau', chaine: 'chaine', porc: 'grognement' } as Record<string, string>)[ctx.type] ?? 'raclement';
      this.ouie.jouer(son, null, son === 'raclement' ? 0.5 : 0.6); sentir(ctx.type === 'defaut' ? 35 : 15); this.lieu.bousculer(ctx.type);
      const id = j.contexte[ctx.type === 'defaut' ? 'sol' : ctx.type]; if (id && !this.vues.has(`agi:${id}`)) { this.vues.add(`agi:${id}`); this.montrer(ctx.type === 'porc' ? j.toucher.porc : id); }
      if (ctx.c && ctx.c.etat === 'repos' && Math.random() < 0.35) { ctx.c.etat = 'errance'; ctx.c.fin = this.t + 3; ctx.c.but = { x: ctx.c.x * 0.3, z: ctx.c.z * 0.3 }; }
    }
    const nature = J.couche ? 'inactif' : this.agir && (ctx.type === 'mangeoire' || ctx.type === 'abreuvoir') ? 'alimentation' : 'autre'; this.temps[nature] += dt;

    // Évènements et cartes de la journée.
    for (const ev of j.evenements) if (!this.faits.has(ev) && this.heure >= ev.h) { this.faits.add(ev); this.evenement(ev); }
    const k = j.cartes.filter((c) => c.h <= this.heure).length - 1; if (k !== this.indexCarte) { this.indexCarte = k; if (k >= 0) this.montrer(j.cartes[k].id); }
    this.visite();
    if ((this.prochaineToux -= dt) < 0) { this.prochaineToux = 18 + Math.random() * 16; const v = this.lieu.casesVoisines[Math.floor(Math.random() * this.lieu.casesVoisines.length)]; this.bruit('toux', v.cx * 0.8, 0.4, v.cz * 0.8, 0.7); }

    this.troupeau.maj(dt, this.t, Object.assign(J, { oeil: { x: this.vision.position.x, z: this.vision.position.z } })); this.lieu.maj(dt);
    const faim = ph.actif ? 1 : 0.15; this.odorat.maj(dt, faim, Math.max(this.lum, 0.25));
    if (J.couche) this.tourner(0, 0); else if (!this.avancer) { const d = Math.atan2(Math.sin(this.vision.lacet - J.cap), Math.cos(this.vision.lacet - J.cap)); if (Math.abs(d) > 1.1) J.cap += (d - Math.sign(d) * 1.1) * Math.min(1, dt * 5); }

    // Position de l'œil.
    this.oeil = damp(this.oeil, J.couche ? e.corps.oeilCouche : e.corps.oeilDebout, 3, dt); this.touche = damp(this.touche, this.toucheVoulue, 5, dt);
    const cible = ctx.type === 'abreuvoir' || ctx.type === 'chaine' ? 0.02 : 1, b = this.confort ? 0 : 1, l = this.vision.lacet, av = e.corps.avantOeil + this.fouille * 0.05;
    const y = this.oeil - this.fouille * (this.oeil - 0.2) * cible + Math.abs(Math.sin(this.balance)) * 0.012 * b + Math.sin(this.t * 1.7) * 0.003 * b + (this.agir ? Math.sin(this.t * 7) * 0.007 * b : 0);
    const [hw, hd] = this.lieu.demi;
    this.vision.position.set(clamp(J.x + Math.cos(J.cap) * av * 0.6 + Math.cos(l) * av * 0.4, -hw + 0.09, hw - 0.09), y, clamp(J.z - Math.sin(J.cap) * av * 0.6 - Math.sin(l) * av * 0.4, -hd + 0.09, hd - 0.09));
    if (this.groin) { const q = this.vision.position, inc = Math.min(this.vision.tangage, 0) * 0.4 - this.fouille * 0.25; this.groin.rotation.set(inc, l - Math.PI / 2, 0, 'YXZ'); this.groin.position.set(q.x + Math.cos(l) * 0.125, q.y - 0.098, q.z - Math.sin(l) * 0.125); }
    this.ouie.ecouter(this.vision.position.x, y, this.vision.position.z, l);

    this.noir = damp(this.noir, this.heure > j.fin - 0.35 ? 0 : 1, 2, dt);
    if (this.heure >= j.fin && !this.finie) { this.finie = true; this.enPause = true; this.vue.fin(); }
  }

  private evenement(e: Evenement) {
    const m = this.lieu.reperes.find((r) => r.type === 'mangeoire');
    if (e.type === 'distribution' && m) this.bruit('distribution', m.pos.x, 0.8, m.pos.z, 0.5);
    if (e.type === 'dispute') { const [a, b] = this.troupeau.membres; b.etat = 'flairer'; b.cible = a; b.a.pose = 'debout'; b.fin = this.t + 5; this.bruit('cri', a.x, 0.4, a.z, 0.8); }
    if (e.type === 'contact') {
      const d = e.secondes![this.intensite]; const c = this.troupeau.approcher(this.j.x, this.j.z, e.cote ?? 1, this.j.cap, this.t, d);
      this.visiteur = { c, e, debut: this.t + 1.6, fin: this.t + 1.6 + d, suivant: 0 };
    }
  }
  private visite() {
    const v = this.visiteur; if (!v || this.t < v.debut) return;
    if (v.suivant === 0) { if (v.e.carte) this.montrer(v.e.carte); v.suivant = this.t; }
    if (this.t > v.fin) { this.visiteur = null; this.toucheVoulue = 0; v.c.fin = this.t; return; }
    if (this.t >= v.suivant) { v.suivant = this.t + 0.75; this.toucheVoulue = (v.e.cote ?? 1) * FORCE[this.intensite]; sentir(50 * FORCE[this.intensite]); this.ouie.jouer('sourd', null, FORCE[this.intensite]); v.c.a.macher = 1; } else if (this.t > v.suivant - 0.4) this.toucheVoulue *= 0.9;
  }

  dessiner(dt: number) {
    this.rendu.shadowMap.needsUpdate = true;
    this.vision.rendre(this.scene, dt, this.confort ? this.touche * 0.4 : this.touche, 1.2 + (1 - this.lum) * 1.5, this.noir);
  }
  private publier = 0;
  private image = (n: number) => {
    if (!this.marche) return; this.boucle = requestAnimationFrame(this.image);
    const brut = (n - this.avant) / 1000; this.avant = n; if (this.enPause) return;
    const dt = clamp(brut, 0, 0.1); this.avancerDe(dt); if (!this.enPause) this.dessiner(dt);
    // Si l'appareil peine, la finesse baisse ; jamais le contenu.
    this.lent += brut; if (++this.mesures >= 45) { if (this.lent / this.mesures > 1 / 27) this.vision.baisserQualite(); this.lent = this.mesures = 0; }
    if ((this.publier -= dt) < 0) { this.publier = 0.15; this.informer(); }
  };
  informer() {
    const c = this.contexte(), a = this.p.espece.action;
    const derriere = this.troupeau.membres.map((m) => { const p = this.vision.placer(m.x, m.z); return { angle: p.angle, d: Math.hypot(m.x - this.vision.position.x, m.z - this.vision.position.z) }; }).filter((q) => q.d < 2);
    this.vue.etat({ heure: this.heure, phase: this.phase().nom, action: a[c.type] ?? a.defaut, couche: this.j.couche, derriere });
  }
}
