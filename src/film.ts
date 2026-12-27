import './ui/film.css';
import * as THREE from 'three';
import sources from '../sources/bibliographie.json';
import { animaux } from '../species';
import type { Animal, Histoire, Recette } from './animal';
import type { Source } from './types';
import type { Decor } from './engine/chapitre';
import { Commandes } from './engine/commandes';
import { Son } from './engine/son';
import { Regard } from './scenes/regard';
import { Sens } from './scenes/sens';
import { dessinerOeil } from './ui/oeil';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, params = new URLSearchParams(location.hash.slice(1)), canvas = document.querySelector('canvas')!;
const mobile = params.has('mobile') || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820), essai = params.has('essai');
const memoire = { lire: (k: string) => { try { return localStorage.getItem('peau-' + k); } catch { return null; } }, ecrire: (k: string, v: string) => { try { localStorage.setItem('peau-' + k, v); } catch { /* navigation privée */ } } };
const reglages = { st: memoire.lire('st') === '1', calme: (memoire.lire('calme') ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0')) === '1' };
const ecrans = ['accueil', 'entree', 'menu', 'fin', 'vrai']; const montrer = (id: string | null) => { for (const e of ecrans) $(e).hidden = e !== id; if (id) $(id).querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); };

const rendu = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFShadowMap;
let animal: Animal, recette: Recette, pret: Promise<unknown>, son: Son | null = null, jeu: Histoire | null = null, m: Decor | null = null, r: Regard, sens: Sens, enPause = false, tourne = false, ratio = Math.min(devicePixelRatio, mobile ? 1.6 : 1.5), minuteur = 0, stMinuteur = 0;

const cadrer = () => { if (!m) return; const l = canvas.clientWidth, h = canvas.clientHeight; r.taille(l, h, ratio); r.fovBase = l > h ? 58 : 74; r.camera.fov = r.fovBase; r.camera.updateProjectionMatrix(); m.hauteurEcran(h * ratio); sens.hauteurEcran((h * ratio) / 3); };
addEventListener('resize', cadrer);
/** Rend la mémoire de l'animal précédent. */
function defaire() {
  if (m) { m.scene.traverse((o) => { const x = o as THREE.Mesh; x.geometry?.dispose(); for (const k of [x.material].flat()) k?.dispose?.(); if (o instanceof THREE.SpotLight || o instanceof THREE.DirectionalLight) o.shadow.map?.dispose(); }); r.jeter(); } m = null; son?.fermer(); son = null; jeu = null;
}
function construire(fichiers: unknown) {
  const d = (m = recette.decor(fichiers, mobile)); r = new Regard(rendu, animal.espece, mobile ? 2 : 4); sens = new Sens(mobile ? 130 : 240); r.sens = sens.matiere; r.brumes = sens.scene; r.expo = recette.exposition;
  d.scene.traverse((o) => { const x = (o as THREE.Mesh).material as THREE.Material | undefined; if (o.userData.soies || o.userData.invisible || o instanceof THREE.Points || o instanceof THREE.Line || x instanceof THREE.ShaderMaterial || x instanceof THREE.MeshBasicMaterial) r.cacher.push(o); }); cadrer();
  rendu.compile(d.scene, r.camera);
}
/** On devient cet animal : ses textes tout de suite, ses fichiers pendant qu'on lit. */
function choisir(id: string, chapitre?: string | null) {
  const a = animaux.find((x) => x.id === id) ?? animaux[0]; if (animal !== a) { defaire(); animal = a; } recette = a.chapitres.find((c) => c.id === chapitre) ?? a.chapitres[0]; pret = recette.charger(); pret.catch(() => {}); son ??= new Son(a.voix.banques, a.voix.adresses);
  const t = recette.textes; $('annonce').textContent = t.annonce; $('b-entrer').textContent = t.titre; $('b-refaire').textContent = t.encore; $('fin1').textContent = t.fin[0]; $('fin2').textContent = t.fin[1]; verites();
}

const phrase = (cle: string | null, duree = 4) => { clearTimeout(minuteur); const p = $('phrase'), t = cle && recette.textes.phrases[cle]; if (!t) { p.classList.remove('la'); return; } p.textContent = t[0]; p.classList.add('la'); minuteur = window.setTimeout(() => p.classList.remove('la'), duree * 1000); };
const sortie = {
  phrase,
  sousTitre(t: string, cote: number) { if (!reglages.st) return; clearTimeout(stMinuteur); const p = $('sous-titre'); p.textContent = `[${t}${cote > 0.5 ? ', à gauche' : cote < -0.5 ? ', à droite' : ''}]`; p.classList.add('la'); stMinuteur = window.setTimeout(() => p.classList.remove('la'), 2600); },
  bord(cote: number, f: number) { const e = $(cote > 0 ? 'bord-g' : 'bord-d'); e.getAnimations().forEach((x) => x.cancel()); e.animate([{ opacity: 0 }, { opacity: 0.75 * Math.min(1, f), offset: 0.15 }, { opacity: 0 }], { duration: 1300, easing: 'ease-out' }); },
  fin() { cmd.actif = false; cmd.lacher(); $('b-pause').hidden = true; phrase(null); son!.volume(0, 0.12); memoire.ecrire(recette.id, '1'); const fini = jeu; setTimeout(() => { if (jeu !== fini) return; tourne = false; son?.toutArreter(); montrer('fin'); $('fin').classList.add('la'); }, essai ? 0 : 1500); },
};

let avant = 0, lent = 0, n = 0;
function avancerDe(dt: number) { jeu!.maj(dt); if (jeu!.etape === 'fin') r.noir = Math.max(0, 1 - jeu!.t / 0.5); else if (!('noir' in jeu!)) r.noir = 1; }
const dessiner = (dt: number) => r.rendre(m!.scene, dt);
function boucle(h: number) {
  if (!tourne) return; requestAnimationFrame(boucle); const brut = (h - avant) / 1000; avant = h; if (enPause || brut <= 0) return; avancerDe(Math.min(brut, 0.08)); dessiner(Math.min(brut, 0.08));
  lent += brut; if (++n >= 45) { const image = lent / n; if (image > 1 / 33 && ratio > 0.75) { ratio = Math.max(0.7, ratio * 0.82); cadrer(); } lent = n = 0; } // la netteté baisse avant la fluidité
}
const commencer = async (etape?: string) => {
  const pour = animal; montrer(null); $('voile').hidden = false; $('voile').textContent = ''; try { await son!.demarrer(); const f = await pret; if (pour !== animal) return; if (!m || recette.neuf) { if (m) { const garde = son; son = null; defaire(); son = garde; } construire(f); } } catch (e) { console.error(e); $('voile').textContent = 'La scène ne s’ouvre pas sur cet appareil.'; return; } $('voile').hidden = true;
  $('b-pause').hidden = false; r.chaleur = 0; son!.toutArreter(); jeu = recette.creer(m!, r, sens, son!, cmd, sortie); jeu.calme = reglages.calme; son!.volume(1, 0.4); if (etape) jeu.aller(etape);
  cmd.relacher(); cmd.actif = true; enPause = false; const tournait = tourne; tourne = !essai; avant = performance.now(); if (tourne && !tournait) requestAnimationFrame(boucle);
};
const pause = (oui: boolean) => { if (!jeu || jeu.etape === 'fin' || oui === enPause) return; enPause = oui; cmd.actif = !oui; cmd.relacher(); if (oui) cmd.lacher(); else cmd.saisir(); void son!.pause(oui); montrer(oui ? 'menu' : null); avant = performance.now(); };
const accueil = () => { tourne = false; enPause = false; if (jeu) { r.noir = 0; dessiner(0); } defaire(); (animal as Animal | undefined) = undefined; phrase(null); $('b-pause').hidden = true; $('accueil').classList.remove('choisi'); $('fin').classList.remove('la'); montrer('accueil'); };

const cmd = new Commandes(canvas, () => pause(!enPause));
const entrer = () => { cmd.saisir(); void commencer(); };
$('b-entrer').addEventListener('click', entrer); $('b-refaire').addEventListener('click', entrer); $('b-pause').addEventListener('click', () => pause(true)); $('b-reprendre').addEventListener('click', () => pause(false));
$('b-sortir').addEventListener('click', accueil); $('b-autre').addEventListener('click', accueil); $('b-choix').addEventListener('click', accueil);
$('b-vrai').addEventListener('click', () => { montrer('vrai'); $('vrai').scrollTop = 0; }); $('b-retour').addEventListener('click', () => montrer('fin'));
for (const [a, b, k] of [['o-st', 'm-st', 'st'], ['o-calme', 'm-calme', 'calme']] as const) for (const id of [a, b]) { const c = $<HTMLInputElement>(id); c.checked = reglages[k]; c.addEventListener('change', () => { reglages[k] = c.checked; memoire.ecrire(k, c.checked ? '1' : '0'); $<HTMLInputElement>(a).checked = $<HTMLInputElement>(b).checked = c.checked; if (jeu) jeu.calme = reglages.calme; document.body.classList.toggle('calme', reglages.calme); }); }
document.body.classList.toggle('calme', reglages.calme); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// « Qui es-tu ? » : des yeux s'ouvrent dans le noir, un par animal.
animaux.forEach((a, i) => { const b = document.createElement('button'), o = document.createElement('span'), t = document.createElement('span'); b.type = 'button'; b.className = 'choix'; b.style.setProperty('--i', String(i)); o.className = 'oeil'; dessinerOeil(o, a.id); t.className = 'nom'; t.textContent = a.nom; b.append(o, t); b.addEventListener('click', () => { choisir(a.id); $('accueil').classList.add('choisi'); setTimeout(() => montrer('entree'), reglages.calme ? 0 : 500); }); $('yeux').append(b); });

// La fin et les faits.
function verites() {
  const NIVEAU = { etabli: 'Établi', probable: 'Probable', imagine: 'Imaginé' }, faits = new Map(animal.affirmations.map((a) => [a.id, a])); $('faits').replaceChildren(); $('credits').replaceChildren();
  for (const id of recette.textes.faits) { const a = faits.get(id)!, li = document.createElement('li'), h = document.createElement('h3'), p = document.createElement('p'), q = document.createElement('p'); h.textContent = a.texte; p.textContent = a.explication; q.className = 'niveau ' + a.niveau; q.textContent = NIVEAU[a.niveau]; const s = a.source && (sources as Record<string, Source>)[a.source]; if (s) { q.append('. Source : '); const l = document.createElement('a'); l.href = s.url; l.target = '_blank'; l.rel = 'noopener'; l.textContent = `${s.auteur}, ${s.annee}`; q.append(l, s.lu.startsWith('résumé') ? ' (résumé lu).' : '.'); } li.append(h, p, q); $('faits').append(li); }
  const vus = new Set<string>(), c = $('credits'), h = document.createElement('h3'); h.textContent = 'Crédits'; c.append(h); for (const l of animal.licences) { if (!/^http/.test(l.source) || vus.has(l.source) || /dirty_concrete/.test(l.fichier)) continue; vus.add(l.source); const p = document.createElement('p'), a = document.createElement('a'); a.href = l.source; a.target = '_blank'; a.rel = 'noopener'; a.textContent = l.titre; p.append(a, `, ${l.licence}, modifié.`); c.append(p); }
}

// Essais image par image : index.html#essai&animal=vache&etape=40
if (essai) { choisir(params.get('animal') ?? animaux[0].id, params.get('chapitre')); void commencer(params.get('etape') || undefined).then(() => Object.assign(window, { pret: 1, essai: { jeu: () => jeu, avancerDe, dessiner, m, r, sens, cmd, THREE, rendu } })); }
