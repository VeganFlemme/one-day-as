import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Decor } from '../engine/chapitre';

// Boîte à outils des décors : matières qui ne font pas plastique, corps arrondis, foules, humains vus d'en bas.
// Échelle : tout est construit pour un œil d'animal ; 1 unité vaut ce que la scène décide (voir docs/MODELE_CHAPITRE.md).

const V = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2]);
const BRUIT = `float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

/** Matière vivante : taches larges, grain fin et relief calculés, sans image. `second` : couleur des taches ; `grain` : taches par unité ; `relief` : 0 à 1. */
export function matiere(couleur: THREE.ColorRepresentation, o: { second?: THREE.ColorRepresentation; part?: number; grain?: number; etire?: [number, number, number]; relief?: number; rugosite?: number; metal?: number; lueur?: THREE.ColorRepresentation; opacite?: number; deuxFaces?: boolean } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: couleur, roughness: o.rugosite ?? 0.7, metalness: o.metal ?? 0, emissive: o.lueur ?? 0, side: o.deuxFaces ? THREE.DoubleSide : THREE.FrontSide, transparent: o.opacite !== undefined, opacity: o.opacite ?? 1 }), e = o.etire ?? [1, 1, 1], g = o.grain ?? 6;
  const u = { b2: { value: new THREE.Color(o.second ?? couleur) }, part: { value: o.part ?? 0.5 }, grain: { value: new THREE.Vector3(g * e[0], g * e[1], g * e[2]) }, relief: { value: o.relief ?? 0.4 } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc=position;\n#ifdef USE_INSTANCING\nvLoc+=instanceMatrix[3].xyz*.37;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLoc; uniform vec3 b2,grain; uniform float part,relief; ${BRUIT}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 qb=vLoc*grain; float gb=n3(qb)*.65+n3(qb*2.7)*.35, fb=n3(qb*11.); diffuseColor.rgb=mix(diffuseColor.rgb,b2,smoothstep(1.-part-.18,1.-part+.18,gb)); diffuseColor.rgb*=.8+.4*fb;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(fb-.5)*.3,.08,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float hb=(gb*.5+fb*.12)*relief*.02/max(grain.x*.16,.2); vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx); float dt=dot(dx,r1); normal=normalize(abs(dt)*normal-sign(dt)*(dFdx(hb)*r1+dFdy(hb)*r2)); }'); };
  return m;
}
export const tube = (r: number, ...p: number[][]) => p.length === 2 ? new THREE.TubeGeometry(new THREE.LineCurve3(V(p[0]), V(p[1])), 1, r, 10) : new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(V)), p.length * 6, r, 10);
/** Un seul maillage à partir de plusieurs formes : beaucoup plus léger. */
export const fondre = (...g: THREE.BufferGeometry[]) => mergeGeometries(g.map((k) => { const x = k.index ? k.toNonIndexed() : k; for (const a of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(a)) x.deleteAttribute(a); return x; }));
/** Corps arrondi le long de +z : sections [z, demi-largeur, demi-hauteur, hauteur du centre], de la queue au nez. Donne un corps de poisson, de vache, de rat, de baleine. */
export function corps(sections: [number, number, number, number?][], tours = 28, finesse = 6) {
  const c = (k: number) => new THREE.CatmullRomCurve3(sections.map((s) => new THREE.Vector3(s[0], s[k] ?? 0, 0))), A = c(1), B = c(2), Y = c(3), n = (sections.length - 1) * finesse, P: number[] = [], U: number[] = [], I: number[] = [];
  for (let i = 0; i <= n; i++) { const u = i / n, a = A.getPoint(u), b = B.getPoint(u), y = Y.getPoint(u).y; for (let j = 0; j <= tours; j++) { const t = (j / tours) * Math.PI * 2; P.push(Math.cos(t) * Math.max(0, a.y), y + Math.sin(t) * Math.max(0, b.y), a.x); U.push(j / tours, u); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < tours; j++) { const k = i * (tours + 1) + j; I.push(k, k + 1, k + tours + 1, k + 1, k + tours + 2, k + tours + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= n; i++) { const a = i * (tours + 1), b = a + tours, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } return g;
}
/** Déforme une forme avec un bruit doux : roche, fumier, pétale, chair. */
export function bossuer(g: THREE.BufferGeometry, force: number, frequence: number) { const P = g.attributes.position, h = (x: number, y: number, z: number) => Math.sin(x * 1.7 + y * 2.3) * Math.sin(y * 1.9 - z * 1.3) + 0.5 * Math.sin(z * 3.7 + x * 2.9) * Math.sin(y * 4.1 + 1); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = frequence; P.setXYZ(i, x + force * h(x * f, y * f, z * f), y + force * h(y * f + 5, z * f, x * f), z + force * h(z * f + 9, x * f, y * f)); } g.computeVertexNormals(); return g; }
/** Une foule : un seul dessin pour des centaines de corps. `poser(i, o, t)` place chacun, à chaque image si l'on appelle `maj(t)`. */
export class Foule extends THREE.InstancedMesh {
  private o = new THREE.Object3D();
  constructor(g: THREE.BufferGeometry, m: THREE.Material, n: number, private poser: (i: number, o: THREE.Object3D, t: number) => void) { super(g, m, n); this.frustumCulled = false; this.maj(0); }
  maj(t: number) { for (let i = 0; i < this.count; i++) { this.o.position.set(0, 0, 0); this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(1); this.poser(i, this.o, t); this.o.updateMatrix(); this.setMatrixAt(i, this.o.matrix); } this.instanceMatrix.needsUpdate = true; }
}
/** Une paire de jambes et de bottes, de `h` unités de haut, tournée vers +z. `pas(phase)` les fait marcher. */
export function jambes(h: number, bottes: THREE.ColorRepresentation = 0x20302a, pantalon: THREE.ColorRepresentation = 0x2c3850) {
  const g = new THREE.Group(), k = h / 1.0, mb = matiere(bottes, { rugosite: 0.35, second: 0x3a2c1c, part: 0.25, grain: 9 / k }), mp = matiere(pantalon, { rugosite: 0.95, grain: 14 / k }), L: THREE.Group[] = [];
  for (const c of [-1, 1]) { const j = new THREE.Group(), pied = new THREE.Group(); const tige = corps([[-0.02, 0.055, 0.06], [0.1, 0.058, 0.064], [0.24, 0.068, 0.075], [0.36, 0.075, 0.08]].map((s) => s.map((x) => x * k) as [number, number, number])).rotateX(-Math.PI / 2), bout = corps([[-0.09, 0.02, 0.03, 0.045], [-0.06, 0.05, 0.05, 0.05], [0.05, 0.05, 0.05, 0.05], [0.15, 0.056, 0.04, 0.042], [0.21, 0.04, 0.03, 0.034], [0.23, 0.005, 0.006, 0.03]].map((s) => s.map((x) => x * k) as [number, number, number, number]));
    const semelle = new THREE.BoxGeometry(0.1 * k, 0.018 * k, 0.3 * k).translate(0, 0.006 * k, 0.065 * k), b = new THREE.Mesh(fondre(tige, bout, semelle), mb), p = new THREE.Mesh(corps([[0.33, 0.07, 0.075], [0.45, 0.075, 0.085], [0.7, 0.085, 0.1], [1, 0.1, 0.12]].map((s) => s.map((x) => x * k) as [number, number, number])).rotateX(-Math.PI / 2), mp); pied.add(b, p); pied.position.y = -h; j.add(pied); j.position.set(c * 0.115 * k, h, 0); for (const x of [b, p]) x.castShadow = x.receiveShadow = true; g.add(j); L.push(j); }
  return { g, pas(phase: number, ampleur = 0.4) { L[0].rotation.x = Math.sin(phase) * ampleur; L[1].rotation.x = -Math.sin(phase) * ampleur; } };
}
/** Une main gantée ou nue, paume vers -y, doigts vers +z, longue de `l` unités. `fermer(0..1)` replie les doigts. */
export function main(l: number, couleur: THREE.ColorRepresentation = 0xdfe6ea, rugosite = 0.4) {
  const g = new THREE.Group(), k = l / 0.19, m = matiere(couleur, { rugosite, grain: 30 / k, relief: 0.6 }), doigts: THREE.Group[][] = [], add = (geo: THREE.BufferGeometry, ou: THREE.Object3D) => { const x = new THREE.Mesh(geo, m); x.castShadow = x.receiveShadow = true; ou.add(x); return x; };
  add(corps([[-0.3, 0.05, 0.045], [-0.12, 0.036, 0.03], [-0.02, 0.03, 0.022], [0.03, 0.042, 0.02], [0.08, 0.044, 0.016], [0.1, 0.03, 0.01]].map((s) => s.map((x) => x * k) as [number, number, number])), g);
  const doigt = (x: number, z: number, lg: number, r: number, angle: number) => { const P: THREE.Group[] = []; let ou: THREE.Object3D = g; for (let i = 0; i < 3; i++) { const j = new THREE.Group(), d = lg * [0.45, 0.32, 0.23][i], rr = r * [1, 0.92, 0.82][i]; if (i === 0) { j.position.set(x * k, 0, z * k); j.rotation.y = angle; } else j.position.z = P[i - 1].userData.d; j.userData.d = d * k; add(new THREE.CapsuleGeometry(rr * k, d * k, 5, 12).rotateX(Math.PI / 2).translate(0, 0, (d * k) / 2), j); ou.add(j); P.push(j); ou = j; } doigts.push(P); };
  doigt(-0.031, 0.085, 0.072, 0.0095, -0.12); doigt(-0.011, 0.094, 0.082, 0.01, -0.03); doigt(0.01, 0.092, 0.077, 0.0098, 0.05); doigt(0.03, 0.082, 0.06, 0.0085, 0.16); doigt(-0.036, 0.02, 0.062, 0.012, -0.85);
  return { g, fermer(f: number) { doigts.forEach((P, i) => P.forEach((j, n) => { j.rotation.x = f * (i === 4 ? 0.45 : [0.7, 0.95, 0.6][n]); })); } };
}
/** Poussières, plancton, neige marine : des points qui dérivent dans une boîte centrée sur `centre`. */
export function particules(n: number, boite: [number, number, number], taille: number, couleur: THREE.ColorRepresentation, vitesse = 0.05) {
  const p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, h: { value: 800 }, b: { value: V(boite) }, o: { value: new THREE.Vector3() }, c: { value: new THREE.Color(couleur) }, s: { value: taille }, v: { value: vitesse } },
    vertexShader: 'uniform float t,h,s,v; uniform vec3 b,o; varying float a; void main(){ float k=position.x*40.+position.y*23.; vec3 q=position*b+vec3(sin(t*.3+k),sin(t*.23+k*1.3)-.6*t,cos(t*.27+k*.7))*v; q=mod(q-o+b*.5,b)-b*.5+o; vec4 w=modelViewMatrix*vec4(q,1.); float d=-w.z; a=smoothstep(.03,.12,d)*(.3+.7*fract(k)); gl_PointSize=clamp(h*s/max(d,.02),1.,h*.05); gl_Position=projectionMatrix*w; }',
    fragmentShader: 'varying float a; uniform vec3 c; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(c*a*smoothstep(.5,.08,r),1.); }' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return { pts, maj(t: number, centre: THREE.Vector3) { m.uniforms.t.value = t; m.uniforms.o.value.copy(centre); }, ecran(h: number) { m.uniforms.h.value = h; } };
}
/** Lampe avec ombre, la seule d'une scène. */
export function lampe(couleur: THREE.ColorRepresentation, force: number, de: number[], vers: number[], angle = 0.8, portee = 0, flou = 0.7) { const l = new THREE.SpotLight(couleur, force, portee, angle, flou, 1.4); l.position.copy(V(de)); l.target.position.copy(V(vers)); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.01; l.shadow.camera.near = 0.1; const g = new THREE.Group(); g.add(l, l.target); return Object.assign(g, { lampe: l }); }
/** Hasard toujours identique : le même décor à chaque visite. */
export const hasard = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Décor simple : une scène, une brume, et ce que l'écran a besoin de savoir. */
export class Plateau implements Decor {
  scene = new THREE.Scene(); private aEcran: ((h: number) => void)[] = [];
  constructor(fond: THREE.ColorRepresentation, densite = 0) { this.scene.background = new THREE.Color(fond); if (densite) this.scene.fog = new THREE.FogExp2(fond, densite); }
  ajouter<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0) { o.position.set(x, y, z); this.scene.add(o); return o; }
  forme(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return this.ajouter(o, x, y, z); }
  poussiere(p: ReturnType<typeof particules>) { this.aEcran.push(p.ecran); this.scene.add(p.pts); return p; }
  hauteurEcran(h: number) { for (const f of this.aEcran) f(h); }
}
/** Un poisson, tête vers +z, long de `l`. Une seule forme avec couleurs aux sommets : dos sombre, ventre clair. */
export function poisson(l: number, dos: THREE.ColorRepresentation, flanc: THREE.ColorRepresentation, ventre: THREE.ColorRepresentation, haut = 1, finesse = 4) {
  const k = l, c = corps(([[-0.42, 0.006, 0.022], [-0.34, 0.012, 0.03], [-0.18, 0.035, 0.062], [0, 0.055, 0.092], [0.2, 0.055, 0.092], [0.34, 0.045, 0.07], [0.44, 0.028, 0.038], [0.49, 0.004, 0.006]] as [number, number, number][]).map(([z, x, y]) => [z * k, x * k, y * k * haut]), 16, finesse), nag = (p: number[]) => { const g = new THREE.BufferGeometry(); const t: number[] = []; for (let i = 0; i < p.length; i += 9) t.push(...p.slice(i, i + 9), ...p.slice(i, i + 3), ...p.slice(i + 6, i + 9), ...p.slice(i + 3, i + 6)); g.setAttribute('position', new THREE.Float32BufferAttribute(t.map((x) => x * k), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((t.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); return g; };
  const h = haut, g = fondre(c, nag([0, 0.02, -0.41, 0, 0.12, -0.54, 0, 0, -0.48, 0, -0.02, -0.41, 0, 0, -0.48, 0, -0.12, -0.54, 0, 0.02, -0.41, 0, 0, -0.48, 0, -0.02, -0.41, 0, 0.085 * h, 0.1, 0, 0.15 * h, 0, 0, 0.08 * h, -0.05, 0, -0.06 * h, -0.17, 0, -0.12 * h, -0.27, 0, -0.045 * h, -0.27, 0, 0.055 * h, -0.2, 0, 0.09 * h, -0.27, 0, 0.045 * h, -0.27, 0.05, -0.04, 0.26, 0.12, -0.08, 0.14, 0.05, -0.06, 0.19, -0.05, -0.04, 0.26, -0.05, -0.06, 0.19, -0.12, -0.08, 0.14])), P = g.attributes.position, a = new THREE.Color(dos), b = new THREE.Color(flanc), d = new THREE.Color(ventre), C: number[] = [], q = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / (0.09 * k * h), z = P.getZ(i) / k; q.copy(b).lerp(a, THREE.MathUtils.smoothstep(y, 0.05, 0.55)).lerp(d, THREE.MathUtils.smoothstep(-y, 0.1, 0.6)); if (Math.hypot(z - 0.415, (y - 0.12) * 0.09) < 0.013 && Math.abs(P.getX(i)) > 0.02 * k) q.setRGB(0.01, 0.01, 0.01); C.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
/** Matière de poisson : la queue ondule toute seule, chaque corps à son rythme. `maj` par le temps. */
export function nageuse(o: { metal?: number; rugosite?: number; amplitude?: number; vitesse?: number; axe?: 'x' | 'y'; longueur?: number } = {}) {
  const u = { t: { value: 0 }, amp: { value: o.amplitude ?? 0.06 }, vn: { value: o.vitesse ?? 9 }, lg: { value: o.longueur ?? 0.5 } }, m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: o.metal ?? 0.35, roughness: o.rugosite ?? 0.35 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float t,amp,vn,lg;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float ph=0.; \n#ifdef USE_INSTANCING\nph=instanceMatrix[3].x*3.+instanceMatrix[3].y*7.+float(gl_InstanceID)*1.7;\n#endif\nfloat q=clamp(.35-position.z/lg,0.,1.6); transformed.${o.axe ?? 'x'}+=sin(t*vn+ph+position.z*5./lg)*amp*q*q; }`); }; return { m, maj(t: number) { u.t.value = t; } };
}
/** La surface de l'eau vue d'en dessous, et ses rayons. `maj(t)`. */
export function surface(taille: number, clair: THREE.ColorRepresentation, sombre: THREE.ColorRepresentation) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, a: { value: new THREE.Color(clair) }, b: { value: new THREE.Color(sombre) }, k: { value: 1 }, l: { value: taille } }, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: '/* au loin, elle se fond dans l’eau */ varying vec2 p; uniform float t,k,l; uniform vec3 a,b; float w(vec2 q){ float s=0.; for(int i=0;i<4;i++){ float f=float(i); q=mat2(.8,.6,-.6,.8)*q*1.45+vec2(t*.13,-t*.09)*(1.+f*.3); s+=abs(sin(q.x+sin(q.y*1.3+t*.4)))*pow(.62,f);} return s; } void main(){ float r=length(p)/l*2.; float c=pow(clamp(1.6-w(p*1.6)*.75,0.,1.),2.2); vec3 q=mix(b,a,exp(-r*r*5.)*.75)+a*c*exp(-r*r*14.)*.8; gl_FragColor=vec4(q*k,smoothstep(.75,.12,r)); }' });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(taille, taille).rotateX(Math.PI / 2), m); o.userData.invisible = true; return { o, maj(t: number, k = 1) { m.uniforms.t.value = t; m.uniforms.k.value = k; } };
}
