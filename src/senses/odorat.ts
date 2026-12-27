import * as THREE from 'three';
import type { Journee } from '../types';
import type { Lieu } from '../engine/place';

// Les odeurs : des voiles qui montent, dérivent avec l'air et persistent. Couche 1 : invisible pour la vue humaine.

export class Odorat {
  groupe = new THREE.Group(); private voiles: { id: string; mat: THREE.ShaderMaterial; force: number; pos: THREE.Vector3 | null }[] = [];

  constructor(j: Journee, lieu: Lieu) {
    const [hw, hd] = lieu.demi;
    for (const o of j.odeurs) {
      const r = lieu.reperes.find((x) => x.type === o.source), pos = r ? r.pos.clone() : null, p: number[] = [], g: number[] = [];
      for (let i = 0; i < o.nombre; i++) {
        p.push(pos ? pos.x + (Math.random() - 0.5) * 0.25 : (Math.random() * 2 - 1) * hw * 1.1, pos ? 0.15 : -0.05, pos ? pos.z + (Math.random() - 0.5) * 0.25 : (Math.random() * 2 - 1) * hd * 1.1);
        g.push(Math.random(), Math.random(), Math.random());
      }
      // Des panneaux tournés vers l'œil, et non des points : un point disparaît net au bord de chaque face captée.
      const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
      geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
      geo.setAttribute('origine', new THREE.InstancedBufferAttribute(new Float32Array(p), 3)); geo.setAttribute('graine', new THREE.InstancedBufferAttribute(new Float32Array(g), 3));
      geo.instanceCount = o.nombre;
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3(...o.couleur) }, f: { value: o.force }, plume: { value: pos ? 1 : 0 }, vent: { value: new THREE.Vector3(-0.85, 0.1, 0.4) } },
        vertexShader: `attribute vec3 graine, origine; uniform float t,plume; uniform vec3 vent; varying float a; varying float tour; varying vec2 vUv;
          void main(){ float vie = fract(t*mix(.05,.045,plume)+graine.x); vec3 p = origine;
            vec3 w = vec3(sin(vie*7.+graine.y*6.3), sin(vie*4.+graine.z*6.), cos(vie*6.+graine.z*6.3));
            p += mix(vec3(0.,vie*.95,0.)+w*.12, vent*vie*3.3+vec3(0.,.3*sin(vie*2.),0.)+w*(.05+vie*.35), plume);
            a = sin(vie*3.1416); a*=a; tour = graine.y*6.3+t*.12;
            vec3 v = cameraPosition - p; float d = length(v); v /= max(d,.001); a *= smoothstep(.12,.6,d); vUv = uv;
            vec3 droite = normalize(cross(vec3(0.,1.,0.),v)+vec3(1e-4,0.,0.)), haut = cross(v,droite);
            float taille = min(mix(.3,.26,plume)+vie*.7, d*1.2);
            gl_Position = projectionMatrix*viewMatrix*vec4(p+(droite*position.x+haut*position.y)*taille,1.); }`,
        fragmentShader: `uniform vec3 c; uniform float f; varying float a; varying float tour; varying vec2 vUv;
          void main(){ vec2 q = vUv-.5; float s=sin(tour),k=cos(tour); q=mat2(k,-s,s,k)*q; q.y += sin(q.x*9.+tour)*.07;
            float v = exp(-q.x*q.x*15.-q.y*q.y*34.)*smoothstep(.5,.3,length(vUv-.5)); gl_FragColor = vec4(c*v*a*f*.13,1.); }`,
      });
      const pts = new THREE.Mesh(geo, mat); pts.frustumCulled = false; pts.layers.set(1); this.groupe.add(pts);
      this.voiles.push({ id: o.id, mat, force: o.force, pos });
    }
  }
  maj(dt: number, faim: number, lumiere: number) {
    for (const v of this.voiles) { v.mat.uniforms.t.value += dt; v.mat.uniforms.f.value = v.force * (v.pos ? 0.12 + faim : 1) * (0.25 + 0.75 * lumiere); }
  }
}
