// Calcule la matrice « couleurs vues par une espèce à deux cônes » à partir de ses deux pics de sensibilité.
// Usage : node tools/vision-matrix.mjs 439 556
// Méthode : gabarit de pigment A1 (Govardovskii et al., 2000), approché par une combinaison des
// fonctions colorimétriques CIE 1931 (approximation de Wyman et al., 2013), puis recherche de la couleur
// d'écran bleu-jaune (R = V) qui excite les deux cônes comme la couleur d'origine.
const [s, l] = process.argv.slice(2).map(Number);
if (!s || !l) throw new Error('Donner deux pics en nanomètres');

const pigment = (peak) => (wl) => {
  const x = peak / wl;
  const a = 0.8795 + 0.0459 * Math.exp(-((peak - 300) ** 2) / 11940);
  const alpha = 1 / (Math.exp(69.7 * (a - x)) + Math.exp(28 * (0.922 - x)) + Math.exp(-14.9 * (1.104 - x)) + 0.674);
  const bPeak = 189 + 0.315 * peak;
  const bWidth = -40.5 + 0.195 * peak;
  return (alpha + 0.26 * Math.exp(-(((wl - bPeak) / bWidth) ** 2))) * wl; // quanta -> énergie
};
const g = (x, m, a, b) => Math.exp(-0.5 * (((x - m) * (x < m ? a : b)) ** 2));
const cmf = (w) => [
  0.362 * g(w, 442, 0.0624, 0.0374) + 1.056 * g(w, 599.8, 0.0264, 0.0323) - 0.065 * g(w, 501.1, 0.049, 0.0382),
  0.821 * g(w, 568.8, 0.0213, 0.0247) + 0.286 * g(w, 530.9, 0.0613, 0.0322),
  1.217 * g(w, 437, 0.0845, 0.0278) + 0.681 * g(w, 459, 0.0385, 0.0725),
];
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < n; r++) if (r !== i) {
      const f = M[r][i] / M[i][i];
      for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function coneOnRgb(peak) {
  const f = pigment(peak);
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  for (let w = 390; w <= 700; w += 2) {
    const c = cmf(w), y = f(w);
    for (let i = 0; i < 3; i++) { b[i] += c[i] * y; for (let j = 0; j < 3; j++) A[i][j] += c[i] * c[j]; }
  }
  const k = solve(A, b);
  const rgb2xyz = [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]];
  const r = [0, 1, 2].map((j) => k.reduce((sum, ki, i) => sum + ki * rgb2xyz[i][j], 0));
  const white = r[0] + r[1] + r[2];
  return r.map((v) => v / white); // blanc -> 1
}
const S = coneOnRgb(s), L = coneOnRgb(l);
// Couleur affichée (y, y, z) telle que cônes identiques.
const a = S[0] + S[1], b = S[2], c = L[0] + L[1], d = L[2], det = a * d - b * c;
const y = [0, 1, 2].map((j) => (d * S[j] - b * L[j]) / det);
const z = [0, 1, 2].map((j) => (-c * S[j] + a * L[j]) / det);
console.log(JSON.stringify([y, y, z].map((r) => r.map((v) => +v.toFixed(4)))));
