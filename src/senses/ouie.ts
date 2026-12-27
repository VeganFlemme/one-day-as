import type { Intensite } from '../types';

// L'ouïe : tous les sons sont synthétisés ici. Aucun n'est un enregistrement réel.

const VOLUME: Record<Intensite, { general: number; penible: number }> = { doux: { general: 0.5, penible: 0.35 }, realiste: { general: 0.85, penible: 0.8 }, intense: { general: 1, penible: 1 } };
export const LIBELLES: Record<string, string> = { grognement: 'grognement', cri: 'cri', toux: 'toux', pas: '', mastication: 'mastication', chaine: 'chaîne', eau: 'eau', distribution: 'aliment', raclement: '' };
const PENIBLES = new Set(['cri', 'toux']);

export class Ouie {
  private ctx: AudioContext | null = null; private maitre!: GainNode; private sons: Record<string, AudioBuffer[]> = {}; private actifs = 0;
  intensite: Intensite = 'doux'; muet = false;

  /** À appeler pendant un appui du joueur : le navigateur l'exige. */
  demarrer() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    const c = (this.ctx = new C()); this.maitre = c.createGain(); this.maitre.gain.value = 0;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; this.maitre.connect(lim).connect(c.destination);
    this.fabriquer(c); this.regler();
  }
  regler() { if (this.ctx) this.maitre.gain.setTargetAtTime(this.muet ? 0 : VOLUME[this.intensite].general, this.ctx.currentTime, 0.15); }
  couper() { if (this.ctx) { this.maitre.gain.cancelScheduledValues(0); this.maitre.gain.setValueAtTime(0, this.ctx.currentTime); void this.ctx.suspend(); } }
  pause(p: boolean) { if (this.ctx) { if (p) void this.ctx.suspend(); else { void this.ctx.resume(); this.regler(); } } }

  private fabriquer(c: AudioContext) {
    const sr = c.sampleRate, creer = (duree: number, f: (t: number, i: number) => number) => {
      const b = c.createBuffer(1, Math.floor(duree * sr), sr), d = b.getChannelData(0); let m = 0;
      for (let i = 0; i < d.length; i++) { d[i] = f(i / sr, i); m = Math.max(m, Math.abs(d[i])); }
      const fin = Math.min(d.length, 400); for (let i = 0; i < fin; i++) d[d.length - 1 - i] *= i / fin;
      if (m) for (let i = 0; i < d.length; i++) d[i] *= 0.9 / m;
      return b;
    };
    const reson = (f: number, q: number) => { // filtre passe-bande : une résonance du conduit vocal
      const w = (2 * Math.PI * f) / sr, a = Math.sin(w) / (2 * q), k = Math.cos(w); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      return (x: number) => { const y = (a * x - a * x2 + 2 * k * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
    };
    const bruit = () => Math.random() * 2 - 1;
    const grogne = (duree: number, f0: number, clair: number) => {
      const a = reson(330 * clair, 3.2), b = reson(780 * clair, 4), d = reson(1900 * clair, 3); let ph = 0, amp = 1;
      return creer(duree, (t) => {
        const p = t / duree, f = f0 * (1.12 - 0.3 * p) * (1 + 0.05 * Math.sin(t * 60)); ph += f / sr; if (ph >= 1) { ph -= 1; amp = 0.6 + Math.random() * 0.6; }
        const src = Math.exp(-ph * 7) * amp * 1.5 - 0.2 + bruit() * 0.28 * Math.exp(-ph * 4), env = Math.min(p * 9, 1) * Math.pow(1 - p, 0.8);
        return (a(src) + b(src) * 0.75 + d(src) * 0.35) * env;
      });
    };
    const cri = (duree: number, f0: number) => {
      const a = reson(1300, 2), b = reson(2900, 2.5); let ph = 0, der = 0;
      return creer(duree, (t) => {
        const p = t / duree; der += bruit() * 0.012 - der * 0.004; const f = f0 * (0.75 + 0.45 * Math.sin(Math.PI * Math.min(p * 1.25, 1)) + der * 0.35); ph += f / sr;
        const s = Math.tanh(3.2 * (Math.sin(2 * Math.PI * ph) + 0.55 * Math.sin(4 * Math.PI * ph + 0.6) + 0.35 * Math.sin(Math.PI * ph))) + bruit() * 0.35;
        return (a(s) + b(s) * 0.8 + s * 0.1) * Math.min(p * 14, 1) * Math.pow(1 - p, 0.45) * (0.85 + 0.15 * Math.sin(t * 130));
      });
    };
    const choc = (duree: number, fs: number[], sec: number, souffle: number) => creer(duree, (t) => (fs.reduce((s, f, i) => s + Math.sin(2 * Math.PI * f * t) / (i + 1), 0) + bruit() * souffle) * Math.exp(-t * sec));
    const tousse = () => { const a = reson(620, 1.6), b = reson(1500, 2); return creer(0.62, (t) => { const u = t < 0.3 ? t : t - 0.3, n = bruit(); return (a(n) + b(n) * 0.6) * Math.min(u * 90, 1) * Math.exp(-u * 15) * (t < 0.3 ? 1 : 0.7); }); };
    const suite = (duree: number, coups: number, f: () => (t: number) => number) => { const g = Array.from({ length: coups }, () => ({ t0: Math.random() * duree * 0.8, f: f() })); return creer(duree, (t) => g.reduce((s, q) => s + (t > q.t0 ? q.f(t - q.t0) : 0), 0)); };
    this.sons = {
      grognement: [grogne(0.24, 92, 1), grogne(0.3, 78, 0.94), grogne(0.2, 104, 1.06), grogne(0.36, 84, 0.98), grogne(0.27, 70, 0.9)],
      cri: [cri(0.95, 820), cri(1.25, 980), cri(0.7, 1150)], toux: [tousse(), tousse()],
      pas: [choc(0.12, [190, 420], 55, 0.7), choc(0.1, [240, 510], 65, 0.6)],
      raclement: [0, 1].map(() => { const a = reson(900, 0.8), b = reson(2600, 1.2); return creer(0.55, (t) => { const n = bruit(); return (a(n) + b(n) * 0.5) * Math.sin((Math.PI * t) / 0.55) * (0.6 + 0.4 * Math.sin(t * 75)); }); }),
      chaine: [suite(0.8, 11, () => { const f = 2600 + Math.random() * 3200; return (t) => Math.sin(6.283 * f * t) * Math.exp(-t * 42); })],
      mastication: [suite(0.7, 7, () => { const a = reson(1100 + Math.random() * 900, 1.5); return (t) => a(bruit()) * Math.exp(-t * 34); })],
      eau: [suite(0.8, 26, () => { const f = 700 + Math.random() * 1600; return (t) => Math.sin(6.283 * (f + 900 * t) * t) * Math.exp(-t * 55); })],
      distribution: [(() => { const a = reson(1700, 0.7), b = reson(170, 5); return creer(3, (t) => { const n = bruit(); return (a(n) * (0.4 + Math.random() * 0.6) * 0.6 + b(n) * 2) * Math.min(t * 3, 1) * Math.min((3 - t) * 2, 1); }); })()],
      sourd: [creer(0.4, (t) => Math.sin(2 * Math.PI * (85 - 60 * t) * t) * Math.exp(-t * 9) * Math.min(t * 200, 1))],
    };
  }

  /** Bruit continu du lieu. */
  ventiler(places: [number, number, number][]) {
    const c = this.ctx; if (!c) return;
    for (const [i, p] of places.entries()) {
      const b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let l1 = 0, l2 = 0;
      for (let k = 0; k < d.length; k++) { const t = k / c.sampleRate, n = Math.random() * 2 - 1; l1 += (n - l1) * 0.055; l2 += (n - l2) * 0.35; d[k] = l1 * 1.5 * (0.86 + 0.14 * Math.sin(6.283 * (11 + i) * t)) + l2 * 0.1 + 0.05 * Math.sin(6.283 * 100 * t) + 0.03 * Math.sin(6.283 * 200 * t); }
      const s = c.createBufferSource(); s.buffer = b; s.loop = true; const g = c.createGain(); g.gain.value = 0.42;
      s.connect(g).connect(this.panner(p, 2)).connect(this.maitre); s.start();
    }
  }
  private panner(p: [number, number, number], ref = 0.8) {
    const n = this.ctx!.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = ref; n.rolloffFactor = 1.1;
    n.positionX.value = p[0]; n.positionY.value = p[1]; n.positionZ.value = p[2]; return n;
  }
  ecouter(x: number, y: number, z: number, lacet: number) {
    const l = this.ctx?.listener; if (!l) return; const fx = Math.cos(lacet), fz = -Math.sin(lacet);
    if (l.positionX) { l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z; l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  }
  jouer(type: string, p: [number, number, number] | null, force = 1) {
    const c = this.ctx, l = this.sons[type]; if (!c || !l || c.state !== 'running' || this.actifs > 9) return;
    const s = c.createBufferSource(); s.buffer = l[Math.floor(Math.random() * l.length)]; s.playbackRate.value = 0.93 + Math.random() * 0.14;
    const g = c.createGain(); g.gain.value = force * (PENIBLES.has(type) ? VOLUME[this.intensite].penible : 1);
    s.connect(g); if (p) g.connect(this.panner(p)).connect(this.maitre); else g.connect(this.maitre);
    this.actifs++; s.onended = () => { this.actifs--; }; s.start();
  }
}
