import * as THREE from 'three';
import type { Regard } from '../scenes/regard';
import type { Sens } from '../scenes/sens';
import type { Commandes } from './commandes';
import type { Sortie } from './chapitre';
import { vibrer, type Son } from './son';

// Un « vécu » : un film court qui avance tout seul, dans la peau d'un animal. On tourne la tête, rien d'autre.
// Les autres sens se dessinent par-dessus la vue, un à la fois. Une espèce ne décrit que son trajet, ses moments et ce qui bouge autour d'elle.

type P = [number, number, number];
/** À l'instant t, l'œil est en p et regarde vers. Entre deux clés, le mouvement est continu. */
export interface Cle { t: number; p: P; vers: P; /** On arrive ici d'un coup, dans le noir : un autre lieu, un autre moment. */ coupe?: boolean }
export interface Moment { t: number; faire(f: Vecu): void }
/** Le corps, toujours audible et sensible. Périodes en secondes ; 0 : absent. `allure` : comment la tête bouge en avançant. */
export interface Corps { coeur: number; force?: number; frequence?: number; souffle: number; allure: 'pas' | 'vol' | 'nage' | 'aucune'; foulee?: number; ampleur?: number }
export interface Scenario { duree: number; cles: Cle[]; moments: Moment[]; corps: Corps; /** Ouverture : 1, celle de l'écran ; plus, champ plus large. */ champ?: number; loin?: number; chaque?(dt: number, t: number, f: Vecu, k: number): void }

const S = THREE.MathUtils.smoothstep, D = THREE.MathUtils.damp, C = THREE.MathUtils.clamp;

export class Vecu {
  etape = 'film'; t = 0; total = 0; calme = false; corps: Corps;
  private sensVoulu = 0; private sensV = 1;
  readonly v = new THREE.Vector3();
  private lacet = 0; private tangage = 0; private repos = 9; private i = 0; private moments: Moment[]; private suite: { t: number; f: () => void }[] = []; private touche = 0; private pas = 0; private vit = 0; private av = new THREE.Vector3(); private cible = new THREE.Vector3();
  private coeurT = 0.4; private souffleT = 1; private dehors = true; private champ: number; private champVoulu: number; private champV = 1.2; private force = 0; private chaud = 0; private noir = 0; private avance = false;

  constructor(readonly s: Scenario, readonly r: Regard, readonly sens: Sens, readonly son: Son, private cmd: Commandes, private sortie: Sortie) {
    this.corps = { ...s.corps }; this.moments = [...s.moments].sort((a, b) => a.t - b.t); this.champ = this.champVoulu = s.champ ?? 1; r.camera.far = s.loin ?? 14; r.paupieres = 0; r.flou = 1; r.versAnimal = true; r.animal = 1; r.autresSens = 0; r.fond.set(0, 0, 0); sens.forceOdeur = 0; this.placer(0);
  }

  // Les outils de l'histoire.
  phrase(cle: string, duree = 4) { this.sortie.phrase(cle, duree); }
  /** Dans d secondes. */
  plusTard(d: number, f: () => void) { this.suite.push({ t: this.t + d, f }); }
  /** Un son que l'on voit : onde colorée, sous-titre, lueur au bord s'il vient de côté. */
  onde(p: THREE.Vector3, couleur: THREE.ColorRepresentation, force = 1, texte?: string) {
    if (this.avance) return; this.sens.onde(p, couleur, force); const c = this.cote(p); if (texte) this.sortie.sousTitre(texte, c); if (texte && Math.abs(c) > this.demiChamp()) this.sortie.bord(Math.sign(c), force);
  }
  /** Attache des formes à la tête : museau, bras, antennes. Repère : x à droite, y en haut, -z devant. À appeler dans `chaque`. */
  porter(o: THREE.Object3D) { o.position.copy(this.r.camera.position); o.quaternion.copy(this.r.camera.quaternion); }
  sousTitre(texte: string) { this.sortie.sousTitre(texte, 0); }
  /** Les autres sens par-dessus la vue : 0 absents, 0,5 mêlés, 1 presque seuls. En d secondes. */
  autresSens(k: number, d = 1.5) { this.sensVoulu = k; this.sensV = 2.4 / Math.max(0.1, d); }
  /** Odeur : une brume de la source vers l'animal, sur 6 points au plus. Force 0 : elle s'en va. */
  odeur(points: THREE.Vector3[] | null, force: number, couleur?: THREE.ColorRepresentation) { if (points?.length) { const n = points.length - 1; this.sens.odeur(Array.from({ length: 6 }, (_, i) => { const u = (i / 5) * n, k = Math.min(n - 1, Math.floor(u)); return n ? points[k].clone().lerp(points[k + 1], u - k) : points[0].clone(); }), this.sens.forceOdeur); } if (couleur !== undefined) this.sens.teinteOdeur(couleur); this.force = force; }
  /** Toucher : l'image frémit, un son grave, le téléphone vibre s'il le peut. */
  toucher(force: number, grave = true) { this.touche = Math.max(this.touche, force); if (this.avance) return; if (grave) this.son.souffle(null, 130, 0.8, 0.5 * force, 0.28, 0.6); vibrer(Math.round(18 + 40 * force)); }
  /** Champ : 1 normal, 1,6 très large, en d secondes. */
  ouvrirChamp(k: number, d = 2) { this.champVoulu = k; this.champV = 2.4 / Math.max(0.1, d); }
  /** Lumière chaude (positive) sur l'image, de 0 à 1. */
  chaleur(k: number) { this.chaud = k; }
  /** Angle vers un point ; positif à gauche. */
  cote(p: THREE.Vector3) { const c = this.r.camera; this.v.set(0, 0, -1).applyQuaternion(c.quaternion); const a = Math.atan2(p.x - c.position.x, p.z - c.position.z) - Math.atan2(this.v.x, this.v.z); return Math.atan2(Math.sin(a), Math.cos(a)); }
  get oeil() { return this.r.camera.position; }
  private demiChamp() { const c = this.r.camera; return Math.atan(Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) * c.aspect); }

  /** Va directement à un instant : pour les essais et les captures. */
  aller(e: string) { const but = Number(e) || 0; this.avance = true; const son = this.son.muet; this.son.muet = true; while (this.t < but) this.maj(1 / 20); this.son.muet = son; this.avance = false; this.r.autresSens = this.sensVoulu; }

  /** Courbe continue entre les clés, même si elles sont espacées inégalement. */
  private suivre(t: number, quoi: 'p' | 'vers', o: THREE.Vector3) {
    const L = this.s.cles, n = L.length; if (n === 1 || t <= L[0].t) return o.fromArray(L[0][quoi]); if (t >= L[n - 1].t) return o.fromArray(L[n - 1][quoi]);
    let i = 0; while (i < n - 2 && t >= L[i + 1].t) i++; const a = L[i], b = L[i + 1], d = b.t - a.t; if (b.coupe) return o.fromArray(a[quoi]); const debut = i === 0 || a.coupe, fin = i === n - 2 || L[i + 2].coupe, u = (t - a.t) / d, u2 = u * u, u3 = u2 * u, z = L[Math.max(0, i - 1)], c = L[Math.min(n - 1, i + 2)];
    const comp = (k: 0 | 1 | 2) => { const ma = debut ? 0 : (b[quoi][k] - z[quoi][k]) / (b.t - z.t), mb = fin ? 0 : (c[quoi][k] - a[quoi][k]) / (c.t - a.t); return (2 * u3 - 3 * u2 + 1) * a[quoi][k] + (u3 - 2 * u2 + u) * d * ma + (3 * u2 - 2 * u3) * b[quoi][k] + (u3 - u2) * d * mb; };
    return o.set(comp(0), comp(1), comp(2));
  }
  private placer(dt: number) {
    const c = this.r.camera, k = this.calme ? 0.25 : 1, a = this.corps, amp = (a.ampleur ?? 1) * k; this.suivre(this.t, 'p', c.position); this.suivre(this.t, 'vers', this.cible); if (dt) this.vit = D(this.vit, c.position.distanceTo(this.av) / dt, 5, dt); this.av.copy(c.position);
    const dir = this.v.subVectors(this.cible, c.position), cap = Math.atan2(dir.x, dir.z), haut = Math.atan2(dir.y, Math.hypot(dir.x, dir.z)); let roulis = 0, dy = 0, dx = 0; const f = a.foulee ?? 0.05, m = Math.min(1, this.vit / (f * 1.2));
    if (a.allure === 'pas') { const av = this.pas; this.pas += (this.vit * dt) / f; dy = Math.abs(Math.sin(this.pas)) * f * 0.12 * m; roulis = Math.sin(this.pas) * 0.03 * m; if (Math.floor(this.pas / Math.PI) !== Math.floor(av / Math.PI) && m > 0.3 && !this.avance) this.son.souffle(null, 700, 1.2, 0.07 * m, 0.06, 0.6); }
    if (a.allure === 'vol') { dy = Math.sin(this.total * 9.1) * 0.0016 + Math.sin(this.total * 2.3) * 0.006; dx = Math.sin(this.total * 1.7) * 0.006; roulis = Math.sin(this.total * 1.3) * 0.05; }
    if (a.allure === 'nage') { roulis = Math.sin(this.total * 1.1) * 0.035; dx = Math.sin(this.total * 2.2) * 0.004; dy = Math.sin(this.total * 0.7) * 0.005; }
    const tr = this.calme ? 0 : this.touche * 0.005; c.position.y += dy * amp + tr * Math.sin(this.total * 71); c.position.x += dx * amp + tr * Math.cos(this.total * 63); c.rotation.set(C(haut + this.tangage, -1.5, 1.5), cap + this.lacet + Math.PI, roulis * amp, 'YXZ'); c.updateMatrixWorld();
  }

  maj(dt: number) {
    if (this.etape === 'fin') { this.t += dt; return; } this.t += dt; this.total += dt; const { r, sens, son } = this, k = this.calme ? 0.25 : 1;
    // Regarder : la tête est libre, puis revient doucement vers ce qui compte.
    const L = this.cmd.lire(), rad = THREE.MathUtils.degToRad(r.camera.fov) / innerHeight; if (L.dx || L.dy) this.repos = 0; else this.repos += dt; this.lacet = C(this.lacet - L.dx * rad * 1.05, -2.9, 2.9); this.tangage = C(this.tangage - L.dy * rad, -0.9, 0.9); if (this.repos > 2.5 && !this.cmd.tient) { const q = Math.exp(-dt * 0.7); this.lacet *= q; this.tangage *= q; }
    while (this.i < this.moments.length && this.moments[this.i].t <= this.t) this.moments[this.i++].faire(this);
    for (const b of this.suite.filter((x) => x.t <= this.t)) { this.suite.splice(this.suite.indexOf(b), 1); b.f(); }
    const c = this.corps; if (!this.avance) {
      if (c.coeur && (this.coeurT -= dt) < 0) { this.coeurT = c.coeur; son.coeur(c.force ?? 0.14, c.frequence ?? 50); }
      if (c.souffle && (this.souffleT -= dt) < 0) { this.souffleT = c.souffle / 2; son.souffle(null, this.dehors ? 700 : 950, 0.7, 0.1, c.souffle * 0.4, this.dehors ? 0.6 : 1.5); this.dehors = !this.dehors; }
    }
    this.touche = Math.max(0, this.touche - dt * 1.8); this.champ = D(this.champ, this.champVoulu, this.champV, dt); r.camera.fov = C((r.fovBase as number) * this.champ, 20, 125); r.camera.updateProjectionMatrix();
    this.placer(dt); this.s.chaque?.(dt, this.t, this, k);
    sens.forceOdeur = D(sens.forceOdeur, this.force * (1 + 0.6 * r.autresSens), 2, dt); sens.maj(dt, r.camera.position, r.camera, 1 - 0.5 * r.autresSens); if (!this.avance) son.oreille(r.camera.position, new THREE.Vector3(0, 0, -1).applyQuaternion(r.camera.quaternion), new THREE.Vector3(0, 1, 0).applyQuaternion(r.camera.quaternion));
    r.autresSens = D(r.autresSens, this.sensVoulu, this.sensV, dt); r.chaleur = D(r.chaleur, this.chaud, 1.5, dt); this.noir = S(this.t, 0, 1.2); for (const x of this.s.cles) if (x.coupe) this.noir *= S(Math.abs(this.t - x.t), 0.05, 0.9);
    r.noir = this.noir; if (this.t >= this.s.duree) { this.etape = 'fin'; this.t = 0; this.sortie.fin(); }
  }
}
