import * as THREE from 'three';

// Les autres sens, dessinés par-dessus la vue. Le code est le même pour toutes les espèces :
// son = ondes qui partent de leur source ; odeur = brume colorée qui dérive ; toucher = lueur tout près de la peau.

const NB = 10;
export class Sens {
  matiere: THREE.ShaderMaterial; scene = new THREE.Scene(); private brume: THREE.Points; private i = 0; private anneaux: { m: THREE.Mesh; age: number; force: number }[] = []; private ages = new Float32Array(NB).fill(99);
  /** Vitesse des ondes à l'écran, en mètres par seconde. Ralentie pour être vue : le vrai son va 200 fois plus vite. */
  vitesse = 1.5;

  constructor(nombre: number) {
    this.matiere = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { src: { value: Array.from({ length: NB }, () => new THREE.Vector4(0, 0, 0, 99)) }, col: { value: Array.from({ length: NB }, () => new THREE.Vector4()) }, nez: { value: new THREE.Vector3() }, vit: { value: this.vitesse }, toucher: { value: 1 }, points: { value: 0 }, portee: { value: 1.7 } },
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        varying vec3 vM,vN;
        void main(){
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          #include <project_vertex>
          vec4 pm=vec4(transformed,1.);
          #ifdef USE_INSTANCING
          pm=instanceMatrix*pm;
          #endif
          vM=(modelMatrix*pm).xyz; vN=mat3(modelMatrix)*objectNormal; }`,
      fragmentShader: `varying vec3 vM,vN; uniform vec4 src[${NB}],col[${NB}]; uniform vec3 nez; uniform float vit,toucher,points,portee;
        float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){
          vec3 n=normalize(vN), v=normalize(cameraPosition-vM); float bord=pow(1.-min(abs(dot(n,v)),1.),1.8), forme=.1+1.1*bord; vec3 c=vec3(0.);
          float grain=.55+.9*n3(vM*150.);
          for(int i=0;i<${NB};i++){ float age=src[i].w; if(age>6.) continue; float d=distance(vM,src[i].xyz), r=age*vit, q=r-d;
            float e=1.5/vit, z=q*e; float onde=exp(-z*z*1400.)+.45*exp(-pow(z-.09,2.)*2600.), sillage=step(0.,q)*exp(-z*1.35)*.8*forme*grain;
            c+=col[i].rgb*col[i].w*(onde*1.5*(.4+.6*forme)+sillage)*exp(-age*.5)/(1.+d/portee); }
          if(points>0.){ vec3 g=floor(vM*70.), q=fract(vM*70.)-.5; float pt=step(.45,h3(g+3.7))*smoothstep(.5,.12,length(q)); c*=mix(1.,pt*4.5,points); }
          float pres=distance(vM,nez);
          c+=vec3(1.,.55,.3)*toucher*smoothstep(.13,.02,pres)*(.03+.3*bord)*(.6+.4*grain);
          gl_FragColor=vec4(c,1.); }` });
    const g = new THREE.BufferGeometry(), a = new Float32Array(nombre * 3); for (let i = 0; i < nombre; i++) { a[i * 3] = Math.random(); a[i * 3 + 1] = Math.random(); a[i * 3 + 2] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99);
    this.brume = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { chemin: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, t: { value: 0 }, h: { value: 800 }, force: { value: 0 }, teinte: { value: new THREE.Color(1, 0.34, 0.42) } },
      vertexShader: `uniform vec3 chemin[6]; uniform float t,h; varying float a; varying vec2 g;
        void main(){ float s=fract(position.x+t*.022*(.7+.6*position.y)), k=s*5.; int i=int(min(floor(k),4.)); float f=k-float(i); vec3 p0=chemin[i],p1=chemin[i+1]; vec3 pm=i>0?chemin[i-1]:p0, pn=i<4?chemin[i+2]:p1;
          vec3 p=.5*((2.*p0)+(-pm+p1)*f+(2.*pm-5.*p0+4.*p1-pn)*f*f+(-pm+3.*p0-3.*p1+pn)*f*f*f);
          float w=position.z*6.283+t*.5; p+=vec3(sin(w+k),.6*sin(w*1.3+1.),cos(w))*(.02+.06*s); p.y=max(p.y,.03);
          vec4 m=modelViewMatrix*vec4(p,1.); float d=-m.z; a=smoothstep(0.,.06,s)*smoothstep(1.,.75,s)*(1.-.55*s)*smoothstep(.08,.34,d)*(.35+.65*position.y); g=vec2(position.z*6.28,position.y);
          gl_PointSize=min(h*(.035+.06*position.y)*(.7+s)/max(d,.16),h*.3); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying float a; varying vec2 g; uniform float force; uniform vec3 teinte; void main(){ vec2 p=gl_PointCoord*2.-1.; float c=cos(g.x),s=sin(g.x); p=mat2(c,-s,s,c)*p; p.y*=1.5+g.y*.8; float r=dot(p,p); if(r>1.) discard; float f=pow(1.-r,2.2)*(.75+.25*sin(p.x*5.+g.x)); gl_FragColor=vec4(teinte*f*a*force*.55,1.); }` }));
    this.brume.frustumCulled = false; this.scene.add(this.brume);
    for (let i = 0; i < 5; i++) { // les mêmes ondes, toujours visibles : des cercles qui s'élargissent autour de la source
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, k: { value: 0 } },
        vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 p; uniform vec3 c; uniform float k; void main(){ float r=length(p), a=0.; for(int i=0;i<3;i++){ float q=r-(.94-float(i)*.2); a+=exp(-q*q*900.)*(1.-float(i)*.3); } gl_FragColor=vec4(c*a*k,1.); }' })); m.visible = false; m.frustumCulled = false; this.scene.add(m); this.anneaux.push({ m, age: 9, force: 0 });
    }
  }

  /** Une onde part d'ici. */
  onde(p: THREE.Vector3, couleur: THREE.ColorRepresentation, force = 1) {
    const c = new THREE.Color(couleur); this.ages[this.i] = 0; this.matiere.uniforms.src.value[this.i].set(p.x, p.y, p.z, 0); this.matiere.uniforms.col.value[this.i].set(c.r, c.g, c.b, force); this.i = (this.i + 1) % NB;
    const a = this.anneaux.reduce((x, y) => (y.age > x.age ? y : x)); a.age = 0; a.force = force; a.m.position.copy(p); (a.m.material as THREE.ShaderMaterial).uniforms.c.value.copy(c); a.m.visible = true;
  }
  /** L'odeur dérive de la source (premier point) vers l'animal : on la remonte. */
  odeur(points: THREE.Vector3[], force: number) { const u = (this.brume.material as THREE.ShaderMaterial).uniforms; points.forEach((p, i) => i < 6 && u.chemin.value[i].copy(p)); u.force.value = force; }
  teinteOdeur(c: THREE.ColorRepresentation) { (this.brume.material as THREE.ShaderMaterial).uniforms.teinte.value.set(c); }
  /** Écholocalisation : l'onde ne laisse que des points de lumière sur les formes (0 : traits, 1 : points). `portee` : distance où l'écho s'affaiblit de moitié environ. */
  echo(points: number, portee = 1.7) { this.matiere.uniforms.points.value = points; this.matiere.uniforms.portee.value = portee; }
  allure(v: number) { this.vitesse = v; this.matiere.uniforms.vit.value = v; }
  get forceOdeur() { return (this.brume.material as THREE.ShaderMaterial).uniforms.force.value as number; }
  set forceOdeur(f: number) { (this.brume.material as THREE.ShaderMaterial).uniforms.force.value = f; }
  hauteurEcran(h: number) { (this.brume.material as THREE.ShaderMaterial).uniforms.h.value = h; }
  /** `cercles` : visibilité des cercles, à baisser quand les ondes se voient déjà sur les formes. */
  maj(dt: number, nez: THREE.Vector3, camera: THREE.Camera, cercles = 1) {
    for (const a of this.anneaux) { a.age += dt; const u = a.age / 1.5; a.m.visible = u < 1; if (!a.m.visible) continue; const d = camera.position.distanceTo(a.m.position); a.m.quaternion.copy(camera.quaternion); a.m.scale.setScalar(d * (0.05 + 0.4 * Math.sqrt(u))); (a.m.material as THREE.ShaderMaterial).uniforms.k.value = (1 - u) ** 2 * 0.3 * a.force * cercles; }
    for (let i = 0; i < NB; i++) { this.ages[i] += dt; this.matiere.uniforms.src.value[i].w = this.ages[i]; } this.matiere.uniforms.nez.value.copy(nez); (this.brume.material as THREE.ShaderMaterial).uniforms.t.value += dt; }
}
