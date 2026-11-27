import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained dist/index.html (JS + CSS inlined) for GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { modulePreload: false }, // no preload polyfill: nothing to preload in a single file
  test: { environment: 'node' },
});
