import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// « --mode fichier » produit une seule page HTML qui s'ouvre sans serveur.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'fichier' ? [viteSingleFile()] : [],
  build: { outDir: mode === 'fichier' ? 'dist-fichier' : 'dist', chunkSizeWarningLimit: 900 },
}));
