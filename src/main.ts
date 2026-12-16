import './ui/styles.css';
import { App } from './app/App';
import { installErrorCapture, log } from './debug/debugState';
import { setupPWA } from './platform/pwa';

installErrorCapture();

// Bloqueia zoom por gesto e menu de contexto longo (o jogo usa o toque inteiro).
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => {
  if (!(e.target as HTMLElement).closest('input, textarea')) e.preventDefault();
});
let lastTouchEnd = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = Date.now();
    if (now - lastTouchEnd < 300 && !(e.target as HTMLElement).closest('input, textarea, select')) e.preventDefault();
    lastTouchEnd = now;
  },
  { passive: false },
);

const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1' || import.meta.env.VITE_DEBUG === '1';

const root = document.getElementById('app')!;
try {
  const app = new App(root, debug);
  setupPWA(() => !!app.currentSession);
  app.start();
  if (debug) void import('./debug/DebugPanel').then((m) => m.mountDebugPanel(app));
  (window as unknown as { __dvr?: App }).__dvr = debug ? app : undefined;
} catch (e) {
  log('error', String(e));
  root.innerHTML = '<div class="fatal"><h1>Ops!</h1><p>O jogo não conseguiu abrir. Tente recarregar a página.</p><button onclick="location.reload()">Recarregar</button></div>';
}
document.getElementById('boot')?.remove();

// v0.4: o jogo é deitado. No app instalado (tela cheia) o navegador deixa travar a rotação;
// no navegador comum isso falha em silêncio e o aviso "Gire o celular" cuida do resto.
const lockLandscape = () => {
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  o?.lock?.('landscape').catch(() => undefined);
};
document.addEventListener('pointerdown', lockLandscape, { once: true });
