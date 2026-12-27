import './ui/film.css';
import * as THREE from 'three';
import espece from '../species/cochon/species.json';
import tetines from '../species/cochon/tetines.json';
import textes from '../species/cochon/chapitres/naitre.json';
import affirmations from '../species/cochon/claims.json';
import sources from '../sources/bibliographie.json';
import licences from '../species/cochon/assets/licences.json';
import banques from '../species/cochon/assets/voix.json';
import truie from '../species/cochon/assets/truie.glb?url';
import tete from '../species/cochon/assets/porcelet-tete.glb?url';
import couche from '../species/cochon/assets/porcelet-couche.glb?url';
import debout from '../species/cochon/assets/porcelet-debout.glb?url';
import mur from '../species/cochon/assets/concrete_wall_008_diff.jpg?url';
import voixTruie from '../species/cochon/assets/voix-truie.mp3?url';
import voixPorcelets from '../species/cochon/assets/voix-porcelets.mp3?url';
import type { Affirmation, Espece, Source } from './types';
import { image, modele } from './engine/fichiers';
import { Commandes } from './engine/commandes';
import { Son, type Banques } from './engine/son';
import { Maternite, QUALITES } from './scenes/maternite';
import { Regard } from './scenes/regard';
import { Sens } from './scenes/sens';
import { Naitre, PLACEMENT, type Etape } from './chapitres/naitre';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, params = new URLSearchParams(location.hash.slice(1)), canvas = document.querySelector('canvas')!;
const mobile = params.has('mobile') || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820), essai = params.has('essai');
const memoire = { lire: (k: string) => { try { return localStorage.getItem('peau-' + k); } catch { return null; } }, ecrire: (k: string, v: string) => { try { localStorage.setItem('peau-' + k, v); } catch { /* navigation privée */ } } };
const reglages = { st: memoire.lire('st') === '1', calme: (memoire.lire('calme') ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0')) === '1' };
const ecrans = ['accueil', 'entree', 'menu', 'fin', 'vrai']; const montrer = (id: string | null) => { for (const e of ecrans) $(e).hidden = e !== id; if (id) $(id).querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); };

// Tout se charge pendant l'accueil.
const rendu = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFShadowMap;
const pret = Promise.all([modele(truie), modele(tete), modele(couche), modele(debout), image(mur)]); pret.catch(() => {});
let son: Son, jeu: Naitre | null = null, m: Maternite, r: Regard, sens: Sens, cmd: Commandes, enPause = false, tourne = false, ratio = Math.min(devicePixelRatio, mobile ? 1.6 : 1.5), minuteur = 0, stMinuteur = 0;

const cadrer = () => { if (!r) return; const l = canvas.clientWidth, h = canvas.clientHeight; r.taille(l, h, ratio); r.camera.fov = l > h ? 58 : 74; r.camera.updateProjectionMatrix(); m.hauteurEcran(h * ratio); sens.hauteurEcran((h * ratio) / 3); };
function construire([a, b, c, d, g]: Awaited<typeof pret>) {
  m = new Maternite({ truie: a, tete: b, couche: c, debout: d, tetines, mur: g }, mobile ? QUALITES.mobile : QUALITES.haute, undefined, PLACEMENT); r = new Regard(rendu, espece as unknown as Espece, mobile ? 2 : 4); sens = new Sens(mobile ? 130 : 240); r.sens = sens.matiere; r.brumes = sens.scene; r.expo = 1.6;
  m.scene.traverse((o) => { const x = (o as THREE.Mesh).material as THREE.Material | undefined; if (o.userData.soies || o instanceof THREE.Points || x instanceof THREE.ShaderMaterial || x instanceof THREE.MeshBasicMaterial) r.cacher.push(o); }); cadrer(); addEventListener('resize', cadrer);
  rendu.compile(m.scene, r.camera);
}

const phrase = (cle: string | null, duree = 4) => { clearTimeout(minuteur); const p = $('phrase'); if (!cle) { p.classList.remove('la'); return; } p.textContent = (textes.phrases as unknown as Record<string, [string, string]>)[cle][0]; p.classList.add('la'); minuteur = window.setTimeout(() => p.classList.remove('la'), duree * 1000); };
const FERME = $('b-yeux').querySelector('path')!.getAttribute('d')!;
const sortie = {
  phrase,
  sousTitre(t: string, cote: number) { if (!reglages.st) return; clearTimeout(stMinuteur); const p = $('sous-titre'); p.textContent = `[${t}${cote > 0.5 ? ', à gauche' : cote < -0.5 ? ', à droite' : ''}]`; p.classList.add('la'); stMinuteur = window.setTimeout(() => p.classList.remove('la'), 2600); },
  bouton(b: 'agir' | 'voix' | 'yeux', visible: boolean, insister?: boolean) { const e = $('b-' + b); e.hidden = !visible; if (insister !== undefined) e.classList.toggle('insiste', insister); },
  yeux(f: boolean) { const e = $('b-yeux'); e.setAttribute('aria-pressed', String(f)); e.querySelector('span')!.textContent = f ? 'Ouvrir les yeux' : 'Fermer les yeux'; e.querySelector('path')!.setAttribute('d', f ? 'M2.5 12C5 8 8.3 6 12 6s7 2 9.5 6c-2.5 4-5.8 6-9.5 6s-7-2-9.5-6zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z' : FERME); },
  aide(a: 'avancer' | null) { const e = $('aide'); e.className = a ? (cmd.tactile ? 'la doigt' : 'la touches') : ''; e.innerHTML = a ? (cmd.tactile ? '<i></i>' : '<kbd>↑</kbd>') : ''; },
  bord(cote: number, f: number) { const e = $(cote > 0 ? 'bord-g' : 'bord-d'); e.getAnimations().forEach((x) => x.cancel()); e.animate([{ opacity: 0 }, { opacity: 0.75 * Math.min(1, f), offset: 0.15 }, { opacity: 0 }], { duration: 1300, easing: 'ease-out' }); },
  fin() { cmd.actif = false; cmd.lacher(); $('gestes').hidden = true; $('b-pause').hidden = true; phrase(null); son.volume(0, 0.12); memoire.ecrire('naitre', '1'); setTimeout(() => { tourne = false; montrer('fin'); $('fin').classList.add('la'); }, essai ? 0 : 1500); },
};

let avant = 0, lent = 0, n = 0;
function avancerDe(dt: number) { jeu!.maj(dt); r.noir = jeu!.etape === 'fin' ? Math.max(0, 1 - jeu!.t / 0.5) : 1; }
const dessiner = (dt: number) => r.rendre(m.scene, dt);
function boucle(h: number) {
  if (!tourne) return; requestAnimationFrame(boucle); const brut = (h - avant) / 1000; avant = h; if (enPause || brut <= 0) return; avancerDe(Math.min(brut, 0.08)); dessiner(Math.min(brut, 0.08));
  lent += brut; if (++n >= 45) { const image = lent / n; if (image > 1 / 33 && ratio > 0.75) { ratio = Math.max(0.7, ratio * 0.82); cadrer(); } lent = n = 0; } // la netteté baisse avant la fluidité
}
const commencer = async (etape?: Etape) => {
  montrer(null); $('voile').hidden = false; try { await son.demarrer(); const f = await pret; if (!m) construire(f); } catch (e) { console.error(e); $('voile').textContent = 'La scène ne s’ouvre pas sur cet appareil.'; return; } $('voile').hidden = true;
  $('gestes').hidden = false; $('b-pause').hidden = false; for (const b of ['agir', 'voix', 'yeux'] as const) sortie.bouton(b, false, false); sortie.yeux(false); r.yeux = 1; r.chaleur = 0; m.attention = m.effort = 0; jeu = new Naitre(m, r, sens, son, cmd, sortie, tetines); jeu.calme = reglages.calme; son.ouvrir(170, 0.01); son.volume(1, 0.4); if (etape) jeu.aller(etape);
  cmd.relacher(); cmd.actif = true; enPause = false; tourne = !essai; avant = performance.now(); if (tourne) requestAnimationFrame(boucle);
};
const pause = (oui: boolean) => { if (!jeu || jeu.etape === 'fin' || oui === enPause) return; enPause = oui; cmd.actif = !oui; cmd.relacher(); if (oui) cmd.lacher(); else cmd.saisir(); void son.pause(oui); montrer(oui ? 'menu' : null); $('gestes').hidden = oui; avant = performance.now(); };

cmd = new Commandes(canvas, (g) => (g === 'pause' ? pause(!enPause) : jeu?.geste(g)));
for (const [id, g] of [['b-agir', 'agir'], ['b-voix', 'voix'], ['b-yeux', 'yeux']] as const) { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); jeu?.geste(g); }); b.addEventListener('click', (e) => { if (e.detail === 0) jeu?.geste(g); }); }
$('oeil').addEventListener('click', () => { son ??= new Son(banques as unknown as Banques, { truie: voixTruie, porcelets: voixPorcelets }); $('accueil').classList.add('choisi'); setTimeout(() => montrer('entree'), reglages.calme ? 0 : 650); });
$('b-naitre').addEventListener('click', () => { cmd.saisir(); void commencer(); }); $('b-pause').addEventListener('click', () => pause(true)); $('b-reprendre').addEventListener('click', () => pause(false));
$('b-sortir').addEventListener('click', () => { tourne = false; enPause = false; son.volume(0, 0.05); void son.pause(false); jeu = null; phrase(null); $('b-pause').hidden = true; sortie.aide(null); r.noir = 0; dessiner(0); $('accueil').classList.remove('choisi'); montrer('accueil'); });
$('b-refaire').addEventListener('click', () => { cmd.saisir(); void commencer(); }); $('b-vrai').addEventListener('click', () => { montrer('vrai'); $('vrai').scrollTop = 0; }); $('b-retour').addEventListener('click', () => montrer('fin'));
for (const [a, b, k] of [['o-st', 'm-st', 'st'], ['o-calme', 'm-calme', 'calme']] as const) for (const id of [a, b]) { const c = $<HTMLInputElement>(id); c.checked = reglages[k]; c.addEventListener('change', () => { reglages[k] = c.checked; memoire.ecrire(k, c.checked ? '1' : '0'); $<HTMLInputElement>(a).checked = $<HTMLInputElement>(b).checked = c.checked; if (jeu) jeu.calme = reglages.calme; document.body.classList.toggle('calme', reglages.calme); }); }
document.body.classList.toggle('calme', reglages.calme); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// La fin et les faits.
$('fin1').textContent = textes.fin[0]; $('fin2').textContent = textes.fin[1];
const NIVEAU = { etabli: 'Établi', probable: 'Probable', imagine: 'Imaginé' }, faits = new Map((affirmations as Affirmation[]).map((a) => [a.id, a]));
for (const id of textes.faits) { const a = faits.get(id)!, li = document.createElement('li'), h = document.createElement('h3'), p = document.createElement('p'), q = document.createElement('p'); h.textContent = a.texte; p.textContent = a.explication; q.className = 'niveau ' + a.niveau; q.textContent = NIVEAU[a.niveau]; const s = a.source && (sources as Record<string, Source>)[a.source]; if (s) { q.append('. Source : '); const l = document.createElement('a'); l.href = s.url; l.target = '_blank'; l.rel = 'noopener'; l.textContent = `${s.auteur}, ${s.annee}`; q.append(l, s.lu.startsWith('résumé') ? ' (résumé lu).' : '.'); } li.append(h, p, q); $('faits').append(li); }
{ const vus = new Set<string>(), c = $('credits'), h = document.createElement('h3'); h.textContent = 'Crédits'; c.append(h); for (const l of licences) { if (!/^http/.test(l.source) || vus.has(l.source) || /dirty_concrete/.test(l.fichier)) continue; vus.add(l.source); const p = document.createElement('p'), a = document.createElement('a'); a.href = l.source; a.target = '_blank'; a.rel = 'noopener'; a.textContent = l.titre; p.append(a, `, ${l.licence}, modifié.`); c.append(p); } }

// Essais image par image : index.html#essai&etape=tete
if (essai) { son = new Son(banques as unknown as Banques, { truie: voixTruie, porcelets: voixPorcelets }); void commencer((params.get('etape') as Etape) || undefined).then(() => Object.assign(window, { pret: 1, essai: { jeu: () => jeu, avancerDe, dessiner, m, r, sens, cmd, THREE, rendu } })); }
