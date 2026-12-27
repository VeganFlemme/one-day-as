import * as THREE from 'three';
/** Plus court chemin au sol entre deux points, en contournant les corps. `libre(x, z, r)` dit si un disque passe. */
export function chemin(libre: (x: number, z: number, r: number) => boolean, a: THREE.Vector3, b: THREE.Vector3, r: number, pas = 0.03): THREE.Vector3[] {
  const cle = (i: number, j: number) => i * 4096 + j, X = (i: number) => (i - 512) * pas, I = (x: number) => Math.round(x / pas) + 512, bi = I(b.x), bj = I(b.z), file: [number, number][] = [[I(a.x), I(a.z)]], vient = new Map<number, number>([[cle(...file[0]), -1]]), cout = new Map<number, number>([[cle(...file[0]), 0]]); let mieux = file[0], dm = 1e9;
  for (let k = 0; k < file.length && k < 9000; k++) {
    const [i, j] = file[k], d = Math.hypot(i - bi, j - bj); if (d < dm) { dm = d; mieux = [i, j]; } if (d < 1.5) break; const c = cout.get(cle(i, j))!;
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const n = cle(i + u, j + v), q = c + Math.hypot(u, v); if ((cout.get(n) ?? 1e9) <= q + 0.01 || !libre(X(i + u), X(j + v), r)) continue; cout.set(n, q); vient.set(n, cle(i, j)); file.push([i + u, j + v]); }
  }
  let c = cle(...mieux); const L: THREE.Vector3[] = []; while (c !== -1 && L.length < 400) { L.push(new THREE.Vector3(X(Math.floor(c / 4096)), 0, X(c % 4096))); c = vient.get(c)!; } L.reverse();
  for (let t = 0; t < 4; t++) for (let k = 1; k < L.length - 1; k++) L[k] = L[k].clone().multiplyScalar(2).add(L[k - 1]).add(L[k + 1]).multiplyScalar(0.25); return L;
}
