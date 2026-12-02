import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the site works from any GitHub Pages path.
  base: './',
  build: {
    target: 'es2022',
    // Keep scripts external so the Content-Security-Policy can forbid inline script.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        link: resolve(import.meta.dirname, 'link.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
