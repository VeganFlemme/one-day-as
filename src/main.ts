import './ui/style.css';
import { chargerEspece } from './species';
import bibliographie from '../sources/bibliographie.json';
import type { Affirmation, Intensite, Niveau, Source } from './types';
import { Jeu } from './engine/jeu';
import { Ouie } from './senses/ouie';
import { reglerVibration } from './senses/toucher';
import { T } from './ui/textes.fr';

const p = chargerEspece('cochon', 'france');
const sources = bibliographie as Record<string, Source>;
const fait = new Map(p.affirmations.map((a) => [a.id, a]));
const app = document.getElementById('app')!;
const NIVEAUX: Niveau[] = ['etabli', 'probable', 'imagine'];

const memoire = {
  lire: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  ecrire: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* stockage indisponible */ } },
};
const reglages = {
  intensite: (['doux', 'realiste', 'intense'].includes(memoire.lire('intensite') ?? '') ? memoire.lire('intensite') : 'doux') as Intensite,
  calme: matchMedia('(prefers-reduced-motion: reduce)').matches, son: true, vibration: true,
};
const heureTexte = (h: number) => `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

type Enfant = Node | string | null | undefined | false;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...enfants: Enfant[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = String(v); else if (k.startsWith('on')) n.addEventListener(k.slice(2), v as EventListener);
    else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, String(v));
  }
  for (const e of enfants) if (e) n.append(typeof e === 'string' ? e.replace(/'/g, '’') : e);
  return n;
}
const icone = (n: Niveau) => el('span', { class: `icone ${n}`, 'aria-hidden': 'true' });
const pastille = (n: Niveau) => el('span', { class: `pastille ${n}` }, icone(n), T.certitude[n]);

// ---------- Scène et affichage tête haute ----------
const canvas = el('canvas', { 'aria-label': 'Vue du cochon' });
const horloge = el('span', { class: 'heure' }), moment = el('span', { class: 'moment' });
const carte = el('button', { class: 'carte', type: 'button' });
const repereSons = el('div', { class: 'sons', 'aria-hidden': 'true' });
const boussole = el('div', { class: 'boussole', 'aria-hidden': 'true' });
const bAvancer = el('button', { type: 'button', class: 'commande' }), bAgir = el('button', { type: 'button', class: 'commande' }), bDire = el('button', { type: 'button', class: 'commande' });
const bAnimal = el('button', { type: 'button', 'aria-pressed': 'true', onclick: () => comparer(false) }, T.animal), bHumain = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => comparer(true) }, T.humain);
const hud = el('div', { class: 'hud' },
  el('header', {}, el('button', { type: 'button', class: 'sortir', onclick: () => sortir() }, T.sortir), el('div', { class: 'temps' }, horloge, moment), el('button', { type: 'button', class: 'rond', 'aria-label': T.pause, onclick: () => ouvrirPause() }, el('i', { class: 'barres' }))),
  repereSons, boussole,
  el('footer', {}, el('div', { class: 'comparer', role: 'group', 'aria-label': T.voirComme }, bAnimal, bHumain), carte, el('div', { class: 'commandes' }, bAvancer, bAgir, bDire)));
const panneau = el('div', { class: 'panneau' });
app.append(canvas, hud, panneau);

const libelle = (b: HTMLElement, a: string, c: string) => { if (b.dataset.t !== a + c) { b.dataset.t = a + c; b.replaceChildren(el('b', {}, a), el('small', {}, c)); } };
const ouie = new Ouie(); ouie.intensite = reglages.intensite;
let signalerPret = () => {}; const images = new Promise<void>((ok) => { signalerPret = ok; });
let jeu: Jeu | null = null, carteId = '', sonsPrets = false;

function montrerCarte(id: string) {
  const a = fait.get(id); if (!a || id === carteId) return; carteId = id;
  carte.replaceChildren(pastille(a.niveau), el('span', { class: 'phrase' }, a.texte)); carte.classList.remove('entre'); void carte.offsetWidth; carte.classList.add('entre');
}
function etat(e: { heure: number; phase: string; action: string; couche: boolean; derriere: { angle: number; d: number }[] }) {
  horloge.textContent = heureTexte(e.heure); moment.textContent = e.phase;
  libelle(bAvancer, e.couche ? T.lever : T.avancer, T.maintenir); libelle(bAgir, e.action, T.maintenir); libelle(bDire, p.espece.communication.bouton, p.espece.communication.aide);
  const demi = jeu?.vision.versHumain ? 30 : p.espece.vision.champDegres / 2, r = (a: number, d: number) => `${50 + Math.sin(a) * d},${50 - Math.cos(a) * d}`, a1 = (demi * Math.PI) / 180;
  boussole.innerHTML = `<svg viewBox="0 0 100 100"><path class="aveugle" d="M50,50 L${r(a1, 46)} A46,46 0 ${demi < 90 ? 1 : 0} 1 ${r(-a1, 46)} Z"/><circle cx="50" cy="50" r="46"/><path class="moi" d="M50,40 L55,56 L45,56 Z"/>${e.derriere.map((q) => { const c = Math.abs(q.angle) > a1 ? 'cache' : ''; const [x, y] = r(q.angle, 12 + Math.min(q.d, 2) * 16).split(','); return `<circle class="autre ${c}" cx="${x}" cy="${y}" r="4.5"/>`; }).join('')}</svg>`;
}
function son(texte: string, u: number, visible: boolean) {
  if (repereSons.childElementCount > 3) repereSons.firstElementChild?.remove();
  for (const v of [...repereSons.children]) if (v.textContent?.startsWith(texte)) v.remove();
  const n = el('span', { class: visible ? 'son' : 'son dehors' }, visible ? texte : `${texte}, ${T.derriere}`); n.style.left = `${Math.min(Math.max(visible ? u : u < 0.5 ? 0.3 : 0.7, 0.16), 0.84) * 100}%`;
  n.addEventListener('animationend', () => n.remove()); n.style.top = `${rangSon ? 28 : 0}px`; rangSon = !rangSon; repereSons.append(n);
}
let rangSon = false;
function comparer(h: boolean) { if (!jeu) return; jeu.vision.versHumain = h; bAnimal.setAttribute('aria-pressed', String(!h)); bHumain.setAttribute('aria-pressed', String(h)); app.classList.toggle('humain', h); }

function preparer(): boolean {
  if (jeu) return true;
  try { jeu = new Jeu(canvas, p, ouie, { carte: montrerCarte, etat, son, fin }, () => signalerPret()); } catch (e) { console.error(e); ecran(el('h1', {}, T.erreur)); return false; }
  taille(); return true;
}
const taille = () => jeu?.vision.taille(canvas.clientWidth, canvas.clientHeight);
addEventListener('resize', () => { taille(); if (jeu?.marche && jeu.enPause) jeu.dessiner(0); });

function appliquer() { ouie.intensite = reglages.intensite; ouie.muet = !reglages.son; ouie.regler(); reglerVibration(reglages.vibration); if (jeu) { jeu.intensite = reglages.intensite; jeu.confort = reglages.calme; } memoire.ecrire('intensite', reglages.intensite); }

function entrer(h?: number) {
  ouie.demarrer(); if (!sonsPrets) { ouie.ventiler(p.journee.lieu.ventilateurs); sonsPrets = true; } ouie.pause(false);
  ecran(el('p', { class: 'charge' }, '…'));
  // Laisse le navigateur afficher l'attente avant le modelage des animaux.
  setTimeout(async () => { if (!preparer()) return; await Promise.race([images, new Promise((r) => setTimeout(r, 6000))]); if (panneau.querySelector('.charge') === null) return; appliquer(); comparer(false); panneau.hidden = true; app.classList.add('joue'); carteId = ''; jeu!.demarrer(h); }, 40);
}
function sortir() { ouie.couper(); if (jeu) { if (jeu.marche) memoire.ecrire('heure', String(jeu.heure)); jeu.arreter(); } app.classList.remove('joue'); ecran(el('h1', {}, T.sorti), el('p', {}, T.sortiTexte), el('button', { class: 'principal', type: 'button', onclick: accueil }, T.accueil)); }
function reprendre() { panneau.hidden = true; appliquer(); ouie.pause(false); jeu?.pause(false); }
function suspendre() { jeu?.pause(true); ouie.pause(true); if (jeu) memoire.ecrire('heure', String(jeu.heure)); }

// ---------- Écrans ----------
function ecran(...n: Enfant[]) { panneau.hidden = false; panneau.className = 'panneau'; panneau.replaceChildren(el('div', { class: 'page' }, ...n)); panneau.scrollTop = 0; }

function accueil() {
  const h = Number(memoire.lire('heure')), j = p.journee, repris = h > j.debut + 0.3 && h < j.fin - 0.3;
  ecran(el('p', { class: 'surtitre' }, `${p.espece.nom}, ${j.pays}`), el('h1', {}, T.titre), el('p', { class: 'chapeau' }, T.accroche),
    el('dl', { class: 'niveaux' }, ...NIVEAUX.flatMap((n) => [el('dt', {}, pastille(n)), el('dd', {}, T.sensCertitude[n])])),
    el('button', { class: 'principal', type: 'button', onclick: () => avertissement() }, T.commencer), repris && el('button', { class: 'second', type: 'button', onclick: () => avertissement(h) }, `${T.reprendre} ${heureTexte(h)}`),
    el('p', { class: 'note' }, T.prototype));
}
function choixIntensite() {
  const aide = el('p', { class: 'note', 'aria-live': 'polite' }, T.aideNiveaux[reglages.intensite]);
  const f = el('fieldset', { class: 'intensite' }, el('legend', {}, T.intensite));
  for (const n of ['doux', 'realiste', 'intense'] as Intensite[]) f.append(el('label', {}, el('input', { type: 'radio', name: 'intensite', value: n, checked: n === reglages.intensite, onchange: () => { reglages.intensite = n; aide.textContent = T.aideNiveaux[n]; appliquer(); } }), el('span', {}, T.niveaux[n])));
  f.append(aide); return f;
}
function avertissement(h?: number) {
  ecran(el('h1', {}, T.avertir), ...p.journee.avertissement.map((a) => el('p', {}, a)), choixIntensite(), el('p', { class: 'note' }, `${T.memesFaits} ${T.casque}`), el('p', { class: 'note' }, T.guide),
    el('button', { class: 'principal', type: 'button', onclick: () => entrer(h) }, T.entrer), el('button', { class: 'second', type: 'button', onclick: accueil }, T.retour));
}
function bascule(t: string, cle: 'calme' | 'son' | 'vibration') { return el('label', { class: 'bascule' }, el('span', {}, t), el('input', { type: 'checkbox', checked: reglages[cle], onchange: (e: Event) => { reglages[cle] = (e.target as HTMLInputElement).checked; } })); }
function ouvrirPause() {
  if (!jeu) return; suspendre();
  ecran(el('p', { class: 'surtitre' }, heureTexte(jeu.heure)), el('h1', {}, T.pause), el('button', { class: 'principal', type: 'button', onclick: reprendre }, T.continuer),
    el('button', { class: 'second', type: 'button', onclick: () => { jeu!.suivante(); reprendre(); } }, T.passer), choixIntensite(), bascule(T.son, 'son'), 'vibrate' in navigator && bascule(T.vibration, 'vibration'), bascule(T.calme, 'calme'),
    el('button', { class: 'second', type: 'button', onclick: sortir }, T.sortir));
}
function detail(a: Affirmation) {
  const s = a.source ? sources[a.source] : null;
  return el('div', { class: 'detail' }, pastille(a.niveau), el('h2', {}, a.texte), el('p', {}, a.explication),
    s && el('a', { class: 'lien', href: s.url, target: '_blank', rel: 'noopener noreferrer' }, `${T.source} : ${s.auteur}, ${s.annee}`),
    s && el('details', {}, el('summary', {}, T.passage), el('blockquote', {}, a.passage!), el('p', { class: 'note' }, `${T.portee} : ${a.population}, ${a.pays}, ${a.annee}. ${T.lu} : ${s.lu}.`)));
}
function expliquer(id: string) {
  const a = fait.get(id); if (!a || !jeu) return; jeu.vues.add(id); suspendre(); panneau.hidden = false; panneau.className = 'panneau feuille';
  const b = el('button', { class: 'principal', type: 'button', onclick: reprendre }, T.continuer);
  panneau.replaceChildren(el('div', { class: 'page', role: 'dialog', 'aria-label': a.texte }, detail(a), b)); b.focus({ preventScroll: true });
}
function fin() {
  if (!jeu) return; ouie.couper(); app.classList.remove('joue'); memoire.ecrire('heure', null);
  const t = jeu.temps, total = t.inactif + t.alimentation + t.autre || 1, ref = p.journee.proportionsReference;
  const vues = [...jeu.vues].map((i) => fait.get(i)).filter((a): a is Affirmation => !!a);
  const ligne = (n: string, a: number, b: number) => el('tr', {}, el('th', { scope: 'row' }, n), el('td', {}, `${Math.round(a)} %`), el('td', {}, `${b} %`));
  jeu.arreter();
  ecran(el('h1', {}, T.bilan), el('p', { class: 'chapeau' }, T.bilanTexte),
    el('table', {}, el('thead', {}, el('tr', {}, el('td'), el('th', { scope: 'col' }, T.tonTemps), el('th', { scope: 'col' }, T.reference))), el('tbody', {}, ligne(T.inactif, (t.inactif / total) * 100, ref.inactif), ligne(T.alimentation, (t.alimentation / total) * 100, ref.alimentation), ligne(T.autre, (t.autre / total) * 100, ref.autre))),
    el('p', { class: 'note' }, T.explicationTemps), el('h2', {}, T.niveauxVus),
    el('ul', { class: 'compte' }, ...NIVEAUX.map((n) => el('li', {}, pastille(n), el('b', {}, String(vues.filter((v) => v.niveau === n).length))))),
    el('details', {}, el('summary', {}, T.sources), ...p.affirmations.map(detail)),
    el('details', {}, el('summary', {}, T.limites), el('ul', {}, ...T.listeLimites.map((l) => el('li', {}, l)))),
    el('details', {}, el('summary', {}, T.licences), el('ul', {}, ...p.licences.map((l) => el('li', {}, el('a', { href: l.source, target: '_blank', rel: 'noopener noreferrer' }, l.titre), ` (${l.licence}, ${l.modification})`)))),
    el('button', { class: 'principal', type: 'button', onclick: accueil }, T.recommencer));
}

// ---------- Commandes ----------
carte.addEventListener('click', () => expliquer(carteId));
const maintien = (b: HTMLElement, f: (on: boolean) => void) => {
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); b.classList.add('appuye'); f(true); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { b.classList.remove('appuye'); f(false); });
  b.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); f(true); } }); b.addEventListener('keyup', () => f(false)); b.addEventListener('contextmenu', (e) => e.preventDefault());
};
maintien(bAvancer, (o) => { if (jeu) jeu.avancer = o; }); maintien(bAgir, (o) => { if (jeu) jeu.agir = o; });
let minuterie = 0, enCours = false;
maintien(bDire, (o) => { if (!jeu) return; if (o) { enCours = true; minuterie = window.setTimeout(() => { if (enCours) { enCours = false; jeu?.communiquer(true); } }, 450); } else if (enCours) { enCours = false; clearTimeout(minuterie); jeu.communiquer(false); } });

let glisse: { id: number; x: number; y: number; x0: number; y0: number; long: number } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  if (glisse) return; canvas.setPointerCapture(e.pointerId); const x = e.offsetX, y = e.offsetY;
  glisse = { id: e.pointerId, x, y, x0: x, y0: y, long: window.setTimeout(() => { const id = jeu?.designer(x, y); glisse = null; if (id) expliquer(id); }, 550) };
});
canvas.addEventListener('pointermove', (e) => { if (!glisse || e.pointerId !== glisse.id) return; if (Math.hypot(e.offsetX - glisse.x0, e.offsetY - glisse.y0) > 9) clearTimeout(glisse.long); jeu?.tourner(e.offsetX - glisse.x, e.offsetY - glisse.y); glisse.x = e.offsetX; glisse.y = e.offsetY; });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { if (glisse) clearTimeout(glisse.long); glisse = null; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const touches = new Set<string>();
addEventListener('keydown', (e) => {
  if (!jeu || !app.classList.contains('joue') || !panneau.hidden) return; if (e.key === 'Escape') return sortir(); if (e.repeat) return; touches.add(e.key);
  if (e.key === 'ArrowUp') jeu.avancer = true; if (e.key === 'f') jeu.agir = true; if (e.key === 'g') jeu.communiquer(e.shiftKey); if (e.key === 'G') jeu.communiquer(true); if (e.key === 'h') comparer(!jeu.vision.versHumain);
});
addEventListener('keyup', (e) => { touches.delete(e.key); if (!jeu) return; if (e.key === 'ArrowUp') jeu.avancer = false; if (e.key === 'f') jeu.agir = false; });
setInterval(() => { if (jeu && !jeu.enPause) { if (touches.has('ArrowLeft')) jeu.tourner(14, 0); if (touches.has('ArrowRight')) jeu.tourner(-14, 0); } }, 33);
document.addEventListener('visibilitychange', () => { if (document.hidden && jeu?.marche && !jeu.enPause) ouvrirPause(); });

accueil();
if (location.hash === '#essai') Object.assign(window, { essai: { jeu: () => jeu, entrer, expliquer, comparer, reglages } });
