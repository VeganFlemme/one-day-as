// Le toucher : vibration quand le téléphone la propose (pas sur iPhone). Le son sourd et la déformation de l'image la doublent toujours.
let actif = true;
export const reglerVibration = (a: boolean) => { actif = a; };
export function sentir(ms: number) { if (actif && 'vibrate' in navigator) { try { navigator.vibrate(Math.round(ms)); } catch { /* refusée par le navigateur */ } } }
