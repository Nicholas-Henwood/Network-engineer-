import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { codexPlugin } from './build/vite-plugin-codex.ts';
import pkg from './package.json' with { type: 'json' };

export default defineConfig(({ mode }) => {
  const isE2E = mode === 'e2e';
  return {
    plugins: [
      codexPlugin(),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: null,
        includeAssets: ['favicon.svg', 'icons/*.png'],
        manifest: {
          name: 'Cold Aisle',
          short_name: 'Cold Aisle',
          description: 'Learn junior network engineering in a data centre simulator.',
          lang: 'en-ZA',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'any',
          background_color: '#0b1220',
          theme_color: '#0b1220',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: '/icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,json}'],
          navigateFallback: '/index.html',
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        devOptions: { enabled: false },
      }),
    ],
    define: {
      // Build-time feature flags. Code behind a false flag is removed from the bundle.
      __FEATURE_WALKABLE__: JSON.stringify(false),
      __E2E__: JSON.stringify(isE2E),
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    build: {
      outDir: isE2E ? 'dist-e2e' : 'dist',
      target: 'es2022',
      sourcemap: false,
      chunkSizeWarningLimit: 1500,
    },
    preview: {
      host: '127.0.0.1',
    },
    test: {
      include: ['src/**/*.test.ts', 'content/**/*.test.ts', 'build/**/*.test.ts'],
      environment: 'node',
      coverage: {
        provider: 'v8',
        include: ['src/engine/**', 'src/curriculum/**', 'src/save/**'],
        exclude: ['**/*.test.ts', 'src/engine/testing/**'],
        thresholds: {
          'src/engine/**': { lines: 90, statements: 90 },
        },
      },
    },
  };
});
