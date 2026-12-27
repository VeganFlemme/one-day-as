import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { matierePeau, soies } from './peau';

// La case de maternité, à hauteur de nouveau-né. Mètres ; la tête de la truie est vers +Z, son ventre vers +X.

export interface Fichiers { truie: GLTF; tete: GLTF; couche: GLTF; debout: GLTF; tetines: { p: number[]; n: number[] }[]; mur: THREE.Texture }
export interface Qualite { ombre: number; soies: number; soiesPetits: number; petits: number; poussiere: number; voisine: boolean }
export const QUALITES: Record<'haute' | 'mobile', Qualite> = {
  haute: { ombre: 2048, soies: 52000, soiesPetits: 9000, petits: 9, poussiere: 260, voisine: true },
  mobile: { ombre: 1024, soies: 22000, soiesPetits: 2600, petits: 7, poussiere: 120, voisine: true },
};

const LARGE = 1.8, LONG = 2.6; // case classique avec truie bloquée : 1,80 m de large, 4,7 m² (reussir.fr, 2020)
const tube = (r: number, a: THREE.Vector3Tuple, b: THREE.Vector3Tuple) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 14, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); return g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
};
/** Latte au bord arrondi, le long de Z. */
const latte = (l: number, h: number, long: number, x: number, z: number) => {
  const r = 0.0022, f = new THREE.Shape([[-l / 2, -h], [-l / 2, -r], [-l / 2 + r * 0.35, -r * 0.35], [-l / 2 + r, 0], [l / 2 - r, 0], [l / 2 - r * 0.35, -r * 0.35], [l / 2, -r], [l / 2, -h]].map((q) => new THREE.Vector2(q[0], q[1])));
  return new THREE.ExtrudeGeometry(f, { depth: long, bevelEnabled: false, steps: 1 }).translate(x, 0, z - long / 2);
};

/** Ajoute à une matière une usure et une humidité calculées dans l'espace du monde. */
function user(m: THREE.MeshStandardMaterial, sale: THREE.ColorRepresentation, force: number, mouille: number) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uSale = { value: new THREE.Color(sale) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMonde;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 pm = vec4(transformed,1.);\n#ifdef USE_INSTANCING\npm = instanceMatrix*pm;\n#endif\nvMonde = (modelMatrix*pm).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMonde; uniform vec3 uSale; float us, mo;
      float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        us = n3(vMonde*6.)*.5+n3(vMonde*19.)*.3+n3(vMonde*70.)*.2; mo = smoothstep(.5,.62,n3(vMonde*vec3(3.1,3.1,3.1)+7.)*.7+us*.3);
        diffuseColor.rgb = mix(diffuseColor.rgb*(.75+.5*us), uSale*(.6+.8*n3(vMonde*120.)), smoothstep(.42,.68,us)*${force.toFixed(2)}); diffuseColor.rgb *= 1.-.35*mo*${mouille.toFixed(2)};`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(mix(roughnessFactor+(us-.5)*.5, .12, mo*${mouille.toFixed(2)}), .08, 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hb = n3(vMonde*230.)*.00035*(1.-mo*.8)+n3(vMonde*60.)*.0007; vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float dt=dot(dx,r1);
          normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(hb)*r1+dFdy(hb)*r2)); }`);
  };
  return m;
}

/** Son groin passe entre deux barreaux, le reste ne passe pas (vérifié sur le maillage).
 * Elle redresse la tête et la tourne vers ses petits : rotations en X, Y, Z du monde pour chaque os. */
let POSE_REGARD: [string, number, number, number][] = [['Bip001_Spine2_30', -0.06, -0.05, -0.08], ['neck_28', -0.32, -0.2, -0.4], ['head_27', 0.04, 0.85, -0.5]];
export const reglerPose = (p: typeof POSE_REGARD) => { POSE_REGARD = p; };

type Place = { pose: 'tete' | 'couche' | 'debout'; tetine?: number; x?: number; z?: number; y?: number; cap?: number; haut?: number; penche?: number; role?: 'guide' | 'moi' };
/** Placement propre à un chapitre : qui est où, et d'où vient le corps du joueur. */
export interface Placement { places: Place[] }
export interface Petit { racine: THREE.Group; os: Record<string, THREE.Bone>; phase: number; pose: string; role?: string; tetine?: number; pas: number; maille: THREE.SkinnedMesh }

export const DORMEUR = { cap: 4.0 }, PREMIER = { x: 0.46, z: 0.93, cap: -1.62 };

export class Maternite {
  scene = new THREE.Scene(); lampe: THREE.SpotLight; os: Record<string, THREE.Bone> = {}; petits: Petit[] = [];
  truie = new THREE.Group(); private repos = new Map<THREE.Bone, { p: THREE.Vector3; q: THREE.Quaternion }>(); private poussiere: THREE.Points; private cone: THREE.Mesh; private t = 0;
  /** 0 : tête posée ; 1 : elle se redresse et te regarde. */
  attention = 0;
  /** Effort pour se retourner (0 à 1), et ouverture de la gueule quand elle grogne. */
  effort = 0; gueule = 0;
  /** Quand le lait vient, tous les petits tètent plus fort. */
  elan = 0;

  constructor(f: Fichiers, q: Qualite, modeleLibre?: THREE.Object3D, placement?: Placement) {
    const s = this.scene; s.background = new THREE.Color(0x060506); s.fog = new THREE.FogExp2(0x120c0a, 0.27);
    this.decor(f);
    const base = this.maille(f.truie).material as THREE.MeshStandardMaterial;
    if (modeleLibre) { s.add(modeleLibre); modeleLibre.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } }); }
    else {
      const m = this.preparer(f.truie, matierePeau(base, { rose: 1, sale: 0.55, echelle: 1.035 })); this.truie.add(f.truie.scene); s.add(this.truie);
      soies(m, q.soies, 0.02, 0.00022, 0xf0dcc4, 1.035);
      m.skeleton.bones.forEach((b) => { this.os[b.name] = b; this.repos.set(b, { p: b.position.clone(), q: b.quaternion.clone() }); });
    }
    if (q.voisine) { // une autre mère, dans l'ombre de la case d'en face
      const { g, m } = this.cloner(f.truie); m.material = matierePeau(base, { sale: 0.8, echelle: 1.035, graine: 5 }); m.frustumCulled = false; g.position.set(-0.85, 0, 3.1); s.add(g);
    }
    this.placerPetits(f, base, q, !!modeleLibre, placement?.places);

    // Lumière : une lampe chauffante, et presque rien d'autre.
    const L = (this.lampe = new THREE.SpotLight(0xffc09c, 8.5, 4.5, 0.98, 0.75, 1.7)); L.position.set(0.86, 0.98, 0.62); L.target.position.set(0.3, 0.05, 0.0);
    L.castShadow = true; L.shadow.mapSize.set(q.ombre, q.ombre); L.shadow.camera.near = 0.15; L.shadow.camera.far = 3.5; L.shadow.bias = -0.0004; L.shadow.normalBias = 0.006; L.shadow.radius = 3;
    const rappel = new THREE.PointLight(0xffa07a, 0.8, 1.9, 1.6); rappel.position.set(0.95, 0.12, -0.15); // rebond du sol
    const couloir = new THREE.DirectionalLight(0x9db8d8, 0.6); couloir.position.set(-1.6, 1.5, 2.2);
    const ciel = new THREE.HemisphereLight(0x7f93ad, 0x6b3a26, 1.15); const visage = new THREE.PointLight(0xffb48c, 0.32, 1.5, 1.6); visage.position.set(0.62, 0.3, 1.2); // rebond du tapis sur le visage
    s.add(L, L.target, visage, rappel, couloir, ciel);

    this.cone = this.faisceau(); this.poussiere = this.poussieres(q.poussiere); s.add(this.cone, this.poussiere);
  }

  private maille(g: GLTF) { let m!: THREE.SkinnedMesh; g.scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh && !o.userData.soies) m = o; }); return m; }
  private preparer(g: GLTF, mat: THREE.Material) {
    const m = this.maille(g); if (m.geometry.attributes.color) { m.geometry.setAttribute('masques', m.geometry.attributes.color); m.geometry.deleteAttribute('color'); }
    m.material = mat; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
  }

  private decor(f: Fichiers) {
    const s = this.scene, x0 = -0.95, x1 = x0 + LARGE, z0 = -1.25, z1 = z0 + LONG;
    const ajouter = (g: THREE.BufferGeometry[], m: THREE.Material, ombre = true) => { const o = new THREE.Mesh(mergeGeometries(g.map((k) => (k.index ? k.toNonIndexed() : k))), m); o.castShadow = ombre; o.receiveShadow = true; s.add(o); return o; };
    // Sol : fonte ajourée sous la truie, plastique ajouré ailleurs, plaque pleine sous la lampe.
    const plastique = user(new THREE.MeshStandardMaterial({ color: 0x57615c, roughness: 0.5 }), 0x2a1d12, 0.75, 0.8), fonte = user(new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.55, metalness: 0.5 }), 0x24180f, 0.8, 0.8);
    const lp: THREE.BufferGeometry[] = [], lf: THREE.BufferGeometry[] = []; const pas = 0.021;
    for (let x = x0; x < x1; x += pas) (x > -0.62 && x < 0.24 ? lf : lp).push(latte(0.0115, 0.02, LONG, x, (z0 + z1) / 2));
    for (let z = z0; z < z1; z += 0.085) { lf.push(new THREE.BoxGeometry(0.86, 0.016, 0.014).translate(-0.19, -0.0085, z)); for (const [a, b] of [[x0, -0.62], [0.24, x1]]) lp.push(new THREE.BoxGeometry(b - a, 0.016, 0.011).translate((a + b) / 2, -0.0085, z + 0.02)); }
    ajouter(lp, plastique, false); ajouter(lf, fonte, false);
    s.add(new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2).translate(0, -0.35, 0), new THREE.MeshStandardMaterial({ color: 0x050302, roughness: 0.25 })));
    const nid = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.86, 1, 1, 1).translate(x1 - 0.16, 0.007, 0.46), user(new THREE.MeshStandardMaterial({ color: 0x3b2b22, roughness: 0.8 }), 0x5b4127, 0.5, 0.25)); nid.receiveShadow = nid.castShadow = true; s.add(nid);

    // Cage : tubes galvanisés autour de la truie, plus larges que son corps de peu.
    const zinc = user(new THREE.MeshStandardMaterial({ color: 0xa6a9a8, roughness: 0.42, metalness: 0.85 }), 0x4a2a16, 0.55, 0.3), T: THREE.BufferGeometry[] = [], c0 = -1.02, c1 = 1.2;
    for (const x of [-0.56, 0.2]) {
      for (const y of [0.56, 0.78, 1.0]) T.push(tube(0.0165, [x, y, c0], [x, y, c1]));
      for (const z of [c0, -0.28, 0.5, c1]) T.push(tube(0.019, [x, z === c0 || z === c1 ? 0 : 0.56, z], [x, 1.02, z]));
    }
    // Barres courbes qui descendent vers le sol, entre elle et ses petits.
    for (const z of [-0.98, -0.84, 0.62, 0.8, 1.075]) T.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.2, 0.56, z], [0.205, 0.4, z], [0.215, 0.2, z], [0.24, 0.0, z]].map((p) => new THREE.Vector3(p[0], p[1], p[2]))), 14, 0.0105, 10));
    for (let x = -0.56; x <= 0.21; x += 0.127) T.push(tube(0.012, [x, 0.42, c1], [x, 1.02, c1]));
    T.push(tube(0.0165, [-0.56, 1.02, c1], [0.2, 1.02, c1]), tube(0.0165, [-0.56, 1.02, c0], [0.2, 1.02, c0]), tube(0.0165, [-0.56, 0.42, c1], [0.2, 0.42, c1])); ajouter(T, zinc);
    const auge = new THREE.LatheGeometry([[0.02, 0.05], [0.13, 0.06], [0.18, 0.14], [0.2, 0.26], [0.205, 0.26], [0.185, 0.13], [0.13, 0.045], [0.02, 0.035]].map((p) => new THREE.Vector2(p[0], p[1])), 28).scale(1.35, 1.2, 0.8).translate(-0.18, 0.06, c1 + 0.19); ajouter([auge], new THREE.MeshStandardMaterial({ color: 0x8b8d8d, roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide }));

    // Cloisons basses en plastique, mur de béton, autres cases dans le noir.
    const panneau = user(new THREE.MeshStandardMaterial({ color: 0x8d9390, roughness: 0.55 }), 0x33241a, 0.55, 0.35);
    ajouter([new THREE.BoxGeometry(0.035, 0.5, LONG).translate(x1 + 0.02, 0.25, (z0 + z1) / 2), new THREE.BoxGeometry(0.035, 0.5, LONG).translate(x0 - 0.02, 0.25, (z0 + z1) / 2), new THREE.BoxGeometry(LARGE, 0.5, 0.035).translate((x0 + x1) / 2, 0.25, z0 - 0.02), new THREE.BoxGeometry(LARGE, 0.5, 0.035).translate((x0 + x1) / 2, 0.25, z1 + 0.25)], panneau);
    for (const t of [f.mur]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1.6); t.colorSpace = THREE.SRGBColorSpace; }
    const mur = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshStandardMaterial({ map: f.mur, color: 0x8b8782, roughness: 0.95 })); mur.position.set(-3.4, 1.4, 0.5); mur.rotation.y = Math.PI / 2; s.add(mur);
    const loin: THREE.BufferGeometry[] = []; for (const X of [-2.0, -2.9]) for (const Z of [0, 2.9, -2.9]) { for (const y of [0.56, 0.78, 1]) loin.push(tube(0.0165, [X + 0.3, y, Z - 1], [X + 0.3, y, Z + 1.2]), tube(0.0165, [X - 0.4, y, Z - 1], [X - 0.4, y, Z + 1.2])); for (const z of [-1, 0.1, 1.2]) loin.push(tube(0.019, [X + 0.3, 0, Z + z], [X + 0.3, 1.02, Z + z])); }
    for (let k = 1; k < 3; k++) for (const y of [0.56, 0.78, 1]) loin.push(tube(0.0165, [-1, y, 1.9 + k * 1.1], [1.4, y, 1.9 + k * 1.1]));
    ajouter(loin, zinc, false);
    // Les lampes des autres cases : on devine que la salle est grande.
    const lueur = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.5, 0.35), fog: false }); const lointaines: THREE.BufferGeometry[] = [];
    for (const [x, y, z] of [[-2.1, 0.8, 1.7], [-1.9, 0.82, 4.4], [-2.7, 0.8, -1.6], [-1.4, 0.72, 2.9], [-2.6, 0.75, 2.7], [-0.35, 0.8, 3.5], [0.75, 0.82, 5.4], [-0.5, 0.84, 6.4], [-3.1, 0.8, 0.3]]) lointaines.push(new THREE.SphereGeometry(0.035, 10, 8).scale(1, 0.5, 1).translate(x, y, z)); s.add(new THREE.Mesh(mergeGeometries(lointaines), lueur));
    for (const [x, z] of [[-2.0, 1.7], [-0.35, 3.45]]) { const p = new THREE.PointLight(0xff8a50, 1.6, 2.6, 1.7); p.position.set(x, 0.75, z); s.add(p); }

    // La lampe elle-même : une cloche de métal pendue à une chaîne.
    const cloche = new THREE.Mesh(new THREE.LatheGeometry([[0.022, 0.13], [0.03, 0.1], [0.055, 0.075], [0.09, 0.03], [0.108, -0.02], [0.112, -0.022]].map((p) => new THREE.Vector2(p[0], p[1])), 36), new THREE.MeshStandardMaterial({ color: 0xb9b4ac, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide }));
    const ampoule = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 14).scale(1, 0.75, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(16, 4.6, 1.3), fog: false })); ampoule.position.y = 0.0;
    const pendu = new THREE.Group(); pendu.add(cloche, ampoule, new THREE.Mesh(tube(0.0035, [0, 0.12, 0], [0, 2, 0]), new THREE.MeshStandardMaterial({ color: 0x15130f }))); pendu.position.set(0.86, 1.0, 0.62); pendu.rotation.set(0.12, 0, 0.32); s.add(pendu);
  }

  /** Les frères et sœurs à la mamelle, plus un qui dort sous la lampe. */
  private placerPetits(f: Fichiers, base: THREE.MeshStandardMaterial, q: Qualite, sansTruie: boolean, choix?: Place[]) {
    const places: Place[] = choix ?? [
      { pose: 'debout', x: PREMIER.x, z: PREMIER.z, cap: PREMIER.cap }, // il va vers le groin de sa mère
      { pose: 'tete', tetine: 0, cap: -0.25 }, { pose: 'tete', tetine: 2, cap: 0.12 }, { pose: 'tete', tetine: 4, cap: -0.1 }, { pose: 'couche', x: 0.63, z: 0.63, y: 0.012, cap: DORMEUR.cap },
      { pose: 'tete', tetine: 12, cap: 0.3 }, { pose: 'tete', tetine: 8, cap: 0.08 }, { pose: 'couche', x: 0.74, z: 0.86, y: 0.012, cap: DORMEUR.cap + 0.35 }, { pose: 'tete', tetine: 14, cap: -0.05 },
    ];
    let mats = 0;
    for (const p of choix ? places : places.slice(0, q.petits)) {
      if (sansTruie && p.tetine !== undefined) continue;
      const src = f[p.pose], racine = new THREE.Group(), clone = this.cloner(src), m = clone.m; m.material = matierePeau(base, { rose: 0.8, sale: 0.25, clair: p.role === 'moi' ? 0.3 : 0.62 + ((mats * 29) % 11) / 60, graine: mats++ * 3.1, echelle: 0.17 }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      racine.add(clone.g); this.scene.add(racine); if (p.pose !== 'couche') this.contact(racine); const k = 0.94 + ((mats * 37) % 13) / 100; racine.scale.setScalar(k);
      if (p.tetine !== undefined) {
        const t = f.tetines[p.tetine]; racine.rotation.set(-(p.haut ?? 0), -Math.PI / 2 + (p.cap ?? 0), 0, 'YXZ'); racine.updateMatrixWorld(true);
        const bouche = new THREE.Vector3(0, 0.083, 0.168).multiplyScalar(k).applyQuaternion(racine.quaternion); racine.position.set(t.p[0] - bouche.x, Math.max(t.p[1] - bouche.y, p.haut ? 0 : -0.004), t.p[2] - bouche.z); if (!p.haut) racine.position.y = Math.min(racine.position.y, 0.012);
      } else { racine.position.set(p.x!, p.y ?? 0, p.z!); racine.rotation.set(p.pose === 'debout' ? 0.026 : 0, p.cap ?? 0, 0, 'YXZ'); }
      if (q.soiesPetits && p.role !== 'moi') soies(m, q.soiesPetits, 0.0045, 0.00009, 0xf6e6d6, 0.17);
      const os: Record<string, THREE.Bone> = {}; m.skeleton.bones.forEach((b) => { os[b.name] = b; this.repos.set(b, { p: b.position.clone(), q: b.quaternion.clone() }); }); this.petits.push({ racine, os, phase: mats * 1.7, pose: p.pose, role: p.role, tetine: p.tetine, pas: 0, maille: m });
    }
  }
  /** Ombre de contact sous un petit : sans elle, il semble flotter. */
  private contact(sous: THREE.Object3D) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.34).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 p; void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 p; float pied(vec2 c){ return exp(-dot((p-c)*vec2(1.,2.),(p-c)*vec2(1.,2.))*22.); }
        void main(){ float a=.5*exp(-dot(p*vec2(1.5,1.3),p*vec2(1.5,1.3))*1.6)+.75*(pied(vec2(-.32,-.42))+pied(vec2(.32,-.42))+pied(vec2(-.32,.42))+pied(vec2(.32,.42))); gl_FragColor=vec4(0.,0.,0.,min(a,.85)*smoothstep(1.,.75,max(abs(p.x),abs(p.y)))); }` }));
    m.position.y = 0.003; sous.add(m);
  }
  private cloner(src: GLTF) {
    const m0 = this.maille(src); if (m0.geometry.attributes.color) { m0.geometry.setAttribute('masques', m0.geometry.attributes.color); m0.geometry.deleteAttribute('color'); }
    const g = src.scene.clone(true), os: THREE.Bone[] = []; let m!: THREE.SkinnedMesh; const par = new Map<string, THREE.Bone>();
    g.children.length && g.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { if (o.userData.soies) o.visible = false; else m = o; } if (o instanceof THREE.Bone) par.set(o.name, o); });
    m0.skeleton.bones.forEach((b) => os.push(par.get(b.name)!)); m.bind(new THREE.Skeleton(os, m0.skeleton.boneInverses), m0.bindMatrix); return { g, m };
  }

  /** Halo du faisceau dans l'air chargé de poussière et d'humidité. */
  private faisceau() {
    const h = 1.0, g = new THREE.CylinderGeometry(0.09, 0.72, h, 40, 1, true).translate(0, -h / 2, 0);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 p,n,v; void main(){ p=position; vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
      fragmentShader: `varying vec3 p,n,v; uniform float t; void main(){ float f=pow(abs(dot(n,v)),2.6), bas=clamp(-p.y/${h.toFixed(1)},0.,1.); float a=f*pow(1.-bas,1.7)*.13*(.85+.15*sin(p.x*9.+p.y*7.+t*.6)); gl_FragColor=vec4(vec3(1.,.42,.17)*a,1.); }` }));
    m.position.set(0.86, 0.99, 0.62); m.rotation.set(0.12, 0, -0.32); return m;
  }
  private poussieres(n: number) {
    const p = new Float32Array(n * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { p[i * 3] = 0.1 + Math.random() * 0.8; p[i * 3 + 1] = Math.random() * 0.85; p[i * 3 + 2] = -0.5 + Math.random() * 1.5; } g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, h: { value: 800 } },
      vertexShader: 'uniform float t,h; varying float a; void main(){ vec3 p=position; float k=p.x*40.+p.z*23.; p+=vec3(sin(t*.13+k),sin(t*.17+k*1.3)*.7,cos(t*.11+k*.7))*.045; vec4 m=modelViewMatrix*vec4(p,1.); float d=-m.z; a=smoothstep(.12,.3,d)*(1.-smoothstep(.9,1.6,d))*(.4+.6*fract(k)); gl_PointSize=max(1.2,h*.0021/d); gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying float a; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.55,.3)*a*smoothstep(.5,.1,r)*.34,1.); }' }));
  }

  private tourner(o: THREE.Bone | undefined, axe: THREE.Vector3, a: number) { if (!o) return; const w = new THREE.Quaternion(); o.parent!.getWorldQuaternion(w); const l = axe.clone().applyQuaternion(w.invert()); o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(l, a)); o.updateMatrixWorld(true); }

  maj(dt: number, mouvement = 1) {
    this.t += dt; const t = this.t, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
    for (const [b, r] of this.repos) { b.position.copy(r.p); b.quaternion.copy(r.q); }
    const o = (n: string) => this.os[n.replace(/ /g, '_')] ?? this.os[n], souffle = Math.sin(t * 1.55);
    this.truie.updateMatrixWorld(true);
    const v = o('Belly_31'); if (v) { v.position.addScalar(souffle * 0.0035 * mouvement); }
    const A = THREE.MathUtils.smoothstep(this.attention, 0, 1); if (A > 0) { for (const [n, rx, ry, rz] of POSE_REGARD) { this.tourner(o(n), Z, rz * A); this.tourner(o(n), X, rx * A); this.tourner(o(n), Y, ry * A); } }
    if (this.gueule > 0.01) this.tourner(o('Jaw_14'), new THREE.Vector3(0.5, 0, 0.2).normalize(), 0.12 * this.gueule);
    if (this.effort > 0.001) { // elle pousse contre les barres : le dos se soulève, la tête cherche, puis tout retombe
      const e = this.effort, tr = Math.sin(t * 23) * 0.012 * e * mouvement; this.tourner(o('Bip001_Spine_33') ?? o('Bip001_Spine1_32'), Z, 0.1 * e + tr); this.tourner(o('Bip001_Spine1_32'), Z, 0.12 * e); this.tourner(o('neck_28'), Y, 0.22 * e + tr * 2); this.tourner(o('head_27'), Y, 0.16 * e); this.tourner(o('Bip001_L_UpperArm_4'), Z, -0.3 * e + tr * 3);
    }
    this.tourner(o('Ear_L_Bone001_24'), X, Math.max(0, Math.sin(t * 0.9)) ** 12 * 0.25 * mouvement);
    for (const p of this.petits) { p.racine.updateMatrixWorld(true); if (p.pas > 0.01) { // marche : les pattes opposées avancent ensemble
        const c = new THREE.Vector3(1, 0, 0).applyQuaternion(p.racine.quaternion), k = p.phase * 9, a = 0.42 * p.pas; const s1 = Math.sin(k), s2 = Math.sin(k + Math.PI);
        this.tourner(p.os['Bip001_L_UpperArm_4'], c, a * s1); this.tourner(p.os['Bip001_R_UpperArm_9'], c, a * s2); this.tourner(p.os['Bip001_L_Thigh_38'], c, a * s2); this.tourner(p.os['Bip001_R_Thigh_43'], c, a * s1);
        this.tourner(p.os['Bip001_L_Forearm_3'], c, -a * 0.7 * Math.max(0, Math.cos(k))); this.tourner(p.os['Bip001_R_Forearm_8'], c, -a * 0.7 * Math.max(0, Math.cos(k + Math.PI)));
      }
      if (p.pose === 'couche') { const n = p.os['Belly_31']; if (n) n.position.addScalar(Math.sin(t * 2.6 + p.phase) * 0.012 * mouvement); }
      if (p.pose === 'tete') { const n = p.os['neck_28']; this.tourner(n, X, Math.sin(t * 7 + p.phase) * (0.025 + 0.05 * this.elan) * mouvement); this.tourner(n, Y, Math.sin(t * 1.1 + p.phase) * 0.03 * mouvement); } }
    this.lampe.intensity = 8.5 * (1 + 0.012 * Math.sin(t * 13) * mouvement);
    (this.cone.material as THREE.ShaderMaterial).uniforms.t.value = t; (this.poussiere.material as THREE.ShaderMaterial).uniforms.t.value = t * mouvement;
  }
  hauteurEcran(h: number) { (this.poussiere.material as THREE.ShaderMaterial).uniforms.h.value = h; }

  /** Où l'on peut marcher : hauteur libre au-dessus du sol, relevée une fois sur les corps au repos. Cases de 2 cm. */
  obstacles(sauf?: Petit) {
    const N = 92, M = 132, g = new Uint8Array(N * M), v = new THREE.Vector3(); this.scene.updateMatrixWorld(true);
    const marquer = (m: THREE.SkinnedMesh, plafond: number, pas: number) => { m.skeleton.update(); const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += pas) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y > plafond) continue; const a = Math.floor((v.x + 0.97) / 0.02), b = Math.floor((v.z + 1.27) / 0.02); if (a >= 0 && b >= 0 && a < N && b < M) g[b * N + a] = 1; } };
    this.truie.traverse((o) => { if (o instanceof THREE.SkinnedMesh && !o.userData.soies) marquer(o, 0.17, 1); });
    for (const p of this.petits) if (p !== sauf && !p.role) marquer(p.maille, 0.2, 2);
    return (x: number, z: number, r: number) => { // vrai si un disque de rayon r passe
      if (x < -0.95 + r || x > 0.85 - r || z < -1.25 + r || z > 1.32 - r) return false;
      for (let b = Math.floor((z - r + 1.27) / 0.02); b <= (z + r + 1.27) / 0.02; b++) for (let a = Math.floor((x - r + 0.97) / 0.02); a <= (x + r + 0.97) / 0.02; a++) { if (a < 0 || b < 0 || a >= N || b >= M || !g[b * N + a]) continue; const dx = a * 0.02 - 0.96 - x, dz = b * 0.02 - 1.26 - z; if (dx * dx + dz * dz < r * r) return false; }
      return true;
    };
  }

  /** Bout du groin quand elle tourne la tête vers ses petits, relevé sur le maillage. */
  groin() {
    const a = this.attention, v = new THREE.Vector3(), g = new THREE.Vector3(-9, 0, 0); this.attention = 1; this.maj(0); this.scene.updateMatrixWorld(true);
    this.truie.traverse((o) => { if (!(o instanceof THREE.SkinnedMesh) || o.userData.soies) return; o.skeleton.update(); const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); if (v.z > 0.78 && v.y > 0.08 && v.y < 0.5 && v.x > g.x) g.copy(v); } }); this.attention = a; this.maj(0); return g;
  }
}
