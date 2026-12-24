import * as THREE from 'three';
import type { Corps, Pose, Vec3 } from '../types';

// Fabrique un animal à partir de volumes décrits dans body.json : surface lisse, squelette et poses.

const clamp = THREE.MathUtils.clamp;

function champ(c: Corps) {
  const v = c.volumes.map((o) => {
    const ba = [o.b[0] - o.a[0], o.b[1] - o.a[1], o.b[2] - o.a[2]];
    return { ...o, ba, l2: ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2 };
  });
  const dist = (i: number, x: number, y: number, z: number) => {
    const o = v[i];
    const px = x - o.a[0], py = y - o.a[1], pz = (z - o.a[2]) / o.sz;
    const t = clamp((px * o.ba[0] + py * o.ba[1] + pz * o.ba[2]) / o.l2, 0, 1);
    return Math.hypot(px - o.ba[0] * t, py - o.ba[1] * t, pz - o.ba[2] * t) - (o.ra + (o.rb - o.ra) * t);
  };
  const total = (x: number, y: number, z: number) => {
    let d = 1e3;
    for (let i = 0; i < v.length; i++) {
      const e = dist(i, x, y, z);
      const k = c.fusion, h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
  return { dist, total, n: v.length };
}

function surface(c: Corps, pas: number) {
  const { dist, total, n } = champ(c);
  const min = [-0.62, -0.02, -0.28], max = [0.86, 0.72, 0.28];
  const N = min.map((m, i) => Math.ceil((max[i] - m) / pas) + 1);
  const at = (i: number, j: number, k: number) => i + N[0] * (j + N[1] * k);
  const f = new Float32Array(N[0] * N[1] * N[2]);
  for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++)
    f[at(i, j, k)] = total(min[0] + i * pas, min[1] + j * pas, min[2] + k * pas);

  const idx = new Int32Array(f.length).fill(-1);
  const pos: number[] = [], tri: number[] = [];
  const coins = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const aretes = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
    const g = coins.map((q) => f[at(i + q[0], j + q[1], k + q[2])]);
    let s = 0; const p = [0, 0, 0];
    for (const [a, b] of aretes) if (g[a] < 0 !== g[b] < 0) {
      const t = g[a] / (g[a] - g[b]); s++;
      for (let q = 0; q < 3; q++) p[q] += coins[a][q] + (coins[b][q] - coins[a][q]) * t;
    }
    if (!s) continue;
    idx[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + p[0] / s) * pas, min[1] + (j + p[1] / s) * pas, min[2] + (k + p[2] / s) * pas);
  }
  const face = (a: number, b: number, c2: number, d: number, inv: boolean) => {
    if (a < 0 || b < 0 || c2 < 0 || d < 0) return;
    if (inv) tri.push(a, c2, b, a, d, c2); else tri.push(a, b, c2, a, c2, d);
  };
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
    const o = f[at(i, j, k)] < 0;
    if (o !== f[at(i + 1, j, k)] < 0) face(idx[at(i, j - 1, k - 1)], idx[at(i, j, k - 1)], idx[at(i, j, k)], idx[at(i, j - 1, k)], !o);
    if (o !== f[at(i, j + 1, k)] < 0) face(idx[at(i - 1, j, k - 1)], idx[at(i - 1, j, k)], idx[at(i, j, k)], idx[at(i, j, k - 1)], !o);
    if (o !== f[at(i, j, k + 1)] < 0) face(idx[at(i - 1, j - 1, k)], idx[at(i, j - 1, k)], idx[at(i, j, k)], idx[at(i - 1, j, k)], !o);
  }

  const nb = pos.length / 3, nor = new Float32Array(nb * 3);
  const si = new Uint16Array(nb * 4), sw = new Float32Array(nb * 4), col = new Float32Array(nb * 3);
  const osDe = c.volumes.map((o) => c.os.findIndex((b) => b.nom === o.os));
  const e = pas * 0.5, { peau, clair, chaud } = c.couleurs;
  for (let a = 0; a < nb; a++) {
    const x = pos[a * 3], y = pos[a * 3 + 1], z = pos[a * 3 + 2];
    const g = [total(x + e, y, z) - total(x - e, y, z), total(x, y + e, z) - total(x, y - e, z), total(x, y, z + e) - total(x, y, z - e)];
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    for (let q = 0; q < 3; q++) nor[a * 3 + q] = g[q] / l;
    const w = new Map<number, number>();
    for (let i = 0; i < n; i++) w.set(osDe[i], Math.max(w.get(osDe[i]) ?? 0, Math.exp(-Math.max(dist(i, x, y, z) + 0.01, 0) * 38)));
    const t = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), somme = t.reduce((q, p) => q + p[1], 0);
    t.forEach(([b, v], i) => { si[a * 4 + i] = b; sw[a * 4 + i] = v / somme; });
    const groin = THREE.MathUtils.smoothstep(x, 0.7, 0.78), dos = THREE.MathUtils.smoothstep(y, 0.42, 0.62) * (1 - THREE.MathUtils.smoothstep(x, 0.4, 0.55));
    for (let q = 0; q < 3; q++) col[a * 3 + q] = THREE.MathUtils.lerp(THREE.MathUtils.lerp(peau[q], clair[q], dos * 0.7), chaud[q], groin * 0.8);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(tri);
  return geo;
}

function oreille(c: Corps, cote: number) {
  const o = c.oreilles, U = 8, V = 6, pos: number[] = [], col: number[] = [], tri: number[] = [];
  const d = new THREE.Vector3(o.direction[0], o.direction[1], o.direction[2] * cote).normalize();
  const large = new THREE.Vector3(0, 0, cote).cross(d).normalize();
  const creux = new THREE.Vector3().crossVectors(d, large).multiplyScalar(cote);
  for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
    const t = v / V, s = (u / U) * 2 - 1;
    const w = o.largeur * Math.sqrt(Math.max(1 - t ** 2.2, 0)) * (0.75 + 0.5 * t * (1 - t) * 2);
    const p = new THREE.Vector3(o.base[0], o.base[1], o.base[2] * cote)
      .addScaledVector(d, t * o.longueur - 0.02).addScaledVector(large, s * w).addScaledVector(creux, (s * s - 0.4) * 0.028 * (1 - t * 0.5) + t * t * 0.03);
    pos.push(p.x, p.y, p.z);
    const k = 0.35 + 0.5 * t;
    for (let q = 0; q < 3; q++) col.push(THREE.MathUtils.lerp(c.couleurs.peau[q], c.couleurs.chaud[q], k));
  }
  for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) { const a = v * (U + 1) + u; tri.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(tri); g.computeVertexNormals();
  return g;
}

export function matierePeau(sale: Vec3, graine: number, options: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, ...options });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSale = { value: new THREE.Vector3(...sale) };
    s.uniforms.uGraine = { value: graine };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRepos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRepos = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRepos; uniform vec3 uSale; uniform float uGraine;
      float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q = vRepos + uGraine;
        float grand = n3(q*7.)*.6 + n3(q*17.)*.4, fin = n3(q*vec3(110.,230.,230.));
        diffuseColor.rgb *= .9 + .2*n3(q*4.);
        float bas = 1. - smoothstep(.02,.5,vRepos.y);
        float tache = smoothstep(.62 - bas*.5, .86 - bas*.35, grand + fin*.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, uSale, tache*.85);
        diffuseColor.rgb *= .88 + .2*fin;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hb = fin*.0005 + n3((vRepos+uGraine)*38.)*.0011; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          normal = normalize(abs(det)*normal - sign(det)*(dFdx(hb)*r1 + dFdy(hb)*r2)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float bord = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
        diffuseColor.rgb += vec3(.20,.15,.12)*bord*(1.-tache);`);
  };
  return m;
}

export interface Modele { pres: THREE.BufferGeometry; loin: THREE.BufferGeometry; oreilles: THREE.BufferGeometry[] }
export const creerModele = (c: Corps): Modele => ({ pres: surface(c, c.maille), loin: surface(c, c.mailleLoin), oreilles: [oreille(c, 1), oreille(c, -1)] });

const noir = new THREE.MeshStandardMaterial({ color: 0x120b08, roughness: 0.15 });
const brun = new THREE.MeshStandardMaterial({ color: 0x2a1512, roughness: 0.8 });

export class Animal {
  objet = new THREE.Group();
  private os: Record<string, THREE.Bone> = {};
  private oreillesPivot: THREE.Object3D[] = [];
  private melange: Record<string, number> = {};
  private base = new Map<string, THREE.Vector3>();
  pose = 'debout'; marche = 0; phase = Math.random() * 6; regard = 0; alerte = 0; macher = 0;

  constructor(private corps: Corps, modele: Modele, loin: boolean, graine: number) {
    const mat = matierePeau(corps.couleurs.sale, graine);
    const oreilleMat = matierePeau(corps.couleurs.sale, graine, { side: THREE.DoubleSide });
    const liste = corps.os.map((o) => {
      const b = new THREE.Bone(); const p = new THREE.Vector3(...o.pos);
      if (o.parent) { const q = corps.os.find((x) => x.nom === o.parent)!; p.sub(new THREE.Vector3(...q.pos)); this.os[o.parent].add(b); }
      b.position.copy(p); this.os[o.nom] = b; this.base.set(o.nom, p.clone());
      return b;
    });
    const mesh = new THREE.SkinnedMesh(loin ? modele.loin : modele.pres, mat);
    mesh.add(liste[0]); mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(liste));
    mesh.frustumCulled = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.35, 0), 1);
    mesh.castShadow = !loin; mesh.receiveShadow = true;
    this.objet.add(mesh);
    const attacher = (os: string, m: THREE.Object3D) => {
      const o = corps.os.find((x) => x.nom === os)!;
      m.position.sub(new THREE.Vector3(...o.pos)); this.os[os].add(m);
    };
    modele.oreilles.forEach((g, i) => {
      const cote = i ? -1 : 1, b = new THREE.Vector3(corps.oreilles.base[0], corps.oreilles.base[1], corps.oreilles.base[2] * cote);
      const pivot = new THREE.Group(), m = new THREE.Mesh(g, oreilleMat);
      m.position.copy(b).negate(); m.castShadow = !loin; pivot.position.copy(b); pivot.add(m);
      attacher(corps.oreilles.os, pivot); this.oreillesPivot.push(pivot);
    });
    for (const s of [1, -1]) {
      const oeil = new THREE.Mesh(new THREE.SphereGeometry(corps.yeux.r, 10, 8), noir);
      oeil.position.set(corps.yeux.pos[0], corps.yeux.pos[1], corps.yeux.pos[2] * s); attacher(corps.yeux.os, oeil);
      if (!loin) {
        const n = new THREE.Mesh(new THREE.SphereGeometry(corps.narines.r, 8, 6), brun);
        n.scale.set(0.4, 1.25, 0.8);
        n.position.set(corps.narines.pos[0], corps.narines.pos[1], corps.narines.pos[2] * s); attacher(corps.narines.os, n);
      }
    }
    const a = new THREE.Vector3(...corps.queue.a), b = new THREE.Vector3(...corps.queue.b);
    const queue = new THREE.Mesh(new THREE.CapsuleGeometry(corps.queue.r, a.distanceTo(b), 4, 8), new THREE.MeshStandardMaterial({ color: new THREE.Color(...corps.couleurs.chaud), roughness: 0.8 }));
    queue.position.copy(a).add(b).multiplyScalar(0.5);
    queue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    attacher(corps.queue.os, queue);
    for (const k of Object.keys(corps.poses)) this.melange[k] = k === 'debout' ? 1 : 0;
  }

  poser(p: string) { this.pose = p; for (const k in this.melange) this.melange[k] = k === p ? 1 : 0; }

  maj(dt: number, t: number) {
    let somme = 0;
    for (const k in this.melange) {
      this.melange[k] = THREE.MathUtils.damp(this.melange[k], k === this.pose ? 1 : 0, 2.6, dt); somme += this.melange[k];
    }
    let y = 0, r = 0; const rot: Record<string, Vec3> = {};
    for (const n in this.os) rot[n] = [0, 0, 0];
    for (const k in this.melange) {
      const w = this.melange[k] / somme, p: Pose = this.corps.poses[k];
      y += p.y * w; r += p.roulis * w;
      for (const n in p.os) for (let q = 0; q < 3; q++) rot[n][q] += p.os[n][q] * w;
    }
    const debout = (this.melange.debout + (this.melange.groinAuSol ?? 0)) / somme;
    this.phase += dt * 7.5 * this.marche;
    const s = this.phase, m = this.marche * debout * 0.42;
    const pas = (n: string, d: number) => { rot[n][2] += Math.sin(s + d) * m; rot[`${n}2`][2] -= Math.max(0, Math.cos(s + d)) * m * 1.1; };
    pas('avG', 0); pas('arD', 0.6); pas('avD', Math.PI); pas('arG', Math.PI + 0.6);
    const souffle = Math.sin(t * 1.9 + this.objet.id);
    rot.cou[1] += this.regard * 0.5; rot.tete[1] += this.regard * 0.5;
    rot.tete[2] += Math.sin(t * 9) * 0.05 * this.macher + souffle * 0.012;
    for (const n in this.os) this.os[n].rotation.set(rot[n][0], rot[n][1], rot[n][2]);
    const tr = this.os.tronc; tr.rotation.x += r;
    tr.position.copy(this.base.get('tronc')!); tr.position.y += y + Math.abs(Math.sin(s)) * m * 0.02;
    tr.scale.set(1, 1 + souffle * 0.008, 1 + souffle * 0.014);
    this.oreillesPivot.forEach((o, i) => { o.rotation.set((i ? 1 : -1) * (0.35 - 0.35 * this.alerte), 0, -0.45 + 0.5 * this.alerte + Math.sin(t * 0.7 + i + this.objet.id) * 0.06); });
  }
}
