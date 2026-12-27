import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

/** Lit un fichier. Une page seule contient les siens : on les décode sans requête réseau. */
export const octets = async (u: string): Promise<ArrayBuffer> => {
  if (!u.startsWith('data:')) { const r = await fetch(u); if (!r.ok) throw new Error(`${u} : ${r.status}`); return r.arrayBuffer(); }
  const b = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer;
};
const charge = new GLTFLoader().register((p) => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'images' }; });
export const modele = async (u: string): Promise<GLTF> => charge.parseAsync(await octets(u), '');
export const image = (u: string) => new THREE.TextureLoader().loadAsync(u);
