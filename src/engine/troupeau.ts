import * as THREE from 'three';
import type { Corps, Espece, Journee } from '../types';
import { Animal, creerModele, type Modele } from './body';
import type { Lieu, Repere } from './place';

// Les congénères : se coucher, se lever, manger, explorer, se pousser. Le niveau d'activité vient de la journée.

type Etat = 'repos' | 'errance' | 'manger' | 'boire' | 'fouiller' | 'macher' | 'flairer';
export interface Congenere {
  a: Animal; x: number; z: number; cap: number; etat: Etat; fin: number; but: { x: number; z: number } | null;
  cible: Congenere | null; capVoulu: number | null; reaction: number; pas: number;
}
export type Bruit = (type: string, x: number, y: number, z: number, force?: number) => void;

/** Disques qui portent un corps : distance au centre, part du rayon. Le premier est la tête. */
const APPUIS: [number, number][] = [[0.66, 0.55], [0.42, 1], [0.03, 1], [-0.36, 1]];
const hasard = (a: number, b: number) => a + Math.random() * (b - a);
const ecart = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class Troupeau {
  membres: Congenere[] = [];
  private voisins: Animal[] = [];
  private modele: Modele;
  private enPeriode = false;
  /** Au début d'une période active, les porcs se lèvent les uns après les autres. */
  animer(actif: boolean, t: number) {
    if (actif && !this.enPeriode) for (const c of this.membres) c.fin = Math.min(c.fin, t + hasard(0.3, 4));
    this.enPeriode = actif;
  }

  constructor(private espece: Espece, corps: Corps, journee: Journee, private lieu: Lieu, scene: THREE.Scene, private bruit: Bruit) {
    this.modele = creerModele(corps);
    const [hw, hd] = lieu.demi, n = journee.lieu.groupe - 1;
    for (let i = 0; i < n; i++) {
      const a = new Animal(corps, this.modele, false, i * 3.7 + 1);
      a.objet.scale.setScalar(hasard(0.94, 1.03)); scene.add(a.objet);
      const c: Congenere = { a, x: -hw + 0.45 + ((i % 4) / 3) * (2 * hw - 0.9), z: -hd + 0.35 + (Math.floor(i / 4) / 2) * (2 * hd - 0.7), cap: hasard(0, 6.28), etat: 'repos', fin: hasard(4, 20), but: null, cible: null, capVoulu: null, reaction: 0, pas: 0 };
      a.poser(Math.random() < 0.55 ? 'flanc' : 'ventre'); this.membres.push(c);
    }
    for (const [k, v] of lieu.casesVoisines.entries()) for (let i = 0; i < journee.lieu.voisins; i++) {
      const a = new Animal(corps, this.modele, true, 50 + k * 9 + i * 2.3);
      a.poser(i === 0 ? 'debout' : i % 2 ? 'flanc' : 'ventre');
      a.objet.position.set(v.cx + (i % 3 - 1) * 0.95, 0, v.cz + (i < 3 ? -0.6 : 0.5)); a.objet.rotation.y = i * 1.9 + k;
      scene.add(a.objet); this.voisins.push(a);
    }
  }

  private repere(t: string) { return this.lieu.reperes.find((r) => r.type === t); }

  private choisir(c: Congenere, t: number) {
    const [hw, hd] = this.lieu.demi, bouge = Math.random() < (this.enPeriode ? 0.8 : 0.1);
    c.cible = null; c.but = null; c.capVoulu = null;
    if (!bouge) { if (c.etat !== 'repos') c.a.pose = Math.random() < 0.5 ? 'flanc' : 'ventre'; c.etat = 'repos'; c.fin = t + (this.enPeriode ? hasard(3, 8) : hasard(7, 22)); return; }
    const mange = this.membres.some((m) => m !== c && m.etat === 'manger'), r = Math.random();
    const vers = (e: Etat, p: Repere | undefined, d: number) => {
      if (!p) return false;
      const a = Math.atan2(-p.pos.z, -p.pos.x) + hasard(-0.3, 0.3);
      c.etat = e; c.but = { x: p.pos.x + Math.cos(a) * d, z: p.pos.z + Math.sin(a) * d }; c.fin = t + hasard(6, 11); c.capVoulu = Math.atan2(-(p.pos.z - c.but.z), p.pos.x - c.but.x); return true;
    };
    if (!mange && r < 0.45 && vers('manger', this.repere('mangeoire'), 0.72)) return;
    if (r < 0.52 && vers('boire', this.repere('abreuvoir'), 0.8)) return;
    if (r < 0.62 && vers('macher', this.repere('chaine'), 0.72)) return;
    if (r < 0.78) { c.etat = 'flairer'; c.cible = this.membres[Math.floor(Math.random() * this.membres.length)]; if (c.cible === c) c.cible = null; c.fin = t + hasard(4, 8); return; }
    c.etat = r < 0.9 ? 'fouiller' : 'errance';
    c.but = { x: hasard(-hw + 0.5, hw - 0.5), z: hasard(-hd + 0.4, hd - 0.4) }; c.fin = t + hasard(4, 9);
  }

  /** Les porcs proches réagissent à un cri du joueur. */
  entendre(x: number, z: number, long: boolean, t: number) {
    const tri = [...this.membres].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    tri.slice(0, long ? 7 : 3).forEach((c, i) => {
      c.reaction = t + 2.5 + i * 0.2;
      if (long && i < 2 && c.etat === 'repos') { c.etat = 'errance'; c.a.pose = 'debout'; c.fin = t + 4; c.but = { x: c.x + (c.x - x) * 0.5, z: c.z + (c.z - z) * 0.5 }; }
    });
    return tri[0];
  }

  /** Un congénère vient au contact du joueur. */
  approcher(x: number, z: number, cote: number, cap: number, t: number, duree: number) {
    const fx = Math.cos(cap), fz = -Math.sin(cap), c = [...this.membres].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    c.etat = 'errance'; c.a.pose = 'debout'; c.cible = null; c.fin = t + duree + 3;
    const px = x + fx * 0.05 - fz * cote * 0.85, pz = z + fz * 0.05 + fx * cote * 0.85;
    c.but = { x: px, z: pz }; c.capVoulu = Math.atan2(-(z - pz), x - px);
    return c;
  }

  maj(dt: number, t: number, joueur: { x: number; z: number; cap: number; couche: boolean; oeil?: { x: number; z: number } }) {
    const v = this.espece.corps.vitesse * 0.75;
    for (const c of this.membres) {
      if (t > c.fin) this.choisir(c, t);
      if (c.cible) { const d = Math.atan2(c.z - c.cible.z, c.x - c.cible.x); c.but = { x: c.cible.x + Math.cos(d) * 0.8, z: c.cible.z + Math.sin(d) * 0.8 }; c.capVoulu = Math.atan2(-(c.cible.z - c.z), c.cible.x - c.x); }
      let marche = 0, arrive = true;
      if (c.etat !== 'repos') {
        if (c.a.pose === 'flanc' || c.a.pose === 'ventre') { c.a.pose = 'debout'; if (Math.random() < 0.5) this.bruit('grognement', c.x, 0.5, c.z, 0.5); }
        if (c.but) {
          const dx = c.but.x - c.x, dz = c.but.z - c.z, d = Math.hypot(dx, dz);
          if (d > 0.12) {
            arrive = false;
            const e = ecart(Math.atan2(-dz, dx), c.cap); c.cap += THREE.MathUtils.clamp(e, -1.6 * dt, 1.6 * dt);
            marche = Math.max(0, Math.cos(e)); c.x += Math.cos(c.cap) * v * marche * dt; c.z -= Math.sin(c.cap) * v * marche * dt;
          } else if (c.capVoulu !== null) c.cap += THREE.MathUtils.clamp(ecart(c.capVoulu, c.cap), -1.5 * dt, 1.5 * dt);
        }
        c.a.pose = arrive && (c.etat === 'fouiller' || c.etat === 'manger') ? 'groinAuSol' : 'debout';
        c.a.macher = arrive && c.etat !== 'errance' ? 1 : 0;
        if (arrive && c.etat === 'macher') this.lieu.bousculer('chaine');
        c.pas -= dt * marche; if (c.pas < 0) { c.pas = 0.42; if (marche > 0.3) this.bruit('pas', c.x, 0.05, c.z, 0.25); }
        if (arrive && Math.random() < dt * 0.9) this.bruit(c.etat === 'manger' ? 'mastication' : c.etat === 'macher' ? 'chaine' : c.etat === 'boire' ? 'eau' : 'grognement', c.x + Math.cos(c.cap) * 0.6, 0.3, c.z - Math.sin(c.cap) * 0.6, 0.5);
      } else c.a.macher = 0;
      c.a.marche = THREE.MathUtils.damp(c.a.marche, marche, 8, dt);
      const vers = t < c.reaction ? THREE.MathUtils.clamp(ecart(Math.atan2(-(joueur.z - c.z), joueur.x - c.x), c.cap), -1.1, 1.1) : 0;
      c.a.alerte = THREE.MathUtils.damp(c.a.alerte, t < c.reaction ? 1 : 0, 6, dt); c.a.regard = THREE.MathUtils.damp(c.a.regard, vers, 4, dt);
    }
    this.pousser(joueur);
    for (const c of this.membres) { c.a.objet.position.set(c.x, 0, c.z); c.a.objet.rotation.y = c.cap; c.a.maj(dt, t); }
    this.voisins.forEach((a) => a.maj(dt, t));
  }

  /** Répartition des corps : chacun est approché par quatre disques qui se repoussent. */
  pousser(j: { x: number; z: number; cap: number; couche: boolean; oeil?: { x: number; z: number } } | null) {
    const corps: { x: number; z: number; cap: number; m: number }[] = this.membres.map((c) => Object.assign(c, { m: c.etat === 'repos' ? 5 : 1 }) as Congenere & { m: number });
    if (j) corps.push(Object.assign(j, { m: j.couche ? 5 : 1.4 }));
    const [hw, hd] = this.lieu.demi, R = this.espece.corps.rayon, bouger = (c: { x: number; z: number; cap: number }, o: number, dx: number, dz: number) => {
      c.x += dx; c.z += dz; c.cap += THREE.MathUtils.clamp(o * (-Math.sin(c.cap) * dx - Math.cos(c.cap) * dz) * 2.2, -0.05, 0.05);
    };
    for (let it = 0; it < 3; it++) {
      for (let a = 0; a < corps.length; a++) for (let b = a + 1; b < corps.length; b++) {
        const A = corps[a], B = corps[b]; if ((A.x - B.x) ** 2 + (A.z - B.z) ** 2 > 2.2) continue;
        for (const [p, rp] of APPUIS) for (const [q, rq] of APPUIS) {
          const dx = A.x + Math.cos(A.cap) * p - B.x - Math.cos(B.cap) * q, dz = A.z - Math.sin(A.cap) * p - B.z + Math.sin(B.cap) * q, d = Math.hypot(dx, dz) || 0.01, e = R * (rp + rq) - d;
          if (e <= 0) continue;
          const f = (e * 0.35) / d, s = A.m + B.m; bouger(A, p, (dx * f * B.m) / s, (dz * f * B.m) / s); bouger(B, q, (-dx * f * A.m) / s, (-dz * f * A.m) / s);
        }
      }
      // Aucun corps ne traverse l'œil du joueur, sinon on verrait l'intérieur d'un autre porc.
      if (j?.oeil) for (const c of this.membres) for (const [p, rp] of [...APPUIS, [0.8, 0.4]]) {
        const dx = c.x + Math.cos(c.cap) * p - j.oeil.x, dz = c.z - Math.sin(c.cap) * p - j.oeil.z, d = Math.hypot(dx, dz) || 0.01, e = R * rp + 0.12 - d;
        if (e > 0) bouger(c, p, (dx / d) * e * 0.7, (dz / d) * e * 0.7);
      }
      for (const c of corps) for (const [p, rp] of APPUIS) {
        const r = R * 0.9 * rp, x = c.x + Math.cos(c.cap) * p, z = c.z - Math.sin(c.cap) * p;
        const dx = Math.max(-hw + r - x, 0) - Math.max(x - hw + r, 0), dz = Math.max(-hd + r - z, 0) - Math.max(z - hd + r, 0);
        if (dx || dz) bouger(c, p, dx * 0.6, dz * 0.6);
        for (const o of this.lieu.reperes) if (o.solide) { const ex = x - o.pos.x, ez = z - o.pos.z, d = Math.hypot(ex, ez) || 0.01, e = o.solide + r * 0.6 - d; if (e > 0) bouger(c, p, (ex / d) * e * 0.5, (ez / d) * e * 0.5); }
      }
    }
  }
}
