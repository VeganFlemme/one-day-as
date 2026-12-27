import './direction.css';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import espece from '../../species/cochon/species.json';
import tetines from '../../species/cochon/tetines.json';
import truie from '../../species/cochon/assets/truie.glb?url';
import tete from '../../species/cochon/assets/porcelet-tete.glb?url';
import couche from '../../species/cochon/assets/porcelet-couche.glb?url';
import debout from '../../species/cochon/assets/porcelet-debout.glb?url';
import mur from '../../species/cochon/assets/concrete_wall_008_diff.jpg?url';
import type { Espece } from '../types';
import { Maternite, QUALITES, DORMEUR, PREMIER, reglerPose, type Fichiers } from '../scenes/maternite';
import { Regard } from '../scenes/regard';

// Étude de l'étape 1 : une image à regarder, en vue humaine puis en vue de cochon. Pas encore un chapitre.

const octets = async (u: string) => { // une page seule contient ses fichiers : on les décode sans requête réseau
  if (!u.startsWith('data:')) return (await fetch(u)).arrayBuffer();
  const b = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer;
};
const charge = new GLTFLoader().register((p) => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'images' }; }), modele = async (u: string): Promise<GLTF> => charge.parseAsync(await octets(u), '');
const image = (u: string) => new THREE.TextureLoader().loadAsync(u);

const params = new URLSearchParams(location.hash.slice(1)), canvas = document.querySelector('canvas')!, bouton = document.querySelector<HTMLButtonElement>('#oeil')!, voile = document.querySelector<HTMLElement>('#voile')!;
const mobile = params.has('mobile') || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820), calme = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (params.has('nu')) document.body.classList.add('nu');

async function lancer() {
  const [a, b, c, d, g] = await Promise.all([modele(truie), modele(tete), modele(couche), modele(debout), image(mur)]);
  const fichiers: Fichiers = { truie: a, tete: b, couche: c, debout: d, tetines, mur: g };
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFShadowMap;
  let libre: THREE.Object3D | undefined; if (params.has('libre')) { const l = await modele(params.get('libre')!); libre = new THREE.Group().add(l.scene); const m = new THREE.AnimationMixer(l.scene); m.clipAction(l.animations[0]).play(); m.setTime(+(params.get('t') ?? 1)); const k = new THREE.Box3().setFromObject(libre, true); libre.position.set(-0.18 - (k.min.x + k.max.x) / 2, 0, 0); }
  if (params.has('cap')) DORMEUR.cap = +params.get('cap')!;
  if (params.has('premier')) { const [x, z, cap] = params.get('premier')!.split(',').map(Number); Object.assign(PREMIER, { x, z, cap }); }
  const m = new Maternite(fichiers, mobile ? QUALITES.mobile : QUALITES.haute, libre), r = new Regard(rendu, espece as unknown as Espece);
  let ratio = Math.min(devicePixelRatio, mobile ? 1.75 : 1.5), lacet = 0, tangage = 0, vl = 0, vt = 0, large = false;
  const oeil = new THREE.Vector3(), vise = new THREE.Vector3();
  const cadrer = () => {
    const l = canvas.clientWidth, h = canvas.clientHeight; large = l > h; r.taille(l, h, ratio); m.hauteurEcran(h * ratio);
    if (large) { oeil.set(0.83, 0.25, 1.27); vise.set(0.13, 0.235, 0.68); } else { oeil.set(0.84, 0.26, 1.27); vise.set(0.09, 0.225, 0.8); }
    for (const [cle, v] of [['oeil', oeil], ['vise', vise]] as const) if (params.has(cle)) v.fromArray(params.get(cle)!.split(',').map(Number)); if (params.has('fov')) { r.camera.fov = +params.get('fov')!; r.camera.updateProjectionMatrix(); }
  };
  if (params.has('pose')) reglerPose(JSON.parse(params.get('pose')!));
  cadrer(); addEventListener('resize', cadrer);
  m.attention = +(params.get('tete') ?? 1); r.expo = +(params.get('expo') ?? 1.15);
  const base = () => { const d = vise.clone().sub(oeil); return { y: Math.atan2(-d.x, -d.z), x: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; };

  canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId));
  canvas.addEventListener('pointermove', (e) => { if (!e.buttons) return; const k = (r.camera.fov * Math.PI) / 180 / canvas.clientHeight; vl = THREE.MathUtils.clamp(vl + e.movementX * k, -0.75, 0.5); vt = THREE.MathUtils.clamp(vt + e.movementY * k, -0.3, 0.45); });
  const basculer = () => { r.versAnimal = !r.versAnimal; bouton.textContent = r.versAnimal ? 'Revenir à des yeux humains' : 'Voir avec les yeux du porcelet'; bouton.setAttribute('aria-pressed', String(r.versAnimal)); };
  bouton.addEventListener('click', basculer); addEventListener('keydown', (e) => { if (e.key === ' ' && document.activeElement !== bouton) { e.preventDefault(); basculer(); } });

  let avant = performance.now(), t = 0, lent = 0, n = 0;
  const image1 = (dt: number) => {
    t += dt; lacet = THREE.MathUtils.damp(lacet, vl, 9, dt); tangage = THREE.MathUtils.damp(tangage, vt, 9, dt); m.maj(dt, calme ? 0.25 : 1);
    const q = base(), s = calme ? 0 : 1; r.camera.position.copy(oeil).add(new THREE.Vector3(Math.sin(t * 0.7) * 0.0015, Math.sin(t * 2.4) * 0.0016, 0).multiplyScalar(s));
    r.camera.rotation.set(q.x + tangage + Math.sin(t * 0.6) * 0.004 * s, q.y + lacet + Math.sin(t * 0.43) * 0.006 * s, Math.sin(t * 0.37) * 0.006 * s, 'YXZ'); r.noir = Math.min(1, t / 1.6); r.rendre(m.scene, dt);
  };
  if (params.has('fixe')) { if (params.get('fixe') === 'cochon') { basculer(); r.animal = 1; } t = 5; m.maj(1.2); image1(0.016); image1(0.016); Object.assign(window, { pret: 1, essai: { m, THREE, reglerPose } }); console.info(JSON.stringify(rendu.info.render)); voile.remove(); return; }
  voile.classList.add('parti'); const boucle = (h: number) => {
    requestAnimationFrame(boucle); const brut = (h - avant) / 1000; avant = h; image1(Math.min(brut, 0.1));
    lent += brut; if (++n >= 50) { if (lent / n > 1 / 28 && ratio > 0.8 && t > 3) { ratio = Math.max(0.75, ratio * 0.82); cadrer(); } lent = n = 0; }
  }; requestAnimationFrame(boucle);
}
lancer().catch((e) => { console.error(e); voile.textContent = 'La scène 3D ne s’ouvre pas sur cet appareil.'; });
