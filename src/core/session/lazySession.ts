import type { GameSession, GameSessionCallbacks, MatchConfiguration, SessionContext } from '../contracts';

type Factory = (host: HTMLElement, config: MatchConfiguration, cb: GameSessionCallbacks, ctx: SessionContext) => GameSession;

/**
 * Sessão "preguiçosa": devolve um GameSession na hora (contrato síncrono), mostra um aviso de
 * carregamento e só então baixa o módulo da brincadeira (Three.js, cena, texturas).
 * Assim, abrir o app não carrega nada da pipa nem da pula-mula.
 * Se o jogador sair antes de terminar o download, a sessão real nunca é criada.
 */
export function lazySession(load: () => Promise<Factory>, host: HTMLElement, config: MatchConfiguration, cb: GameSessionCallbacks, ctx: SessionContext): GameSession {
  let real: GameSession | null = null;
  let destroyed = false;
  let paused = false;
  const loading = document.createElement('div');
  loading.className = 'mode-loading';
  loading.setAttribute('data-testid', 'mode-loading');
  loading.textContent = 'Carregando…';
  host.appendChild(loading);
  load()
    .then((factory) => {
      if (destroyed) return;
      loading.remove();
      real = factory(host, config, cb, ctx);
      if (paused) real.pause();
    })
    .catch((err) => {
      console.error(err);
      if (destroyed) return;
      loading.textContent = 'Não deu para carregar. Verifique a conexão e tente de novo.';
      const back = document.createElement('button');
      back.className = 'btn';
      back.textContent = 'Voltar';
      back.onclick = () => cb.onExit();
      loading.appendChild(back);
    });
  return {
    config,
    pause() {
      paused = true;
      real?.pause();
    },
    resume() {
      paused = false;
      real?.resume();
    },
    restart() {
      real?.restart();
    },
    destroy() {
      destroyed = true;
      loading.remove();
      real?.destroy();
      real = null;
    },
  };
}
