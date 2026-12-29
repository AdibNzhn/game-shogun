import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // The sprite sheet and fonts are inlined: a data: image never taints a canvas,
    // which the clan recolouring needs, and the build stays portable.
    assetsInlineLimit: 1024 * 1024,
    chunkSizeWarningLimit: 1500,
  },
});
