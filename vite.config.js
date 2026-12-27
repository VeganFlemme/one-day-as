import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// « --mode fichier » produit une seule page HTML qui s'ouvre sans serveur ; « --mode etude », la même chose pour l'étude visuelle.
const seule = { fichier: { outDir: 'dist-fichier' }, etude: { outDir: 'dist-etude', rollupOptions: { input: 'direction.html' } } };
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: seule[mode] ? [viteSingleFile()] : [],
  build: { outDir: 'dist', chunkSizeWarningLimit: 900, rollupOptions: { input: mode === 'production' ? ['index.html', 'prototype.html', 'direction.html'] : 'index.html' }, ...seule[mode] },
}));
