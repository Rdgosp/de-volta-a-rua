import type { Difficulty } from '../core/contracts';

export interface LogEntry {
  t: number;
  level: 'error' | 'warn' | 'info';
  msg: string;
}

export interface DebugSessionHandle {
  restart(): void;
  info(): Record<string, unknown>;
  finishNow?(outcome: 'win' | 'loss' | 'draw'): void;
}

/**
 * Estado do modo desenvolvedor. Ativado por `?debug=1` (ou build com VITE_DEBUG=1).
 * ATENÇÃO: um parâmetro de URL não é mecanismo de segurança. Tudo aqui só altera o
 * save local do próprio aparelho — não existe servidor nem economia compartilhada nesta versão.
 */
export const debugState = {
  enabled: false,
  showPhysics: false,
  showFps: false,
  fps: 0,
  /** Sobrescritas de física (aplicadas na próxima partida/recomeço). */
  physics: {} as Partial<{ friction: number; restitution: number; baseMaxSpeed: number; linearDamping: number }>,
  targetCount: null as number | null,
  /** v0.3 — libera todos os desafios da Pula-mula na tela de preparação. */
  unlockAll: false,
  /** v0.3 — Pula-mula: força o tamanho da fila (atalho de 20 pessoas). null = normal. */
  leapfrogPeople: null as number | null,
  botDifficulty: null as Difficulty | null,
  session: null as DebugSessionHandle | null,
  logs: [] as LogEntry[],
  listeners: new Set<() => void>(),
  notify(): void {
    for (const l of this.listeners) l();
  },
};

export function log(level: LogEntry['level'], msg: string): void {
  debugState.logs.push({ t: Date.now(), level, msg: msg.slice(0, 500) });
  if (debugState.logs.length > 80) debugState.logs.splice(0, debugState.logs.length - 80);
  debugState.notify();
}

/** Captura erros globais para o painel e para o diagnóstico copiável. */
export function installErrorCapture(): void {
  window.addEventListener('error', (e) => log('error', `${e.message} @ ${e.filename ?? ''}:${e.lineno ?? ''}`));
  window.addEventListener('unhandledrejection', (e) => log('error', `Promise: ${String((e as PromiseRejectionEvent).reason)}`));
  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    log('error', args.map(String).join(' '));
    origError(...args);
  };
  const origWarn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    log('warn', args.map(String).join(' '));
    origWarn(...args);
  };
}
