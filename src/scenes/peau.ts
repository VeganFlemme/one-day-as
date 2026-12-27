import * as THREE from 'three';

// « echelle » : mètres par unité du fichier (les positions compressées vont de -1 à 1).
// Peau et soies. Les masques peints dans Blender : rouge = peau rose (mamelle, groin), vert = saleté, bleu = présence de soies.

export function matierePeau(source: THREE.MeshStandardMaterial, o: { rose?: number; sale?: number; graine?: number; echelle?: number; clair?: number } = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    map: source.map, normalMap: source.normalMap, roughness: 0.62, metalness: 0, normalScale: new THREE.Vector2(1.15, 1.15),
    color: new THREE.Color(1, 1, 1).multiplyScalar(o.clair ?? 1), sheen: 0.55, sheenRoughness: 0.45, sheenColor: new THREE.Color(1, 0.72, 0.58), side: THREE.FrontSide,
  });
  const u = { uRose: { value: o.rose ?? 1 }, uSale: { value: o.sale ?? 1 }, uGraine: { value: o.graine ?? 0 }, uEchelle: { value: o.echelle ?? 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 masques; varying vec4 vMasques; varying vec3 vRepos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMasques = masques; vRepos = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vMasques; varying vec3 vRepos; uniform float uRose, uSale, uGraine, uEchelle;
      float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q = vRepos*uEchelle + uGraine;
        float grand = n3(q*9.)*.6 + n3(q*23.)*.4, fin = n3(q*140.);
        diffuseColor.rgb *= .86 + .28*grand;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.16,.74,.72), clamp(vMasques.r*uRose,0.,1.));
        float boue = smoothstep(.42,.72, vMasques.g*uSale*.75 + grand*.42 + fin*.1);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13,.085,.05)*(.7+.6*fin), boue*.72);
        float corne = smoothstep(.78,1.,1.-vMasques.b)*(1.-smoothstep(.04,.16,vMasques.r)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2,.13,.085)*(.6+.8*n3(q*vec3(60.,60.,190.))), corne*.85);
        float oeil = smoothstep(.4,.1,vMasques.a); diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv).rgb*.55, oeil);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .42, vMasques.r*.7); roughnessFactor = mix(clamp(roughnessFactor + (fin-.5)*.22, .2, 1.), .13, oeil);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hb = fin*.00028 + n3(q*320.)*.00012; hb *= 1.-oeil; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1);
          normal = normalize(abs(dt)*normal - sign(dt)*(dFdx(hb)*r1 + dFdy(hb)*r2)); }`)
      // La lumière traverse un peu la peau : l'ombre tire vers le rouge au lieu de devenir grise.
      .replace('#include <opaque_fragment>', `
        float lu = dot(outgoingLight, vec3(.3,.6,.1));
        outgoingLight += diffuseColor.rgb*vec3(.9,.16,.07)*smoothstep(.0,.05,lu)*(1.-smoothstep(.05,.4,lu))*.06;
        if(oeil>.01){ vec3 re = reflect(-normalize(vViewPosition), normalize(vNormal)), L1 = normalize((viewMatrix*vec4(.45,.62,.1,0.)).xyz), L2 = normalize((viewMatrix*vec4(-.5,.7,.5,0.)).xyz);
          outgoingLight += oeil*(vec3(1.3,.95,.65)*smoothstep(.985,.996,dot(re,L1)) + vec3(.05,.065,.085)*smoothstep(.8,.99,dot(re,L2))); }
        #include <opaque_fragment>`);
  };
  return m;
}

/** Des soies fines, une par triangle, posées au hasard sur la peau et liées aux mêmes os. */
export function soies(maille: THREE.SkinnedMesh, nombre: number, long: number, large: number, couleur: THREE.ColorRepresentation, ech = 1) {
  const g = maille.geometry, P = g.attributes.position, N = g.attributes.normal, M = g.attributes.masques, I = g.index!, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const n = I.count / 3, cumul = new Float32Array(n);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3(); let somme = 0;
  const alea = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  for (let i = 0; i < n; i++) {
    a.fromBufferAttribute(P, I.getX(i * 3)); b.fromBufferAttribute(P, I.getX(i * 3 + 1)); c.fromBufferAttribute(P, I.getX(i * 3 + 2));
    somme += b.sub(a).cross(c.sub(a)).length() * (M ? Math.max(M.getZ(I.getX(i * 3)) - 0.12, 0) : 1); cumul[i] = somme;
  }
  const pos = new Float32Array(nombre * 9), nor = new Float32Array(nombre * 9), si = new Uint16Array(nombre * 12), sw = new Float32Array(nombre * 12), col = new Float32Array(nombre * 9);
  const no = new THREE.Vector3(), dir = new THREE.Vector3(), lat = new THREE.Vector3();
  for (let k = 0; k < nombre; k++) {
    const x = alea() * somme; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cumul[m] < x) lo = m + 1; else hi = m; }
    const i0 = I.getX(lo * 3), i1 = I.getX(lo * 3 + 1), i2 = I.getX(lo * 3 + 2); let u = alea(), v = alea(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1).sub(a); c.fromBufferAttribute(P, i2).sub(a); a.addScaledVector(b, u).addScaledVector(c, v);
    no.fromBufferAttribute(N, i0).normalize();
    dir.set((alea() - 0.5) * 0.7, -0.25 + (alea() - 0.5) * 0.5, -1).addScaledVector(no, -no.dot(dir)).normalize().addScaledVector(no, 0.16 + alea() * 0.34).normalize();
    lat.crossVectors(dir, no).normalize(); const l = (long * (0.45 + alea() * 0.75)) / ech, w = large / ech;
    for (let q = 0; q < 3; q++) {
      t.copy(a); if (q === 0) t.addScaledVector(lat, w); else if (q === 1) t.addScaledVector(lat, -w); else t.addScaledVector(dir, l).addScaledVector(no, -l * 0.12);
      t.toArray(pos, k * 9 + q * 3); t.copy(dir).multiplyScalar(0.2).add(no).normalize().toArray(nor, k * 9 + q * 3);
      const cl = 0.8 + alea() * 0.2, r = q === 2 ? [1, 0.93, 0.82] : [0.95, 0.72, 0.6]; for (let z = 0; z < 3; z++) col[k * 9 + q * 3 + z] = r[z] * cl; // racine couleur de peau, pointe claire
      for (let z = 0; z < 4; z++) { si[k * 12 + q * 4 + z] = SI.getComponent(i0, z); sw[k * 12 + q * 4 + z] = SW.getComponent(i0, z); }
    }
  }
  const h = new THREE.BufferGeometry();
  h.setAttribute('position', new THREE.BufferAttribute(pos, 3)); h.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); h.setAttribute('color', new THREE.BufferAttribute(col, 3));
  h.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); h.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const mat = new THREE.MeshStandardMaterial({ color: couleur, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  // Une soie prend la lumière comme la peau qui la porte, quel que soit le côté vu.
  mat.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  const s = new THREE.SkinnedMesh(h, mat);
  s.position.copy(maille.position); s.quaternion.copy(maille.quaternion); s.scale.copy(maille.scale);
  s.bind(maille.skeleton, maille.bindMatrix); s.frustumCulled = false; s.receiveShadow = true; s.userData.soies = true; maille.parent!.add(s);
  return s;
}
