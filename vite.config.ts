import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const BUILD_ID = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
const APP_VERSION = pkg.version;

/**
 * Gera o service worker (dist/sw.js) depois do bundle, com a lista exata
 * de arquivos produzidos. Sem dependências externas (ver docs/DECISIONS.md).
 */
function serviceWorkerPlugin(): Plugin {
  let base = '/';
  return {
    name: 'dvr-service-worker',
    apply: 'build',
    configResolved(cfg) {
      base = cfg.base;
    },
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const publicFiles = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'favicon.svg'];
      const precache = ['./', ...files.map((f) => './' + f), ...publicFiles.map((f) => './' + f)];
      const template = readFileSync(new URL('./src/platform/sw-template.js', import.meta.url), 'utf8');
      const source = template
        .replace('__CACHE_VERSION__', JSON.stringify(`dvr-${APP_VERSION}-${BUILD_ID}`))
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__BASE__', JSON.stringify(base));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 0,
  },
  plugins: [serviceWorkerPlugin()],
});
