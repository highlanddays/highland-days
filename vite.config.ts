import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { assetManifest, assetVersion } from './scripts/lib/assets.ts';

const ENGINE_CHUNK_LIMIT_KB = 700;

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

const ASSET_MANIFEST = assetManifest(fileURLToPath(new URL('./public/assets/', import.meta.url)));

export default defineConfig({
  plugins: [preact()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'lokal'),
    __ASSET_VERSION__: JSON.stringify(assetVersion(ASSET_MANIFEST)),
    __ASSET_MANIFEST__: JSON.stringify(ASSET_MANIFEST),
    __ASSET_ORIGIN__: JSON.stringify(process.env.VITE_ASSET_ORIGIN ?? ''),
    __DEBUG_ALLOWED__: JSON.stringify(process.env.VERCEL_ENV !== 'production'),
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    assetsDir: '_app',
    chunkSizeWarningLimit: ENGINE_CHUNK_LIMIT_KB,
    rolldownOptions: {
      input: { main: 'index.html', sw: 'src/sw/worker.ts' },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : '_app/[name]-[hash].js'),
        manualChunks: (id) =>
          id.includes('node_modules/@pixiv/')
            ? 'vrm'
            : id.includes('node_modules/three/examples')
              ? 'three-addons'
              : id.includes('node_modules/three')
                ? 'three'
                : undefined,
      },
    },
  },
});
