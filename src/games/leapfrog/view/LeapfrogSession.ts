import { debugState } from '../../../debug/debugState';
import type { Difficulty, GameSession, GameSessionCallbacks, MatchConfiguration, MatchResult, SessionContext } from '../../../core/contracts';
import { getShoe } from '../equipment/catalog';
import { LeapfrogMatch, type AttemptRecord, type CurrentAttempt, type LeapfrogVariant } from '../gameplay/LeapfrogMatch';
import { DT, FAIL_TEXT, type JumperStats } from '../physics/jump';
import { DualSticks } from '../../../core/input/DualSticks';
import type { LeapfrogParams } from '../rules/rulesets';
import { LeapfrogScene3D } from '../scene/LeapfrogScene3D';

/**
 * Sessão jogável da Pula-mula: cena 3D em primeira pessoa + HUD em DOM.
 *
 * Controles (uma mão só):
 *  - a corrida é automática; TOQUE (ou Espaço) quando chegar na marca de giz para pular;
 *  - no ar, ARRASTE para os lados (ou setas) para corrigir a direção do pouso.
 */

const el = (tag: string, cls: string, html = ''): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const starStr = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

type Stage = 'prep' | 'jump' | 'after' | 'done';

export function createLeapfrogSession(host: HTMLElement, config: MatchConfiguration, cb: GameSessionCallbacks, ctx: SessionContext): GameSession {
  return new LeapfrogSession(host, config, cb, ctx);
}

export class LeapfrogSession implements GameSession {
  readonly config: MatchConfiguration;
  match!: LeapfrogMatch;
  cur: CurrentAttempt | null = null;
  stage: Stage = 'prep';
  private root: HTMLElement;
  private scene3d: LeapfrogScene3D | null = null;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private time = 0;
  private paused = false;
  private finishing = false;
  private debugHandle: import('../../../debug/debugState').DebugSessionHandle | null = null;
  private destroyed = false;
  private rules: LeapfrogParams;
  private hud: Record<string, HTMLElement> = {};
  private bannerTimer = 0;
  private afterTimer = 0;
  private drag: { id: number; ox: number } | null = null;
  private dragSteer = 0;
  private sticks!: DualSticks;
  /** O jogador já usou o joystick da FORÇA nesta tentativa (senão a corrida é automática). */
  private throttleLatch: number | undefined = undefined;
  private keys = new Set<string>();
  private fps = { t: 0, n: 0, v: 0 };
  private tutorial: boolean;
  private slowMo = 1;

  constructor(
    host: HTMLElement,
    config: MatchConfiguration,
    private cb: GameSessionCallbacks,
    private ctx: SessionContext,
  ) {
    this.config = config;
    this.rules = config.ruleset.params as unknown as LeapfrogParams;
    this.tutorial = config.tutorial;
    this.root = el('div', 'mode-scene leapfrog-scene');
    this.root.dataset.testid = 'leapfrog-scene';
    host.appendChild(this.root);
    try {
      this.scene3d = new LeapfrogScene3D(this.root, ctx.settings, config.seed);
    } catch (err) {
      console.error(err);
      this.root.append(el('div', 'mode-loading', '<p>Seu aparelho não conseguiu abrir o 3D da pula-mula.</p>'));
    }
    this.buildHud();
    if (ctx.debug) {
      this.debugHandle = {
        restart: () => this.restart(),
        info: () => ({ game: 'leapfrog', variant: this.variant, attempts: this.match?.attempts.length ?? 0, people: this.cur?.people ?? null, forcePeople: debugState.leapfrogPeople, fps: this.fps.v }),
        finishNow: () => this.finishNow(),
      };
      debugState.session = this.debugHandle;
    }
    this.newMatch();
    this.bindInput();
    document.addEventListener('visibilitychange', this.onVis);
    ctx.audio.setScene('match');
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private get human() {
    return this.config.participants.find((p) => p.kind === 'human')!;
  }
  private get bot() {
    return this.config.participants.find((p) => p.kind === 'bot');
  }
  private get variant(): LeapfrogVariant {
    return this.config.variant as LeapfrogVariant;
  }
  private get opts() {
    return (this.config.options ?? {}) as { assist?: number; challengeId?: string };
  }

  private statsOf(equipmentId: string, attrs: Record<string, number>): JumperStats {
    const t = getShoe(equipmentId).traits;
    return {
      runup: attrs.runup ?? 45,
      impulse: attrs.impulse ?? 45,
      airControl: attrs.airControl ?? 45,
      balance: attrs.balance ?? 45,
      speed: t.speed ?? 1,
      spring: t.spring ?? 1,
      grip: t.grip ?? 1,
    };
  }

  private newMatch(): void {
    const b = this.bot;
    const assist = Number(this.opts.assist ?? 0);
    this.match = new LeapfrogMatch(this.rules, {
      variant: this.variant,
      challengeId: this.opts.challengeId,
      human: this.statsOf(this.human.equipmentId, this.human.attributes),
      bot: b ? this.statsOf(b.equipmentId, b.attributes) : undefined,
      difficulty: (b?.difficulty ?? 'normal') as Difficulty,
      assist: this.tutorial ? Math.max(assist, 0.6) : assist,
      seed: this.config.seed,
      forcePeople: this.ctx.debug && debugState.leapfrogPeople ? debugState.leapfrogPeople : undefined,
    });
    this.time = 0;
    this.finishing = false;
    if (this.variant === 'duel') {
      this.ctx.audio.play('duelStart');
    }
    this.prepare();
  }

  /** Mostra o cartão da próxima tentativa (ou encerra). */
  private prepare(): void {
    const c = this.match.next();
    this.cur = c;
    if (!c) {
      this.finish();
      return;
    }
    this.scene3d?.setCourse(c.course);
    this.stage = 'prep';
    this.drag = null;
    this.dragSteer = 0;
    this.throttleLatch = undefined;
    this.sticks?.reset();
    this.updateHud();
    const ch = this.match.challenge;
    const isBot = c.who === 'bot';
    const title = isBot ? `Vez do ${this.bot?.name ?? 'Perninha'}` : ch ? ch.name : this.variant === 'duel' ? 'Sua vez' : 'Modo Distância';
    let text = '';
    if (isBot) text = 'Olhe como ele pula. Depois é a sua vez.';
    else if (this.tutorial && c.index === 0)
      text =
        'Deite o celular. Empurre a <b>FORÇA</b> (joystick da direita) para cima para correr: a faixa boa é perto de <b>¾</b>. Na <b>marca de giz</b>, <b>solte</b> para pular. No ar, a <b>DIREÇÃO</b> (esquerda) leva para os lados. Pouse no <b>quadrado amarelo</b>. Depois do pulo a câmera vira de lado para você ver se passou por cima.';
    else if (ch) text = ch.tip;
    else text = `${c.people} ${c.people === 1 ? 'pessoa' : 'pessoas'} na fila. Pouse dentro do quadrado.`;
    const btn = isBot ? '' : `<button class="btn btn-primary" data-act="go" data-testid="leapfrog-go">Correr no automático</button><small class="lf-card-or">ou empurre a FORÇA para cima</small>`;
    this.hud.card.innerHTML = `<div class="lf-card paper" data-testid="leapfrog-card"><span class="lf-card-step">${c.label}</span><h3>${title}</h3><p>${text}</p>${btn}</div>`;
    this.hud.card.classList.remove('hidden');
    if (isBot) this.afterTimer = 1.3;
  }

  private startRun(): void {
    if (!this.cur || this.stage !== 'prep') return;
    this.hud.card.classList.add('hidden');
    this.cur.jump.start();
    this.stage = 'jump';
    this.acc = 0;
    this.ctx.audio.play('ui', 0.5);
  }

  /** Toque de pulo: só vale durante a corrida do jogador. */
  private tapJump(): void {
    const c = this.cur;
    if (!c || c.who !== 'human' || this.stage !== 'jump' || c.jump.phase !== 'run') return;
    if (!c.jump.tap() && c.jump.toMark > 0) this.showBanner('Ainda não… espere a marca', 'bad', 0.8);
  }

  /** Dedo solto do joystick da FORÇA: é o pulo (como na Bolinha, soltar = lançar). */
  private onStickRelease(side: 'left' | 'right', last: { y: number }): void {
    if (side !== 'right') return;
    const c = this.cur;
    if (!c || c.who !== 'human' || this.stage !== 'jump' || c.jump.phase !== 'run') return;
    // se soltou cedo, a corrida continua na última força
    this.throttleLatch = Math.max(0, Math.min(1, last.y));
    this.tapJump();
  }

  // ---------------- ciclo de vida ----------------

  pause(auto = false): void {
    if (this.paused || this.finishing || this.destroyed) return;
    this.paused = true;
    this.sticks?.reset();
    this.hud.pause.classList.remove('hidden');
    this.hud.pauseTitle.textContent = auto ? 'Jogo pausado' : 'Pausa';
  }
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.hud.pause.classList.add('hidden');
    this.last = performance.now();
  }
  restart(): void {
    this.hud.pause.classList.add('hidden');
    this.paused = false;
    this.tutorial = false;
    this.newMatch();
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (debugState.session === this.debugHandle) debugState.session = null;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.sticks?.destroy();
    this.scene3d?.dispose();
    this.scene3d = null;
    this.root.remove();
  }
  private onVis = () => {
    if (document.visibilityState === 'hidden') this.pause(true);
  };

  // ---------------- entrada ----------------

  private bindInput(): void {
    const area = this.root;
    this.sticks = new DualSticks(area, {
      left: { label: 'DIREÇÃO', axis: 'x', hint: 'no ar: para os lados' },
      right: { label: 'FORÇA', axis: 'y', hint: 'cima corre · solte para pular' },
      ignore: 'button, .lf-card, .pause-overlay, .hud-top',
      onPress: (side) => {
        this.ctx.audio.unlock();
        if (side === 'right' && this.stage === 'prep' && this.cur?.who === 'human') {
          this.throttleLatch = 0;
          this.startRun();
        }
      },
      onRelease: (side, last) => this.onStickRelease(side, last),
    });
    // toque fora dos joysticks (faixa do meio) continua valendo: corre no automático / pula
    area.addEventListener('pointerdown', (e) => {
      if (this.paused || this.finishing) return;
      const t = e.target as HTMLElement;
      if (t.closest('button, .pause-overlay, .hud-top, .ds-zone')) return;
      this.ctx.audio.unlock();
      if (this.stage === 'prep' && this.cur?.who === 'human') return this.startRun();
      this.tapJump();
      try {
        area.setPointerCapture?.(e.pointerId);
      } catch {
        /* ponteiro sintético */
      }
      this.drag = { id: e.pointerId, ox: e.clientX };
      e.preventDefault();
    });
    area.addEventListener('pointermove', (e) => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      this.dragSteer = clamp((e.clientX - this.drag.ox) / 60, -1, 1);
    });
    const up = (e: PointerEvent) => {
      if (this.drag?.id !== e.pointerId) return;
      this.drag = null;
      this.dragSteer = 0;
    };
    area.addEventListener('pointerup', up);
    area.addEventListener('pointercancel', up);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return this.paused ? this.resume() : this.pause();
    if (this.paused) return;
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      if (this.stage === 'prep' && this.cur?.who === 'human') this.startRun();
      else this.tapJump();
    }
    this.keys.add(e.key.toLowerCase());
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };
  private onBlur = () => {
    this.keys.clear();
    this.sticks?.reset();
    this.drag = null;
    this.dragSteer = 0;
  };
  private steerInput(): number {
    const L = this.sticks.left;
    let x = L.active ? L.x : this.dragSteer;
    if (this.keys.has('arrowleft') || this.keys.has('a')) x = -1;
    if (this.keys.has('arrowright') || this.keys.has('d')) x = 1;
    return x;
  }

  // ---------------- laço ----------------

  private loop = (now: number) => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused && !this.finishing) this.tick(dt);
    this.render(this.paused ? 0 : dt);
    this.tickBanner(dt);
    if (this.ctx.debug) this.tickFps(dt);
  };

  private tick(dt: number): void {
    this.time += dt;
    const c = this.cur;
    if (!c) return;
    if (this.stage === 'prep' && c.who === 'bot') {
      this.afterTimer -= dt;
      if (this.afterTimer <= 0) this.startRun();
      return;
    }
    if (this.stage === 'after') {
      this.afterTimer -= dt;
      if (this.afterTimer <= 0) this.prepare();
      return;
    }
    if (this.stage !== 'jump') return;
    const j = c.jump;
    // câmera lenta perto da marca só no primeiro pulo da explicação (não muda a física: só o relógio)
    const slow = this.tutorial && c.index === 0 && c.who === 'human' && j.phase === 'run' && j.toMark < 2.2;
    this.slowMo = slow ? 0.35 : 1;
    this.acc += dt * this.slowMo;
    if (c.who === 'human') {
      j.steer = this.steerInput();
      const R = this.sticks.right;
      if (R.active) this.throttleLatch = Math.max(0, R.y);
      j.throttle = this.throttleLatch;
    }
    while (this.acc >= DT && !j.done) {
      this.acc -= DT;
      if (c.brain) c.brain.control(DT);
      const ev = j.step(DT);
      if (ev.step) this.ctx.audio.play('step', 0.35);
      if (ev.tookOff) {
        this.ctx.audio.play('jump');
        if (c.who === 'human') {
          const q = ev.tookOff.quality;
          this.showBanner(q > 0.93 ? 'Na marca!' : q > 0.7 ? 'Bom pulo' : j.takeoffS < 0 ? 'Pulou cedo' : 'Pulou tarde', q > 0.93 ? 'gold' : q > 0.7 ? 'good' : 'bad', 0.9);
        }
      }
      if (ev.touched !== undefined) {
        this.ctx.audio.play('touch');
        this.showBanner('Encostou!', 'bad', 0.7);
      }
      if (ev.landed) this.ctx.audio.play('land');
      if (ev.failed) this.ctx.audio.play('touch', 0.6);
    }
    this.updateMeter();
    if (j.done) this.endAttempt();
  }

  private endAttempt(): void {
    const rec = this.match.commit();
    if (!rec) return;
    this.stage = 'after';
    this.afterTimer = 1.9;
    this.hud.meter.classList.add('hidden');
    this.announce(rec);
    this.updateHud();
  }

  private announce(r: AttemptRecord): void {
    const who = r.who === 'bot' ? `${this.bot?.name ?? 'Perninha'}: ` : '';
    if (!r.success) {
      this.showBanner(who + FAIL_TEXT[r.fail ?? 'short'], 'bad', 1.8);
      return;
    }
    let txt = `${who}${r.score} pontos`;
    if (this.match.challenge) {
      txt += ` · ${starStr(r.stars)}`;
      for (let i = 0; i < r.stars; i++) window.setTimeout(() => !this.destroyed && this.ctx.audio.play('star'), 200 + i * 220);
    } else if (r.who === 'human') this.ctx.audio.play('cheer', 0.7);
    this.showBanner(txt, r.who === 'bot' ? 'good' : r.score >= 85 ? 'gold' : 'good', 1.8);
  }

  private syncSticks(): void {
    const c = this.cur;
    const mine = !!c && c.who === 'human';
    const live = mine && (this.stage === 'prep' || (this.stage === 'jump' && (c!.jump.phase === 'run' || c!.jump.phase === 'air')));
    this.sticks.setEnabled(live && !this.paused && !this.finishing);
    const ph = c?.jump.phase;
    this.sticks.highlight(!mine ? null : this.stage === 'prep' || ph === 'run' ? 'right' : ph === 'air' ? 'left' : null);
  }

  private render(dt: number): void {
    this.syncSticks();
    const s = this.scene3d;
    const c = this.cur;
    if (!s || !c) return;
    const j = c.jump;
    s.frame({
      dt,
      who: c.who,
      phase: j.phase,
      s: j.s,
      x: j.x,
      y: j.y,
      speed: j.speed,
      cameraEffects: this.ctx.settings.reducedEffects ? 'off' : this.ctx.settings.cameraEffects,
      touchedMules: j.touched,
    });
  }

  // ---------------- HUD ----------------

  private buildHud(): void {
    const top = el('div', 'hud-top lf-top');
    const pauseBtn = el('button', 'hud-btn hud-pause', '<span aria-hidden="true">❚❚</span>');
    pauseBtn.setAttribute('aria-label', 'Pausar');
    pauseBtn.dataset.testid = 'pause';
    pauseBtn.addEventListener('click', () => {
      this.ctx.audio.play('ui');
      this.pause();
    });
    const board = el('div', 'lf-board', '<span class="lf-main" data-testid="leapfrog-board"></span><span class="lf-sub"></span>');
    top.append(pauseBtn, board);
    const banner = el('div', 'hud-banner');
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    const meter = el('div', 'lf-meter hidden', '<span class="lf-meter-track"><i class="lf-meter-zone"></i><b class="lf-meter-dot"></b></span><span class="lf-meter-label">marca</span>');
    meter.dataset.testid = 'leapfrog-meter';
    const steer = el('div', 'lf-steer hidden', '<span>◀</span><small>DIREÇÃO para os lados</small><span>▶</span>');
    steer.setAttribute('aria-hidden', 'true');
    const card = el('div', 'lf-cardwrap hidden');
    card.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')?.dataset.act === 'go') this.startRun();
    });
    const fps = el('div', 'kite-fps hidden');
    fps.dataset.testid = 'fps';
    const pause = el(
      'div',
      'overlay pause-overlay hidden',
      `<div class="panel paper"><h2 class="pause-title">Pausa</h2>
        <button class="btn btn-primary" data-act="resume">Continuar</button>
        <button class="btn" data-act="restart">Recomeçar</button>
        <button class="btn btn-ghost" data-act="exit">Sair</button>
        <p class="small muted">Sair agora encerra sem recompensa.</p></div>`,
    );
    pause.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest('button')?.dataset.act;
      if (!act) return;
      this.ctx.audio.play(act === 'exit' ? 'back' : 'ui');
      if (act === 'resume') this.resume();
      if (act === 'restart') this.restart();
      if (act === 'exit') {
        this.cb.onCheckpoint?.(null);
        this.cb.onExit();
      }
    });
    this.root.append(top, banner, meter, steer, card, fps, pause);
    this.hud = {
      top,
      banner,
      meter,
      steer,
      card,
      fps,
      pause,
      main: board.querySelector('.lf-main')!,
      sub: board.querySelector('.lf-sub')!,
      dot: meter.querySelector('.lf-meter-dot')!,
      zone: meter.querySelector('.lf-meter-zone')!,
      meterLabel: meter.querySelector('.lf-meter-label')!,
      pauseTitle: pause.querySelector('.pause-title')!,
    };
    if (this.ctx.debug) fps.classList.remove('hidden');
  }

  private updateHud(): void {
    const m = this.match;
    const h = this.hud;
    if (this.variant === 'duel') {
      h.main.textContent = `VOCÊ ${m.total('human')} × ${m.total('bot')} ${(this.bot?.name ?? 'Perninha').toUpperCase()}`;
      h.sub.textContent = this.cur?.label ?? 'Fim';
    } else if (this.variant === 'distance') {
      h.main.textContent = `Fila: ${this.cur?.people ?? m.maxPeople()} pessoas`;
      h.sub.textContent = `Melhor até agora: ${m.maxPeople()}`;
    } else {
      const b = m.best();
      h.main.textContent = m.challenge?.name ?? 'Desafio';
      h.sub.textContent = `${this.cur?.label ?? ''}${b ? ` · melhor ${starStr(b.stars)}` : ''}`;
    }
  }

  /** Medidor de tempo: o ponto corre até a marca; a faixa verde é a janela boa. */
  private updateMeter(): void {
    const c = this.cur;
    const h = this.hud;
    if (!c || c.who !== 'human') {
      h.meter.classList.add('hidden');
      h.steer.classList.add('hidden');
      return;
    }
    const j = c.jump;
    const run = j.phase === 'run';
    h.meter.classList.toggle('hidden', !run);
    h.steer.classList.toggle('hidden', j.phase !== 'air');
    if (!run) return;
    const span = 4; // metros mostrados
    const pos = clamp(1 - j.toMark / span, 0, 1.08);
    h.dot.style.left = `${(pos / 1.08) * 100}%`;
    const winM = j.window * Math.max(1, j.speed) * 0.6;
    const zw = clamp(winM / span, 0.02, 0.5) / 1.08;
    h.zone.style.left = `${(1 / 1.08 - zw) * 100}%`;
    h.zone.style.width = `${zw * 2 * 100}%`;
    const near = j.toMark <= winM;
    h.meter.classList.toggle('now', near);
    let label = 'marca';
    if (j.throttle !== undefined) {
      const ratio = j.paceTarget / Math.max(0.1, j.vTarget);
      label = ratio < 0.88 ? 'marca · corra mais' : ratio > 1.12 ? 'marca · forte demais' : 'marca · ritmo bom';
    }
    h.meterLabel.textContent = near ? (j.throttle !== undefined ? 'SOLTE!' : 'PULE!') : label;
  }

  private showBanner(text: string, tone: 'good' | 'bad' | 'gold', sec: number): void {
    const b = this.hud.banner;
    b.textContent = text;
    b.className = `hud-banner show tone-${tone}`;
    this.bannerTimer = sec;
  }
  private tickBanner(dt: number): void {
    if (this.bannerTimer <= 0) return;
    this.bannerTimer -= dt;
    if (this.bannerTimer <= 0) this.hud.banner.classList.remove('show');
  }
  private tickFps(dt: number): void {
    this.fps.t += dt;
    this.fps.n++;
    if (this.fps.t >= 0.5) {
      this.fps.v = Math.round(this.fps.n / this.fps.t);
      debugState.fps = this.fps.v;
      this.fps.t = 0;
      this.fps.n = 0;
      const sc = this.scene3d ? ` · ${this.scene3d.q.level} · ${Math.round(this.scene3d.resolutionScale * 100)}%` : '';
      this.hud.fps.textContent = `${this.fps.v} FPS${sc}`;
    }
  }

  // ---------------- fim ----------------

  /** Debug: encerra já (conta o que foi jogado). */
  finishNow(): void {
    this.finish();
  }

  private finish(): void {
    if (this.finishing || this.destroyed) return;
    this.finishing = true;
    this.stage = 'done';
    this.hud.card.classList.add('hidden');
    this.hud.meter.classList.add('hidden');
    const m = this.match;
    const o = m.outcome();
    const mine = m.attempts.filter((a) => a.who === 'human');
    const best = m.best();
    const longest = Math.round(m.longest() * 100) / 100;
    const base = {
      matchId: this.config.matchId,
      gameId: this.config.gameId,
      mode: this.config.mode,
      rulesetId: this.config.ruleset.id,
      rulesetVersion: this.config.ruleset.version,
      durationMs: Math.round(this.time * 1000),
      finishedAt: Date.now(),
      variant: this.config.variant,
      outcome: o.outcome,
      tiebreak: o.tiebreak,
    };
    const records: Record<string, number> = {};
    if (longest > 0) records['leapfrog:jump'] = longest;
    if (best && best.score > 0) records['leapfrog:score'] = best.score;
    const stats = {
      attempts: mine.length,
      successes: mine.filter((a) => a.success).length,
      touches: mine.reduce((n, a) => n + a.touches, 0),
      bestScore: best?.score ?? 0,
    };
    let result: MatchResult;
    if (this.variant === 'challenge') {
      const ch = m.challenge!;
      const stars = best?.stars ?? 0;
      result = {
        ...base,
        scores: { [this.human.id]: best?.score ?? 0 },
        stats,
        rewardPoints: clamp(Math.round((best?.score ?? 0) / 10), 0, 10),
        records,
        stars: { challengeId: ch.id, stars },
        summary: {
          title: stars === 3 ? 'Perfeito!' : stars > 0 ? 'Desafio vencido!' : 'Não foi dessa vez',
          subtitle: `${ch.name} · ${starStr(stars)}`,
          lines: [
            { label: 'Melhor nota', value: `${best?.score ?? 0}/100` },
            { label: 'Estrelas', value: starStr(stars) },
            { label: 'Pulos certos', value: `${stats.successes} de ${stats.attempts}` },
            { label: 'Encostadas', value: String(stats.touches) },
          ],
        },
      };
    } else if (this.variant === 'duel') {
      const a = m.total('human');
      const b = m.total('bot');
      const name = this.bot?.name ?? 'Perninha';
      result = {
        ...base,
        scores: { [this.human.id]: a, [this.bot!.id]: b },
        stats: { ...stats, botSuccesses: m.attempts.filter((x) => x.who === 'bot' && x.success).length },
        rewardPoints: clamp(Math.round(a / 45), 0, 10),
        records,
        summary: {
          title: o.outcome === 'win' ? `Você venceu o ${name}!` : o.outcome === 'loss' ? `${name} levou essa` : 'Empate na rua',
          subtitle: o.tiebreak ? 'Pontos iguais: desempate pelos pulos sem encostar.' : `${this.rules.duelRows.length} rodadas, fila crescendo.`,
          lines: [
            { label: 'Pontos', value: `${a} × ${b}` },
            { label: 'Seus pulos certos', value: `${stats.successes} de ${stats.attempts}` },
            { label: `Pulos certos do ${name}`, value: String(m.attempts.filter((x) => x.who === 'bot' && x.success).length) },
            { label: 'Melhor nota', value: `${stats.bestScore}/100` },
          ],
        },
      };
    } else {
      const people = m.maxPeople();
      if (people > 0) records['leapfrog:people'] = people;
      result = {
        ...base,
        scores: { [this.human.id]: people },
        stats: { ...stats, maxPeople: people },
        rewardPoints: clamp(stats.successes, 0, 10),
        records,
        summary: {
          title: people > 0 ? `Você pulou ${people} pessoas!` : 'Tente de novo',
          subtitle: 'Modo Distância: a fila cresce até o primeiro erro.',
          lines: [
            { label: 'Maior fila', value: `${people} pessoas` },
            { label: 'Pulo mais longo', value: `${longest.toFixed(2)} m` },
            { label: 'Pulos certos', value: String(stats.successes) },
          ],
        },
      };
    }
    this.ctx.audio.play(o.outcome === 'win' ? 'win' : o.outcome === 'loss' ? 'loss' : 'draw');
    this.showBanner(result.summary!.title, o.outcome === 'win' ? 'gold' : o.outcome === 'loss' ? 'bad' : 'good', 2);
    this.cb.onCheckpoint?.(null);
    window.setTimeout(() => {
      if (!this.destroyed) this.cb.onFinish(result);
    }, 1300);
  }
}
