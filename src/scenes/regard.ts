import * as THREE from 'three';
import type { Espece } from '../types';

// Le regard : une fenêtre normale, puis un développement de l'image selon l'œil (couleurs, netteté, grain, halo).
// La vue humaine et la vue de l'animal partent de la même caméra, au même endroit.

const plein = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export class Regard {
  camera = new THREE.PerspectiveCamera(60, 1, 0.012, 14);
  animal = 0; versAnimal = false; expo = 1; noir = 1;
  /** Les autres sens, dessinés par-dessus la vue : 0 absents, 1 très présents (la vue pâlit alors, sans jamais disparaître). */
  autresSens = 0; paupieres = 0;
  /** Netteté : 1 = acuité mesurée ; moins = plus lisible. Chaleur : lumière dorée au bord. Teinte : lueur de fond, dans le noir. */
  flou = 1; chaleur = 0; fond = new THREE.Vector3(); sens: THREE.Material | null = null; cacher: THREE.Object3D[] = []; brumes: THREE.Scene | null = null;
  private scene: THREE.WebGLRenderTarget; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private f1: THREE.WebGLRenderTarget; private f2: THREE.WebGLRenderTarget; private f3: THREE.WebGLRenderTarget; private se = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); private br = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private q = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh;
  private halo: THREE.ShaderMaterial; private fin: THREE.ShaderMaterial; private sigma: number; private t = 0; fovBase = 60;

  constructor(private rendu: THREE.WebGLRenderer, espece: Pick<Espece, 'vision'>, echantillons = 4) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: echantillons }); this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o); this.f1 = new THREE.WebGLRenderTarget(4, 4, o); this.f2 = new THREE.WebGLRenderTarget(4, 4, o); this.f3 = new THREE.WebGLRenderTarget(4, 4, o);
    const c = espece.vision.matriceCouleurs, m = new THREE.Matrix3().set(c[0][0], c[0][1], c[0][2], c[1][0], c[1][1], c[1][2], c[2][0], c[2][1], c[2][2]);
    // Contraste presque nul à la limite d'acuité (30 cycles par degré pour une acuité de 1).
    this.sigma = THREE.MathUtils.degToRad(Math.sqrt(3.5 / (2 * Math.PI ** 2)) / (30 * espece.vision.acuiteDecimale));
    this.halo = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() }, seuil: { value: 0 } }, vertexShader: plein, fragmentShader: `
      varying vec2 vUv; uniform sampler2D t; uniform vec2 d; uniform float seuil;
      void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-6;i<=6;i++){ float g=exp(-float(i*i)/10.7); vec3 c=min(texture2D(t,vUv+d*float(i)).rgb,vec3(9.)); if(seuil>0.) c*=smoothstep(seuil*.5,seuil*2.,max(c.r,max(c.g,c.b))); s+=c*g; w+=g; } gl_FragColor=vec4(s/w,1.); }` });
    this.fin = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: {
      tScene: { value: this.scene.texture }, tHalo: { value: this.b.texture }, tFlou: { value: this.f2.texture }, tLarge: { value: this.f3.texture }, uCouleurs: { value: m }, uAnimal: { value: 0 }, uExpo: { value: 1 }, uNoir: { value: 1 }, uT: { value: 0 }, uAspect: { value: 1 }, uPaup: { value: 0 }, uSens: { value: 0 }, tSens: { value: this.se.texture }, uChaleur: { value: 0 }, uFond: { value: this.fond }, tBrume: { value: this.br.texture }, uBrume: { value: 0 },
    }, vertexShader: plein, fragmentShader: `
      varying vec2 vUv; uniform sampler2D tScene,tHalo,tFlou,tLarge,tBrume,tSens; uniform float uBrume; uniform mat3 uCouleurs; uniform float uAnimal,uExpo,uNoir,uT,uAspect,uPaup,uSens,uChaleur; uniform vec3 uFond;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec3 net = texture2D(tScene,vUv).rgb, flou = vec3(0.); vec2 c = vUv*2.-1.;
        flou = texture2D(tFlou,vUv).rgb; { vec3 g = texture2D(tLarge,vUv).rgb; float lf = dot(flou,vec3(.3,.6,.1))+.004, lg = dot(g,vec3(.3,.6,.1))+.004; flou *= clamp(pow(lf/lg,.75),.35,1.9); } vec3 h = texture2D(tHalo,vUv).rgb;
        vec3 humain = net + h*.16, bete = max(uCouleurs*(flou + h*.2), 0.)*vec3(.93,.93,1.5); // l'œil s'habitue en partie à la couleur de la lampe
        { float dore = max(bete.r-bete.b,0.); bete += dore*vec3(.13,-.07,0.); } // un œil à deux cônes n'a que deux pôles : on peint le premier du jaune de 575 nm
        vec3 col = aces(mix(humain,bete,uAnimal)*uExpo);
        if (uSens > .001) { float g = dot(col,vec3(.3,.6,.1)); col = mix(col, vec3(g)*vec3(.5,.52,.6), uSens*.82); col += aces(texture2D(tSens,vUv).rgb*1.25)*uSens; }
        col += uChaleur*vec3(.34,.2,.07)*(.35+.65*smoothstep(.1,1.1,dot(c,c)));
        { vec3 b = uBrume*texture2D(tBrume,vUv).rgb; b /= 1.+1.5*max(b.r,max(b.g,b.b)); col = mix(col, b*1.1, clamp(max(b.r,b.g)*.55,0.,.6)) + b*.62; } // l'odeur voile sans brûler
        float v = dot(c*vec2(.72,.62),c*vec2(.72,.62)); col *= 1.-.5*smoothstep(.15,1.05,v);
        { float bord = 1.25*(1.-uPaup) - .12*c.x*c.x*(1.-uPaup); float lum = smoothstep(0.,.35*(1.-uPaup)+.02, bord-abs(c.y+.12*uPaup)); col *= mix(1.,lum,step(.001,uPaup)); }
        col += uFond*(.35+.65*exp(-dot(c,c)*1.4)); // lueur à travers les paupières
        col = pow(col, vec3(1.05)); col += (hash(gl_FragCoord.xy+fract(uT)*91.)-.5)*.013;
        gl_FragColor = vec4(max(col,0.)*uNoir,1.);
        #include <colorspace_fragment>
      }` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fin); this.quad.frustumCulled = false; this.q.add(this.quad);
  }

  /** Portrait : plan serré. Paysage : champ plus large, sans étirer l'image. */
  taille(l: number, h: number, ratio: number) {
    this.rendu.setPixelRatio(ratio); this.rendu.setSize(l, h, false);
    const w = Math.round(l * ratio), k = Math.round(h * ratio); this.scene.setSize(w, k);
    const e = 4; this.a.setSize(Math.ceil(w / e), Math.ceil(k / e)); this.b.setSize(Math.ceil(w / e), Math.ceil(k / e)); this.br.setSize(Math.ceil(w / 3), Math.ceil(k / 3)); this.se.setSize(Math.ceil(w / 1.6), Math.ceil(k / 1.6)); for (const x of [this.f1, this.f2, this.f3]) x.setSize(Math.ceil(w / 2), Math.ceil(k / 2));
    this.camera.aspect = l / h; this.fovBase = l > h ? 47 : 62; this.camera.fov = this.fovBase; this.camera.updateProjectionMatrix(); this.fin.uniforms.uAspect.value = l / h;
  }

  /** Libère la mémoire de l'écran quand on change d'animal. */
  jeter() { for (const x of [this.scene, this.a, this.b, this.f1, this.f2, this.f3, this.br, this.se]) x.dispose(); this.halo.dispose(); this.fin.dispose(); }

  rendre(monde: THREE.Scene, dt: number) {
    this.t += dt; this.animal = THREE.MathUtils.clamp(this.animal + (this.versAnimal ? dt : -dt) * 1.4, 0, 1);
    const u = this.fin.uniforms, A = THREE.MathUtils.smoothstep(this.animal, 0, 1), f = THREE.MathUtils.degToRad(this.camera.fov);
    u.uAnimal.value = A; u.uExpo.value = this.expo; u.uNoir.value = this.noir; u.uT.value = this.t; 
    const force = this.sens ? THREE.MathUtils.clamp(this.autresSens, 0, 1) : 0, dedans = force > 0.004; u.uSens.value = dedans ? force : 0; u.uPaup.value = this.paupieres; u.uChaleur.value = this.chaleur;
    const fond = monde.background, brume = monde.fog, vus = this.cacher.map((o) => o.visible);
    this.rendu.setRenderTarget(this.scene); this.rendu.render(monde, this.camera);
    if (dedans) { // le même monde, redessiné par le son, le toucher ou l'écho
      monde.overrideMaterial = this.sens; monde.background = null; monde.fog = null; this.cacher.forEach((o) => (o.visible = false)); const ombres = this.rendu.shadowMap.autoUpdate; this.rendu.shadowMap.autoUpdate = false;
      this.rendu.setRenderTarget(this.se); this.rendu.render(monde, this.camera); this.rendu.shadowMap.autoUpdate = ombres; monde.overrideMaterial = null; monde.background = fond; monde.fog = brume; this.cacher.forEach((o, i) => (o.visible = vus[i])); }
    u.uBrume.value = this.brumes ? 1 : 0; if (this.brumes) { this.rendu.setRenderTarget(this.br); this.rendu.render(this.brumes, this.camera); } // odeurs et sons ne passent pas par l'œil : ni flou, ni couleurs de l'animal
    const p = (m: THREE.Material, cible: THREE.WebGLRenderTarget | null) => { this.quad.material = m; this.rendu.setRenderTarget(cible); this.rendu.render(this.q, this.cam); };
    const h = this.halo.uniforms, w = this.a.width, k = this.a.height;
    h.t.value = this.scene.texture; h.d.value.set(1.6 / w, 0); h.seuil.value = 0.9; p(this.halo, this.a);
    h.t.value = this.a.texture; h.d.value.set(0, 1.6 / k); h.seuil.value = 0; p(this.halo, this.b);
    h.t.value = this.b.texture; h.d.value.set(3.4 / w, 0); p(this.halo, this.a); h.t.value = this.a.texture; h.d.value.set(0, 3.4 / k); p(this.halo, this.b);
    if (A > 0) { // flou d'acuité : même angle quel que soit l'écran
      const pas = (this.sigma * this.flou * 2.6) / 6 / f / Math.SQRT2; let src = this.f3.texture; // d'abord une réduction douce, puis deux passes : pas de stries sur les reflets
      h.t.value = this.scene.texture; h.d.value.set(1.3 / this.scene.width, 0); p(this.halo, this.f1); h.t.value = this.f1.texture; h.d.value.set(0, 1.3 / this.scene.height); p(this.halo, this.f3);
      for (let k = 0; k < 2; k++) { h.t.value = src; h.d.value.set(pas / this.camera.aspect, 0); p(this.halo, this.f1); h.t.value = this.f1.texture; h.d.value.set(0, pas); const but = k ? this.f2 : this.f3; p(this.halo, but); src = but.texture; }
      // Voisinage large, pour renforcer les contours sans rendre aucun détail plus fin que l'acuité.
      h.t.value = src; h.d.value.set((pas * 3.2) / this.camera.aspect, 0); p(this.halo, this.f1); h.t.value = this.f1.texture; h.d.value.set(0, pas * 3.2); p(this.halo, this.f3);
    }
    p(this.fin, null);
  }
}
