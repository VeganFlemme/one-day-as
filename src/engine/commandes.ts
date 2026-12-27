// Regarder et faire une pause : l'histoire avance toute seule. Téléphone : glisser. Ordinateur : souris ou flèches ; un clic ou Échap met en pause.

export type Geste = 'pause';
export class Commandes {
  /** Mouvement de tête demandé depuis la dernière lecture, en pixels. */
  dx = 0; dy = 0; tactile = matchMedia('(pointer: coarse)').matches; actif = false; dernierRegard = -9;
  private touches = new Set<string>(); private doigt: { id: number; x: number; y: number } | null = null;

  constructor(private toile: HTMLElement, private geste: (g: Geste) => void) {
    toile.addEventListener('pointerdown', (e) => { if (!this.actif || this.doigt) return; if (e.pointerType === 'mouse' && document.pointerLockElement) { this.geste('pause'); return; } if (e.pointerType === 'touch') this.tactile = true; try { toile.setPointerCapture(e.pointerId); } catch { /* souris déjà capturée */ } this.doigt = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (e.pointerType === 'mouse') this.saisir(); });
    toile.addEventListener('pointermove', (e) => {
      if (!this.actif) return; const d = this.doigt; if (e.pointerType === 'mouse') { if (Math.abs(e.movementX) + Math.abs(e.movementY) < 400) this.tourner(e.movementX, e.movementY); return; }
      if (d?.id !== e.pointerId) return; const x = e.clientX - d.x, y = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; this.tourner(x * 1.5, y * 1.2);
    });
    const fin = (e: PointerEvent) => { const d = this.doigt; if (d?.id !== e.pointerId) return; this.doigt = null; }; toile.addEventListener('pointerup', fin); toile.addEventListener('pointercancel', fin); toile.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.geste('pause'); return; } if (!this.actif) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.touches.add(e.code); if (e.code.startsWith('Key') || e.code.startsWith('Arrow') || e.code === 'Space') this.tactile = false;
    });
    addEventListener('keyup', (e) => this.touches.delete(e.code)); addEventListener('blur', () => this.relacher());
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.actif && this.prise) { this.prise = false; this.geste('pause'); } else this.prise = !!document.pointerLockElement; });
  }
  /** Vrai tant qu'un doigt ou la souris appuie : on regarde quelque chose. */
  get tient() { return !!this.doigt; }
  private prise = false;
  private tourner(x: number, y: number) { this.dx += x; this.dy += y; if (Math.abs(x) + Math.abs(y) > 0.5) this.dernierRegard = performance.now() / 1000; }
  /** Garde la souris dans la fenêtre, si le navigateur l'accepte ; sinon on regarde en bougeant ou en glissant. */
  saisir() { if (this.tactile || document.pointerLockElement) return; try { const r = this.toile.requestPointerLock?.() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); } catch { /* refusé */ } }
  lacher() { this.prise = false; if (document.pointerLockElement) document.exitPointerLock(); }
  relacher() { this.touches.clear(); this.doigt = null; }
  lire() {
    const a = (...c: string[]) => (c.some((x) => this.touches.has(x)) ? 1 : 0), x = a('ArrowRight', 'KeyD') - a('ArrowLeft', 'KeyA'), y = a('ArrowDown', 'KeyS') - a('ArrowUp', 'KeyW'); if (x || y) this.tourner(x * 9, y * 7);
    const r = { dx: this.dx, dy: this.dy }; this.dx = this.dy = 0; return r;
  }
}
