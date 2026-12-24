import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Journee } from '../types';

// Construit le lieu décrit dans days/<pays>.json. Un nouveau type de lieu s'ajoute dans « lieux ».

export interface Repere { type: string; pos: THREE.Vector3; rayon: number; solide: number }
export interface Lieu {
  groupe: THREE.Group; reperes: Repere[]; demi: [number, number];
  casesVoisines: { cx: number; cz: number }[];
  lumiere(n: number): void; maj(dt: number): void; bousculer(type: string): void;
}

const boite = (x: number, y: number, z: number, px: number, py: number, pz: number) => new THREE.BoxGeometry(x, y, z).translate(px, py, pz);
const tube = (r: number, l: number, axe: 'x' | 'y' | 'z', px: number, py: number, pz: number) => {
  const g = new THREE.CylinderGeometry(r, r, l, 10);
  if (axe === 'x') g.rotateZ(Math.PI / 2); if (axe === 'z') g.rotateX(Math.PI / 2);
  return g.translate(px, py, pz);
};

function enclosAjoure(j: Journee, urls: Record<string, string>, pret: THREE.LoadingManager): Lieu {
  const L = j.lieu, [W, D] = L.enclos, H = L.salle.hauteur, hw = W / 2, hd = D / 2;
  const x0 = -hw - W, x1 = hw + W, z0 = -hd, z1 = hd + L.salle.couloir + D;
  const groupe = new THREE.Group(), charge = new THREE.TextureLoader(pret);
  const tex = (f: string, srgb: boolean) => {
    const t = charge.load(urls[f]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const uvMonde = (g: THREE.BufferGeometry, e: number) => {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
      if (ay > 0.5) uv.setXY(i, p.getX(i) / e, p.getZ(i) / e); else if (ax > 0.5) uv.setXY(i, p.getZ(i) / e, p.getY(i) / e); else uv.setXY(i, p.getX(i) / e, p.getY(i) / e);
    }
    return g;
  };
  const ajouter = (g: THREE.BufferGeometry[], m: THREE.Material, ombre = true) => {
    const mesh = new THREE.Mesh(mergeGeometries(g), m); mesh.castShadow = ombre; mesh.receiveShadow = true; groupe.add(mesh); return mesh;
  };

  // Sol : lattes réelles séparées par des fentes, fosse sombre en dessous.
  const beton = new THREE.MeshStandardMaterial({ map: tex(L.textures.sol, true), normalMap: tex(L.textures.solRelief, false), color: 0xa89a86, roughness: 0.62, metalness: 0 });
  const periode = L.latte + L.fente, lattes: THREE.BufferGeometry[] = [];
  for (let x = x0; x < x1; x += periode) lattes.push(boite(L.latte, 0.09, z1 - z0, x + L.latte / 2, -0.045, (z0 + z1) / 2));
  for (let z = z0; z <= z1; z += 2) lattes.push(boite(x1 - x0, 0.088, 0.07, 0, -0.046, z));
  ajouter(lattes.map((g) => uvMonde(g, 1.7)), beton, false);
  const fosse = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate(0, -0.5, (z0 + z1) / 2), new THREE.MeshStandardMaterial({ color: 0x0b0805, roughness: 0.3 }));
  groupe.add(fosse);

  // Murs et plafond.
  const mur = new THREE.MeshStandardMaterial({ map: tex(L.textures.mur, true), color: 0xd3d6e2, roughness: 0.9 });
  ajouter([boite(x1 - x0, H, 0.1, 0, H / 2, z0 - 0.09), boite(x1 - x0, H, 0.1, 0, H / 2, z1 + 0.09), boite(0.1, H, z1 - z0 + 0.3, x0 - 0.05, H / 2, (z0 + z1) / 2), boite(0.1, H, z1 - z0 + 0.3, x1 + 0.05, H / 2, (z0 + z1) / 2)].map((g) => uvMonde(g, 2.4)), mur, false);
  ajouter([boite(x1 - x0, 0.05, z1 - z0, 0, H, (z0 + z1) / 2)].map((g) => uvMonde(g, 2.4)), new THREE.MeshStandardMaterial({ color: 0xc4c3bd, roughness: 0.95 }), false);

  // Cloisons : panneau plein en bas, barreaux au-dessus.
  const panneau = new THREE.MeshStandardMaterial({ color: 0x74776f, roughness: 0.55 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9a9b98, roughness: 0.38, metalness: 0.75 });
  const pleins: THREE.BufferGeometry[] = [], barres: THREE.BufferGeometry[] = [];
  const cloison = (x: number, z: number, l: number, axe: 'x' | 'z', plein: boolean) => {
    const s = axe === 'x';
    if (plein) pleins.push(s ? boite(l, 0.46, 0.035, x, 0.27, z) : boite(0.035, 0.46, l, x, 0.27, z));
    for (const y of plein ? [0.58, 0.72, 0.86, 1] : [0.12, 0.26, 0.4, 0.55, 0.7, 0.85, 1]) barres.push(tube(0.014, l, axe, x, y, z));
    for (let d = -l / 2; d <= l / 2 + 0.01; d += l / 2) barres.push(tube(0.022, 1.04, 'y', s ? x + d : x, 0.52, s ? z : z + d));
  };
  for (const zc of [0, hd + L.salle.couloir + hd]) {
    for (const x of [-hw, hw]) cloison(x, zc, D, 'z', true);
    const zb = zc === 0 ? hd : hd + L.salle.couloir;
    for (const xc of [-W, 0, W]) cloison(xc, zb, W, 'x', false);
  }
  ajouter(pleins, panneau); ajouter(barres, metal);

  // Néons et ventilateurs.
  const neonMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const neons: THREE.BufferGeometry[] = [];
  for (const x of [-W, 0, W]) neons.push(boite(1.2, 0.05, 0.09, x, H - 0.07, hd + L.salle.couloir / 2));
  groupe.add(new THREE.Mesh(mergeGeometries(neons), neonMat));
  const helices: THREE.Object3D[] = [];
  const reperes: Repere[] = [];
  for (const p of L.ventilateurs) {
    const g = new THREE.Group(); g.position.set(p[0], H - 0.03, p[2]);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.14, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x55564f, side: THREE.DoubleSide, roughness: 0.7 })));
    g.add(new THREE.Mesh(new THREE.CircleGeometry(0.29, 24).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c0c0b })));
    const h = new THREE.Group();
    for (let i = 0; i < 4; i++) { const pale = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.008, 0.09), metal); pale.position.x = 0.14; const b = new THREE.Group(); b.rotation.y = (i * Math.PI) / 2; b.add(pale); h.add(b); }
    h.position.y = -0.03; g.add(h); helices.push(h); groupe.add(g);
    reperes.push({ type: 'ventilateur', pos: new THREE.Vector3(p[0], p[1], p[2]), rayon: 0.35, solide: 0 });
  }
  for (const x of [-W, 0, W]) reperes.push({ type: 'lampe', pos: new THREE.Vector3(x, H - 0.07, hd + L.salle.couloir / 2), rayon: 0.4, solide: 0 });

  // Objets de la case.
  let chaine: THREE.Group | null = null, elan = 0, phase = 0;
  for (const o of L.objets) {
    const g = new THREE.Group(); g.position.set(...o.pos); g.rotation.y = o.angle ?? 0; groupe.add(g);
    const poser = (m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; g.add(m); };
    if (o.type === 'mangeoire') {
      const trem = new THREE.CylinderGeometry(0.3, 0.12, 0.55, 4, 1).rotateY(Math.PI / 4).scale(0.75, 1, 1).translate(-0.05, 0.75, 0);
      poser(new THREE.Mesh(mergeGeometries([trem, boite(0.36, 0.02, 0.42, 0.04, 0.05, 0), boite(0.02, 0.15, 0.42, 0.22, 0.1, 0), boite(0.4, 0.5, 0.02, 0.02, 0.27, 0.21), boite(0.4, 0.5, 0.02, 0.02, 0.27, -0.21)].map((q) => q.index ? q.toNonIndexed() : q)), metal));
      poser(new THREE.Mesh(boite(0.33, 0.04, 0.38, 0.04, 0.08, 0), new THREE.MeshStandardMaterial({ color: 0xa98a55, roughness: 1 })));
      reperes.push({ type: 'mangeoire', pos: new THREE.Vector3(o.pos[0], 0.15, o.pos[2]), rayon: 0.3, solide: 0.2 });
    } else if (o.type === 'abreuvoir') {
      poser(new THREE.Mesh(mergeGeometries([tube(0.013, 1.9, 'y', 0, 1.5, 0), tube(0.011, 0.12, 'x', 0.05, 0.56, 0), tube(0.017, 0.05, 'x', 0.11, 0.56, 0)]), metal));
      reperes.push({ type: 'abreuvoir', pos: new THREE.Vector3(o.pos[0] + 0.1, 0.55, o.pos[2]), rayon: 0.2, solide: 0 });
    } else if (o.type === 'chaine') {
      const maillons: THREE.BufferGeometry[] = [];
      const lg = H - 0.42;
      for (let y = 0; y < lg; y += 0.036) { const t = new THREE.TorusGeometry(0.013, 0.0035, 5, 8).scale(1, 1.6, 1); if (Math.round(y / 0.036) % 2) t.rotateY(Math.PI / 2); maillons.push(t.translate(0, -y, 0)); }
      const c = new THREE.Group(); c.position.y = H; c.add(new THREE.Mesh(mergeGeometries(maillons), metal)); (c.children[0] as THREE.Mesh).castShadow = true; g.add(c); chaine = c;
      reperes.push({ type: 'chaine', pos: new THREE.Vector3(o.pos[0], 0.5, o.pos[2]), rayon: 0.2, solide: 0 });
    }
  }

  // Lumière.
  const ciel = new THREE.HemisphereLight(0xf2f4ee, 0x8a7a66, 1), soleil = new THREE.DirectionalLight(0xfff6e6, 1);
  soleil.position.set(0.7, 3.4, 1.9); soleil.castShadow = true; soleil.shadow.mapSize.set(1024, 1024);
  Object.assign(soleil.shadow.camera, { left: -2.3, right: 2.3, top: 2.3, bottom: -2.3, near: 0.5, far: 6 });
  soleil.shadow.bias = -0.0008; soleil.shadow.normalBias = 0.02; soleil.shadow.radius = 5;
  groupe.add(ciel, soleil, soleil.target);

  return {
    groupe, reperes, demi: [hw, hd],
    casesVoisines: [{ cx: -W, cz: 0 }, { cx: W, cz: 0 }, { cx: 0, cz: hd + L.salle.couloir + hd }],
    lumiere(n) { ciel.intensity = 0.07 + 0.85 * n; soleil.intensity = 0.04 + 1.15 * n; neonMat.color.setScalar(0.02 + 2.6 * n); ciel.color.setRGB(0.55 + 0.4 * n, 0.65 + 0.3 * n, 0.9); },
    maj(dt) {
      helices.forEach((h) => { h.rotation.y += dt * 4; });
      elan = Math.max(0, elan - dt * 0.35); phase += dt * 4;
      if (chaine) { chaine.rotation.x = Math.sin(phase) * 0.09 * elan; chaine.rotation.z = Math.cos(phase * 0.8) * 0.07 * elan; }
    },
    bousculer(type) { if (type === 'chaine') elan = 1; },
  };
}

const lieux: Record<string, typeof enclosAjoure> = { 'enclos-ajoure': enclosAjoure };
export function creerLieu(j: Journee, urls: Record<string, string>, pret: THREE.LoadingManager) {
  const f = lieux[j.lieu.type];
  if (!f) throw new Error(`Type de lieu inconnu : ${j.lieu.type}`);
  return f(j, urls, pret);
}
