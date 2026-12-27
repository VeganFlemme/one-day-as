import type { Vector3 } from 'three';
import { octets } from './fichiers';

// Son spatial. Les voix viennent d'enregistrements ; le corps, l'air et le métal sont fabriqués ici.

export interface Banques { [nom: string]: { fichier: string; voix: Record<string, number[][]> } }
/** Un son continu que l'on règle pendant qu'il joue : volume, hauteur (1 : d'origine), place. */
export interface Continu { gain(v: number, duree?: number): void; hauteur(k: number, duree?: number): void; ici(p: Vector3): void; arreter(duree?: number): void }
const RIEN: Continu = { gain() {}, hauteur() {}, ici() {}, arreter() {} };
interface Options { gain?: number; hauteur?: number; retard?: number }

export class Son {
  ctx: AudioContext; private sortie: GainNode; private voile: BiquadFilterNode; private salle: ConvolverNode; private tampons: Record<string, AudioBuffer> = {}; private dernier: Record<string, number> = {}; private bruit: AudioBuffer; private air: GainNode;
  private brut: Promise<[string, ArrayBuffer][]>; private banques: Banques;

  /** À créer pendant le chargement ; `demarrer` doit suivre un geste de la personne. */
  constructor(banques: Banques, adresses: Record<string, string>) {
    this.banques = banques; this.brut = Promise.all(Object.entries(adresses).map(async ([k, u]) => [k, await octets(u)] as [string, ArrayBuffer]));
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' })); this.sortie = c.createGain(); this.sortie.gain.value = 0;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.2;
    this.voile = c.createBiquadFilter(); this.voile.type = 'lowpass'; this.voile.frequency.value = 170; this.voile.Q.value = 0.4;
    this.voile.connect(this.sortie); this.sortie.connect(lim).connect(c.destination);
    const n = c.sampleRate, imp = c.createBuffer(2, n * 1.1, n); for (let k = 0; k < 2; k++) { const d = imp.getChannelData(k); let bas = 0; for (let i = 0; i < d.length; i++) { const t = i / n; bas += ((Math.random() * 2 - 1) - bas) * (0.55 * Math.exp(-t * 3) + 0.06); d[i] = bas * Math.exp(-t * 6.2) * (t < 0.008 ? t / 0.008 : 1); } } // salle basse, murs durs
    this.salle = c.createConvolver(); this.salle.buffer = imp; const g = c.createGain(); g.gain.value = 0.5; this.salle.connect(g).connect(this.voile);
    this.bruit = c.createBuffer(1, n * 4, n); const d = this.bruit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.air = c.createGain(); this.air.gain.value = 0; this.air.connect(this.voile);
  }
  async demarrer() {
    void this.ctx.resume(); // sans attendre : si le navigateur refuse le son, l'histoire commence quand même
    for (const [k, b] of await this.brut) this.tampons[k] = await this.ctx.decodeAudioData(b.slice(0));
  }
  private vers(p: AudioParam, v: number, duree: number) { const t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + Math.max(0.01, duree)); }
  volume(v: number, duree = 0.5) { this.vers(this.sortie.gain, v, duree); }
  /** Du son étouffé (170 Hz) au son ouvert (18 kHz). */
  ouvrir(f: number, duree: number) { const t = this.ctx.currentTime, p = this.voile.frequency; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.exponentialRampToValueAtTime(f, t + duree); }
  pause(oui: boolean) { return oui ? this.ctx.suspend() : this.ctx.resume(); }

  /** L'oreille : position, direction du regard et haut de la tête. */
  oreille(p: Vector3, avant: Vector3, haut: Vector3) {
    const l = this.ctx.listener; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = avant.x; l.forwardY.value = avant.y; l.forwardZ.value = avant.z; l.upX.value = haut.x; l.upY.value = haut.y; l.upZ.value = haut.z; }
    else { l.setPosition(p.x, p.y, p.z); l.setOrientation(avant.x, avant.y, avant.z, haut.x, haut.y, haut.z); }
  }
  private place(p: Vector3 | null, echo: number): AudioNode {
    if (!p) return this.voile; const n = this.ctx.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = 0.35; n.rolloffFactor = 0.8; n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; n.connect(this.voile);
    const g = this.ctx.createGain(); g.gain.value = echo; n.connect(g).connect(this.salle); return n;
  }
  /** Joue une voix au hasard, jamais deux fois la même de suite. Rend sa durée. `p` nul : dans la tête. */
  voix(banque: string, groupe: string, p: Vector3 | null, { gain = 1, hauteur = 1, retard = 0 }: Options = {}) {
    if (this.muet) return 0; const L = this.banques[banque].voix[groupe], cle = banque + groupe; let i = Math.floor(Math.random() * L.length); if (i === this.dernier[cle]) i = (i + 1) % L.length; this.dernier[cle] = i; const [debut, duree] = L[i], b = this.tampons[banque]; if (!b) return duree;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = hauteur * (0.96 + Math.random() * 0.08); g.gain.value = gain; s.connect(g).connect(this.place(p, 0.3)); s.start(this.ctx.currentTime + retard, Math.max(0, debut - 0.01), duree + 0.03); return duree / hauteur;
  }
  /** Pendant une avance rapide, rien ne sonne. */
  muet = false;
  /** Un enregistrement qui tourne en boucle. `p` nul : partout autour. */
  boucle(banque: string, groupe: string, gain = 0, p: Vector3 | null = null, hauteur = 1): Continu {
    const L = this.banques[banque]?.voix[groupe], b = this.tampons[banque]; if (!L || !b) return RIEN; const [debut, duree] = L[0], s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = debut; s.loopEnd = debut + duree; s.playbackRate.value = hauteur; s.start(0, debut); return this.continu(s, s.playbackRate, hauteur, gain, p);
  }
  /** Un bourdon fabriqué : ailes, moteur, pompe. */
  bourdon(f: number, gain = 0, p: Vector3 | null = null, forme: OscillatorType = 'sawtooth'): Continu { const o = this.ctx.createOscillator(); o.type = forme; o.frequency.value = f; o.start(); return this.continu(o, o.frequency, f, gain, p, f * 5); }
  /** Bruit continu filtré : vent, eau, foule. */
  rumeur(f: number, q: number, gain = 0, p: Vector3 | null = null): Continu { const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(); s.buffer = this.bruit; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; s.connect(b); s.start(0, Math.random() * 3); return this.continu(s, b.frequency, f, gain, p, 0, b); }
  private vivants: AudioScheduledSourceNode[] = [];
  private continu(s: AudioScheduledSourceNode, param: AudioParam, base: number, gain: number, p: Vector3 | null, coupe = 0, sortie: AudioNode = s): Continu {
    const g = this.ctx.createGain(); g.gain.value = gain; let n: AudioNode = sortie; if (coupe) { const b = this.ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = coupe; n.connect(b); n = b; } const but = this.place(p, 0.2); n.connect(g).connect(but); this.vivants.push(s); const t = () => this.ctx.currentTime;
    return { gain: (v, d = 0.6) => this.vers(g.gain, v, d), hauteur: (k, d = 0.3) => this.vers(param, base * k, d), ici: (q) => { if (but instanceof PannerNode) { but.positionX.setTargetAtTime(q.x, t(), 0.05); but.positionY.setTargetAtTime(q.y, t(), 0.05); but.positionZ.setTargetAtTime(q.z, t(), 0.05); } }, arreter: (d = 0.5) => { this.vers(g.gain, 0, d); s.stop(t() + d + 0.05); } };
  }
  /** Fin du film ou sortie : tout ce qui tourne en boucle s'arrête. */
  toutArreter() { for (const s of this.vivants) try { s.stop(); } catch { /* déjà arrêté */ } this.vivants = []; this.vers(this.air.gain, 0, 0.1); }
  fermer() { this.toutArreter(); void this.ctx.close(); }
  /** Une note simple, pour ce qu'aucun enregistrement ne donne. */
  note(f: number, duree: number, gain: number, p: Vector3 | null = null, vers = f) { if (this.muet) return; const c = this.ctx, t = c.currentTime + 0.01, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(vers, t + duree); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.02, duree * 0.3)); g.gain.exponentialRampToValueAtTime(0.0005, t + duree); o.connect(g).connect(this.place(p, 0.3)); o.start(t); o.stop(t + duree + 0.05); }
  /** Un battement : deux coups sourds. */
  coeur(force: number, f = 46) {
    const c = this.ctx; for (const [d, k] of [[0, 1], [0.13, 0.62]]) { const t = c.currentTime + d + 0.01, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(force * k, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g).connect(this.sortie); o.start(t); o.stop(t + 0.22); }
  }
  /** Bruit filtré : souffle, frottement, succion. */
  souffle(p: Vector3 | null, f: number, q: number, gain: number, duree: number, glisse = 1) {
    if (this.muet) return;
    const c = this.ctx, t = c.currentTime + 0.01, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.bruit; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.linearRampToValueAtTime(f * glisse, t + duree); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + duree * 0.35); g.gain.linearRampToValueAtTime(0, t + duree); s.connect(b).connect(g).connect(this.place(p, 0.15)); s.start(t, Math.random() * 3); s.stop(t + duree + 0.02);
  }
  /** Une barre d'acier heurtée : partiels d'un tube libre, plus le choc. */
  metal(p: Vector3, gain: number) {
    const c = this.ctx, but = this.place(p, 0.9), base = 212 * (0.95 + Math.random() * 0.1); [[1, 1, 1.5], [2.76, 0.7, 1.1], [5.4, 0.45, 0.7], [8.93, 0.28, 0.45], [13.3, 0.12, 0.25]].forEach(([k, a, d]) => { const t = c.currentTime + 0.01, o = c.createOscillator(), g = c.createGain(); o.frequency.value = base * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * a * 0.3, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g).connect(but); o.start(t); o.stop(t + d + 0.02); });
    this.souffle(p, 900, 0.7, gain * 1.3, 0.09, 0.4);
  }
  /** L'air de la salle : des ventilateurs, au loin, sans fin. */
  salleAuLoin(gain: number, duree: number) {
    const c = this.ctx; if (!this.air.gain.value) for (const [f, k, pan] of [[110, 1, -0.5], [235, 0.5, 0.6], [900, 0.05, 0]]) { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), q = c.createStereoPanner(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.bruit; s.loop = true; s.playbackRate.value = 0.8 + k * 0.17; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.1; g.gain.value = k; q.pan.value = pan; l.frequency.value = 0.13 + k * 0.1; lg.gain.value = k * 0.18; l.connect(lg).connect(g.gain); s.connect(b).connect(g).connect(q).connect(this.air); s.start(); l.start(); }
    this.vers(this.air.gain, gain, duree);
  }
}
/** Vibration du téléphone, quand elle existe. Rien n'en dépend. */
export const vibrer = (m: number | number[]) => { try { navigator.vibrate?.(m); } catch { /* absente */ } };
