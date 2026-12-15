import { h } from '../ui/dom';
import { log } from '../debug/debugState';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let registration: ServiceWorkerRegistration | null = null;

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export const canInstall = () => !!deferred;

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null;
  await ev.prompt();
  const choice = await ev.userChoice;
  return choice.outcome === 'accepted';
}

export async function checkForUpdate(): Promise<boolean> {
  if (!registration) return false;
  try {
    await registration.update();
  } catch {
    return false;
  }
  return !!(registration.installing || registration.waiting);
}

/** Aviso de nova versão: o jogador escolhe quando atualizar (nunca no meio de uma partida). */
function showUpdateBanner(worker: ServiceWorker, isBusy: () => boolean): void {
  if (document.querySelector('.update-banner')) return;
  const apply = () => {
    if (isBusy()) {
      banner.querySelector('span')!.textContent = 'Termine a partida para atualizar.';
      return;
    }
    worker.postMessage('SKIP_WAITING');
  };
  const banner = h(
    'div',
    { class: 'update-banner', role: 'status', 'data-testid': 'update-banner' },
    h('span', {}, 'Nova versão do jogo disponível. Seu progresso continua salvo.'),
    h('button', { class: 'btn btn-small btn-primary', onclick: apply }, 'Atualizar'),
    h('button', { class: 'icon-btn', 'aria-label': 'Depois', onclick: () => banner.remove() }, '✕'),
  );
  document.body.append(banner);
}

export function setupPWA(isBusy: () => boolean): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => (deferred = null));
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;

  let reloading = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Só recarrega se já havia uma versão antiga controlando a página (não na primeira instalação).
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .then((reg) => {
        registration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg.waiting, isBusy);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(nw, isBusy);
          });
        });
        // Procura atualização ao voltar para o app.
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => undefined));
      })
      .catch((e) => log('warn', `Service worker não registrado: ${String(e)}`));
  });
}
