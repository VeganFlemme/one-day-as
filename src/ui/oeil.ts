// Les yeux de l'accueil. Celui du cochon vient d'une image ; les autres sont dessinés, un par animal.
const L: Record<string, { fond: string; iris: string[]; pupille: string; r?: number; peau: string }> = {
  vache: { peau: '#2a1a12', fond: '#1b0f0a', iris: ['#5b3520', '#2a150b'], pupille: '<ellipse cx="100" cy="66" rx="30" ry="14"/>' },
  poule: { peau: '#5a1512', fond: '#2a0b06', iris: ['#f08a1c', '#a8410a'], pupille: '<circle cx="100" cy="66" r="15"/>', r: 38 },
  rat: { peau: '#3a2f2a', fond: '#090607', iris: ['#1d1214', '#080506'], pupille: '<circle cx="100" cy="66" r="24"/>', r: 44 },
  abeille: { peau: '#2b1c08', fond: '#140c04', iris: ['#4a3114', '#120a03'], pupille: '', r: 54 },
  cachalot: { peau: '#23282c', fond: '#0c0f12', iris: ['#33414a', '#141b20'], pupille: '<path d="M78 58q22 -14 44 0q-6 22 -22 22t-22 -22z"/>', r: 30 },
  saumon: { peau: '#7f8b8d', fond: '#c9c9ba', iris: ['#e6d9a2', '#8d8a68'], pupille: '<path d="M82 66a18 18 0 1 1 36 0a18 18 0 1 1 -36 0z"/>', r: 42 },
  poulpe: { peau: '#6b3324', fond: '#2b130c', iris: ['#e2b56a', '#8a4a22'], pupille: '<path d="M64 62h72q4 4 0 9h-72q-4 -5 0 -9z"/>', r: 44 },
};
export function dessinerOeil(ou: HTMLElement, id: string) {
  const o = L[id]; if (!o) { ou.classList.add('photo'); return; } const r = o.r ?? 40, u = 'o-' + id;
  const facettes = id === 'abeille' ? Array.from({ length: 21 }, (_, j) => Array.from({ length: 21 }, (_, i) => `<circle cx="${40 + i * 6 + (j % 2) * 3}" cy="${10 + j * 5.4}" r="2.3"/>`).join('')).join('') : '';
  ou.innerHTML = `<svg viewBox="0 0 200 130" aria-hidden="true"><defs><radialGradient id="${u}"><stop offset="0" stop-color="${o.iris[0]}"/><stop offset=".75" stop-color="${o.iris[1]}"/><stop offset="1" stop-color="${o.fond}"/></radialGradient><clipPath id="${u}c"><circle cx="100" cy="66" r="${r}"/></clipPath></defs><rect width="200" height="130" fill="${o.peau}"/><ellipse cx="100" cy="66" rx="${r * 1.5}" ry="${r * 1.12}" fill="${o.fond}"/><circle cx="100" cy="66" r="${r}" fill="url(#${u})"/><g clip-path="url(#${u}c)" fill="#c98a3a" opacity=".38">${facettes}</g><g fill="#050304">${o.pupille}</g><ellipse cx="86" cy="48" rx="9" ry="6" fill="#ffd9b0" opacity=".75"/><circle cx="116" cy="82" r="3" fill="#cfe0ff" opacity=".4"/></svg>`;
}
