import { defineConfig, type Plugin } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const BUILD_ID = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
const APP_VERSION = pkg.version;
/** 'experimental' na build da v0.4 publicada em /v04/ (save e cache próprios). */
const CHANNEL = process.env.DVR_CHANNEL === 'experimental' ? 'experimental' : 'stable';
const CACHE_PREFIX = CHANNEL === 'experimental' ? 'dvrx4-' : 'dvr-';
const EXP_NAME = 'De Volta à Rua v0.4 (teste)';
const EXP_SHORT = 'Rua v0.4 (teste)';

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
        .replace('__CACHE_VERSION__', JSON.stringify(`${CACHE_PREFIX}${APP_VERSION}-${BUILD_ID}`))
        .replace('__CACHE_PREFIX__', JSON.stringify(CACHE_PREFIX))
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__BASE__', JSON.stringify(base));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/** Na build experimental, o app instalado ganha outro nome para não confundir com a versão estável. */
function experimentalNamePlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'dvr-experimental-name',
    apply: 'build',
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    transformIndexHtml(html) {
      if (CHANNEL !== 'experimental') return html;
      return html.replace('<title>De Volta à Rua — Bolinha de Gude</title>', `<title>${EXP_NAME}</title>`).replace('content="De Volta à Rua"', `content="${EXP_SHORT}"`);
    },
    closeBundle() {
      if (CHANNEL !== 'experimental') return;
      const file = path.resolve(outDir, 'manifest.webmanifest');
      const m = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
      m.name = EXP_NAME;
      m.short_name = EXP_SHORT;
      writeFileSync(file, JSON.stringify(m, null, 2));
    },
  };
}

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    __CHANNEL__: JSON.stringify(CHANNEL),
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 0,
    // three.js fica num pedaço próprio, carregado só ao entrar na partida 3D (~143 kB gzip).
    chunkSizeWarningLimit: 650,
  },
  plugins: [serviceWorkerPlugin(), experimentalNamePlugin()],
});
