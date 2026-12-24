import * as THREE from 'three';
import type { Espece } from '../types';

// La vue : la scène est captée dans toutes les directions, puis recomposée selon l'œil de l'espèce.
// La vue humaine utilise la même scène, au même endroit, avec un champ, des couleurs et une netteté d'humain.

const NIVEAUX = [{ face: 512, ratio: 2 }, { face: 384, ratio: 1.5 }, { face: 256, ratio: 1.15 }];
const ANGLE_VERTICAL = THREE.MathUtils.degToRad(74);

export class Vision {
  private cube!: THREE.WebGLCubeRenderTarget; private cubeCam!: THREE.CubeCamera;
  private plat = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  camera = new THREE.PerspectiveCamera(72, 1, 0.03, 20);
  private ecran = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private demi: number; private k = 0.5; private tour = 0; niveau = 0; largeur = 1; hauteur = 1;
  lacet = 0; tangage = 0; position = new THREE.Vector3(); humain = 0; versHumain = false; centre = 0;

  constructor(private rendu: THREE.WebGLRenderer, espece: Espece) {
    const v = espece.vision; this.demi = THREE.MathUtils.degToRad(v.champDegres / 2);
    const c = v.matriceCouleurs, m = new THREE.Matrix3().set(c[0][0], c[0][1], c[0][2], c[1][0], c[1][1], c[1][2], c[2][0], c[2][1], c[2][2]);
    // Contraste presque nul à la limite d'acuité (30 cycles par degré pour une acuité de 1).
    const limite = 30 * v.acuiteDecimale, sigma = Math.sqrt(3.5 / (2 * Math.PI ** 2)) / limite;
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        tCube: { value: null }, tPlat: { value: this.plat.texture }, uDemi: { value: this.demi }, uK: { value: 0.5 }, uAspect: { value: 1 }, uCentre: { value: 0 },
        uBase: { value: new THREE.Matrix3() }, uCouleurs: { value: m }, uFlou: { value: THREE.MathUtils.degToRad(sigma) }, uHumain: { value: 0 }, uExpo: { value: 1 },
        uTouche: { value: new THREE.Vector2() }, uVert: { value: ANGLE_VERTICAL }, uNoir: { value: 1 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `
        varying vec2 vUv; uniform samplerCube tCube; uniform sampler2D tPlat; uniform mat3 uBase,uCouleurs; uniform vec2 uTouche;
        uniform float uDemi,uK,uAspect,uFlou,uHumain,uExpo,uVert,uCentre,uNoir;
        vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
        vec3 dir(vec2 a){ return vec3(sin(a.x)*cos(a.y), sin(a.y), -cos(a.x)*cos(a.y)); }
        void main(){
          vec2 p = vec2(vUv.x*2.-1., (vUv.y*2.-1.-uCentre)/uAspect);
          float touche = length(uTouche), cote = smoothstep(.35,1.,p.x*sign(uTouche.x));
          p.x += sin(p.y*9.)*.03*touche*cote; p.y += sin(p.x*14.)*.02*touche*cote;
          vec3 col = vec3(0.);
          if(uHumain < .999){
            vec2 a = vec2(uDemi*(uK*p.x+(1.-uK)*p.x*p.x*p.x), uDemi*uK*p.y);
            float bord = (1.-smoothstep(uVert*.8,uVert,abs(a.y)))*(1.-smoothstep(.965,1.,abs(p.x)));
            if(bord > 0.){
              vec3 d = dir(a), t = normalize(cross(d, vec3(.01,1.,.02))), b = cross(d,t), s = vec3(0.);
              for(int i=0;i<14;i++){ float f=(float(i)+.5)/14., r=uFlou*sqrt(-2.*log(1.-f*.985)), g=float(i)*2.39996;
                s += min(textureCube(tCube, uBase*(d+(t*cos(g)+b*sin(g))*r)).rgb, vec3(6.)); }
              col = max(uCouleurs*(s/14.), 0.)*bord;
            }
          }
          vec3 h = texture2D(tPlat, vUv).rgb;
          col = aces(mix(col,h,uHumain)*uExpo);
          col *= 1. - .55*touche*cote;
          gl_FragColor = vec4(col*uNoir,1.);
          #include <colorspace_fragment>
        }`,
    });
    this.ecran.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.camera.layers.enable(0); this.creerCube();
  }

  private creerCube() {
    this.cube?.dispose();
    this.cube = new THREE.WebGLCubeRenderTarget(NIVEAUX[this.niveau].face, { type: THREE.HalfFloatType });
    this.cubeCam = new THREE.CubeCamera(0.03, 20, this.cube);
    this.cubeCam.coordinateSystem = this.rendu.coordinateSystem; this.cubeCam.updateCoordinateSystem();
    this.cubeCam.children.forEach((c) => c.layers.enable(1)); this.tour = 0;
    this.mat.uniforms.tCube.value = this.cube.texture;
  }

  baisserQualite() { if (this.niveau >= NIVEAUX.length - 1) return false; this.niveau++; this.creerCube(); this.taille(this.largeur, this.hauteur); return true; }

  taille(l: number, h: number) {
    this.largeur = l; this.hauteur = h;
    const r = Math.min(window.devicePixelRatio, NIVEAUX[this.niveau].ratio);
    this.rendu.setPixelRatio(r); this.rendu.setSize(l, h, false); this.plat.setSize(Math.round(l * r), Math.round(h * r));
    this.camera.aspect = l / h; this.camera.fov = l > h ? 58 : 76; this.camera.updateProjectionMatrix();
    this.k = l > h ? 0.72 : 0.47; this.centre = l > h ? 0 : 0.16;
    const u = this.mat.uniforms; u.uK.value = this.k; u.uAspect.value = l / h; u.uCentre.value = this.centre;
  }

  rendre(scene: THREE.Scene, dt: number, touche: number, expo: number, noir: number) {
    const u = this.mat.uniforms;
    this.humain = THREE.MathUtils.clamp(this.humain + (this.versHumain ? dt : -dt) * 2.2, 0, 1);
    u.uHumain.value = THREE.MathUtils.smoothstep(this.humain, 0, 1); u.uTouche.value.set(touche, 0); u.uExpo.value = expo; u.uNoir.value = noir;
    const e = new THREE.Euler(this.tangage, this.lacet - Math.PI / 2, 0, 'YXZ'), q = new THREE.Quaternion().setFromEuler(e);
    u.uBase.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
    this.camera.position.copy(this.position); this.camera.quaternion.copy(q);
    if (this.humain < 1) {
      this.cubeCam.position.copy(this.position); this.cubeCam.updateMatrixWorld(true);
      // Plafond et sol changent peu : une image sur deux.
      this.cubeCam.children.forEach((c, i) => {
        if (this.tour > 1 && (i === 2 || i === 3) && (this.tour + i) % 2) return;
        this.rendu.setRenderTarget(this.cube, i); this.rendu.render(scene, c as THREE.PerspectiveCamera);
      });
      this.tour++;
    }
    if (this.humain > 0) { this.rendu.setRenderTarget(this.plat); this.rendu.render(scene, this.camera); }
    this.rendu.setRenderTarget(null); this.rendu.render(this.ecran, this.cam);
  }

  /** Position horizontale (0 à 1) d'une direction du monde dans l'image ; null si elle tombe dans la zone aveugle. */
  placer(x: number, z: number): { u: number; angle: number; visible: boolean } {
    const angle = Math.atan2(Math.sin(this.lacet - Math.atan2(-(z - this.position.z), x - this.position.x)), Math.cos(this.lacet - Math.atan2(-(z - this.position.z), x - this.position.x)));
    if (this.versHumain) { const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect, v = Math.tan(angle) / t; return { u: v / 2 + 0.5, angle, visible: Math.abs(angle) < 1.4 && Math.abs(v) < 1 }; }
    let v = angle / this.demi;
    for (let i = 0; i < 6; i++) v -= (this.demi * (this.k * v + (1 - this.k) * v ** 3) - angle) / (this.demi * (this.k + 3 * (1 - this.k) * v * v));
    return { u: v / 2 + 0.5, angle, visible: Math.abs(angle) <= this.demi };
  }

  /** Direction du monde sous un point de l'écran (pixels). */
  rayon(px: number, py: number): THREE.Vector3 | null {
    const nx = (px / this.largeur) * 2 - 1, ny = 1 - (py / this.hauteur) * 2;
    if (this.versHumain) return new THREE.Vector3(nx, ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const p = (ny - this.centre) / (this.largeur / this.hauteur), a = this.demi * (this.k * nx + (1 - this.k) * nx ** 3), b = this.demi * this.k * p;
    if (Math.abs(b) > ANGLE_VERTICAL) return null;
    return new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)).applyMatrix3(this.mat.uniforms.uBase.value).normalize();
  }
  /** Radians parcourus par pixel glissé, au centre de l'image. */
  get parPixel() { return this.versHumain ? THREE.MathUtils.degToRad(this.camera.fov) / this.hauteur : (this.demi * this.k * 2) / this.largeur; }
}
