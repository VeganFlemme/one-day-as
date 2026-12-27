// Regarder, avancer, agir, donner de la voix, fermer les yeux, faire une pause.
// Téléphone : glisser tourne la tête, maintenir avance. Ordinateur : souris et clavier.
// Les touches sont lues par leur place sur le clavier : ZQSD et WASD sont donc les mêmes.

export type Geste = 'agir' | 'voix' | 'yeux' | 'pause';
export class Commandes {
  /** Mouvement de tête demandé depuis la dernière lecture, en pixels. */
  dx = 0; dy = 0; avant = 0; cote = 0; tactile = matchMedia('(pointer: coarse)').matches; actif = false; dernierRegard = -9;
  private touches = new Set<string>(); private doigt: { id: number; x: number; y: number; t: number; bouge: number; marche: boolean } | null = null;

  constructor(private toile: HTMLElement, private geste: (g: Geste) => void) {
    toile.addEventListener('pointerdown', (e) => { if (!this.actif || this.doigt) return; if (e.pointerType === 'touch') this.tactile = true; toile.setPointerCapture(e.pointerId); this.doigt = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), bouge: 0, marche: false }; if (e.pointerType === 'mouse') this.saisir(); });
    toile.addEventListener('pointermove', (e) => {
      if (!this.actif) return; const d = this.doigt; if (e.pointerType === 'mouse') { if (Math.abs(e.movementX) + Math.abs(e.movementY) < 400) this.tourner(e.movementX, e.movementY); return; }
      if (d?.id !== e.pointerId) return; const x = e.clientX - d.x, y = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.bouge += Math.abs(x) + Math.abs(y); if (Math.abs(x) + Math.abs(y) > 2 && !d.marche) d.t = performance.now(); this.tourner(x * 1.5, y * 1.2);
    });
    const fin = (e: PointerEvent) => { if (this.doigt?.id === e.pointerId) this.doigt = null; }; toile.addEventListener('pointerup', fin); toile.addEventListener('pointercancel', fin); toile.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.geste('pause'); return; } if (!this.actif) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.touches.add(e.code); if (e.code.startsWith('Key') || e.code.startsWith('Arrow') || e.code === 'Space') this.tactile = false;
      if (e.code === 'KeyE' || e.code === 'Enter') this.geste('agir'); if (e.code === 'KeyV') this.geste('voix'); if (e.code === 'Space') this.geste('yeux');
    });
    addEventListener('keyup', (e) => this.touches.delete(e.code)); addEventListener('blur', () => this.relacher());
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.actif && this.prise) { this.prise = false; this.geste('pause'); } else this.prise = !!document.pointerLockElement; });
  }
  private prise = false;
  private tourner(x: number, y: number) { this.dx += x; this.dy += y; if (Math.abs(x) + Math.abs(y) > 0.5) this.dernierRegard = performance.now() / 1000; }
  /** Garde la souris dans la fenêtre, si le navigateur l'accepte ; sinon on regarde en bougeant ou en glissant. */
  saisir() { if (this.tactile || document.pointerLockElement) return; try { const r = this.toile.requestPointerLock?.() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); } catch { /* refusé */ } }
  lacher() { this.prise = false; if (document.pointerLockElement) document.exitPointerLock(); }
  relacher() { this.touches.clear(); this.doigt = null; }
  lire() {
    const a = (...c: string[]) => (c.some((x) => this.touches.has(x)) ? 1 : 0); this.avant = a('KeyW', 'ArrowUp') - a('KeyS', 'ArrowDown'); this.cote = a('KeyD') - a('KeyA'); this.dx += (a('ArrowRight') - a('ArrowLeft')) * 9; if (a('ArrowRight', 'ArrowLeft')) this.dernierRegard = performance.now() / 1000;
    const d = this.doigt; if (d && !d.marche && performance.now() - d.t > 170) d.marche = true; if (d?.marche) this.avant = 1; const r = { dx: this.dx, dy: this.dy }; this.dx = this.dy = 0; return r;
  }
}
