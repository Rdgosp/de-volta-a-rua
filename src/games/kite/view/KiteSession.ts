import { debugState } from '../../../debug/debugState';
import type { Difficulty, GameSession, GameSessionCallbacks, MatchConfiguration, MatchResult, SessionContext } from '../../../core/contracts';
import { NANDO, NandoBrain } from '../ai/nando';
import { getKite, KITE_LOOKS } from '../equipment/catalog';
import { KiteMatch, skySnapshot, type Flyer, type KiteMatchEvent } from '../gameplay/KiteMatch';
import { DT, type KitePilot, type KiteTraits } from '../physics/kitePhysics';
import type { KiteRuleParams } from '../rules/rulesets';
import { KiteScene3D } from '../scene/KiteScene3D';

/**
 * Sessão jogável da Pipa: cena 3D em primeira pessoa + HUD em DOM + controles de uma mão.
 *
 * Controles (uma mão só):
 *  - arrastar em qualquer lugar = direção (lados vira, cima sobe, baixo mergulha);
 *  - segurar PUXAR = recolhe linha; soltar = dá linha. Dá para apertar PUXAR e arrastar a partir
 *    dele com o mesmo dedo (puxa e dirige ao mesmo tempo);
 *  - teclado: setas/WASD + Espaço.
 */

const el = (tag: string, cls: string, html = ''): HTMLElement => {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

interface TutorialStep {
  title: string;
  text: string;
  done: (s: KiteSession) => boolean;
  button?: string;
}

const TUTORIAL: TutorialStep[] = [
  { title: 'Subir a pipa', text: 'Segure <b>PUXAR</b> para a pipa subir. Se demorar, a gente ajuda.', done: (s) => s.mine.kite.phase === 'flying' },
  { title: 'Virar', text: 'Arraste o dedo para os <b>lados</b> para virar a pipa.', done: (s) => s.tutorialHold.x > 0.6 },
  { title: 'Subir e mergulhar', text: 'Arraste para <b>cima</b> para subir e para <b>baixo</b> para mergulhar.', done: (s) => s.tutorialHold.y > 0.6 },
  {
    title: 'Dar e recolher linha',
    text: 'Solte <b>PUXAR</b> para dar linha e segure para recolher. Linha <b>vermelha</b> = esticada demais: solte um pouco!',
    done: (s) => s.tutorialHold.line > 6,
  },
];

export function createKiteSession(host: HTMLElement, config: MatchConfiguration, cb: GameSessionCallbacks, ctx: SessionContext): GameSession {
  return new KiteSession(host, config, cb, ctx);
}

export class KiteSession implements GameSession {
  readonly config: MatchConfiguration;
  match!: KiteMatch;
  private root: HTMLElement;
  private scene3d: KiteScene3D | null = null;
  private brain: NandoBrain | null = null;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private paused = false;
  private finishing = false;
  private debugHandle: import('../../../debug/debugState').DebugSessionHandle | null = null;
  private destroyed = false;
  private training: boolean;
  private rules: KiteRuleParams;
  private hud: Record<string, HTMLElement> = {};
  private bannerTimer = 0;
  private steer = { x: 0, y: 0 };
  private keys = new Set<string>();
  private pointers = new Map<number, { kind: 'steer' | 'pull'; ox: number; oy: number }>();
  private pullKey = false;
  private windTimer = 0;
  private reelTimer = 0;
  private lastLine = 0;
  private fps = { t: 0, n: 0, v: 0 };
  /** Intro interativa (primeira partida): um voo de treino guiado antes do duelo. */
  private intro = false;
  private tutorialIndex = -1;
  tutorialHold = { x: 0, y: 0, line: 0 };
  private lastTick = -1;

  constructor(
    host: HTMLElement,
    config: MatchConfiguration,
    private cb: GameSessionCallbacks,
    private ctx: SessionContext,
  ) {
    this.config = config;
    this.training = config.variant === 'training';
    this.rules = config.ruleset.params as unknown as KiteRuleParams;
    this.root = el('div', 'mode-scene kite-scene');
    this.root.dataset.testid = 'kite-scene';
    host.appendChild(this.root);
    const looks = [KITE_LOOKS[getKite(this.human.equipmentId).look ?? 'traditional'] ?? KITE_LOOKS.traditional];
    if (!this.training) looks.push(KITE_LOOKS.nando);
    try {
      this.scene3d = new KiteScene3D(this.root, ctx.settings, looks, config.seed);
    } catch (err) {
      console.error(err);
      this.root.append(el('div', 'mode-loading', '<p>Seu aparelho não conseguiu abrir o 3D da pipa.</p>'));
    }
    this.buildHud();
    if (ctx.debug) {
      this.debugHandle = {
        restart: () => this.restart(),
        info: () => ({ game: 'kite', variant: this.config.variant, time: Math.round(this.match?.time ?? 0), fps: this.fps.v }),
        finishNow: () => this.finish(),
      };
      debugState.session = this.debugHandle;
    }
    this.newMatch(config.tutorial);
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
  get mine(): Flyer {
    return this.match.player;
  }

  private traitsOf(equipmentId: string): KiteTraits {
    return (getKite(equipmentId) as unknown as { traits: KiteTraits }).traits;
  }
  private pilotOf(attrs: Record<string, number>): KitePilot {
    return { control: attrs.control ?? 48, stability: attrs.stability ?? 48, lineHandling: attrs.lineHandling ?? 48 };
  }

  private newMatch(withIntro: boolean): void {
    const assist = Number((this.config.options as { assist?: number } | undefined)?.assist ?? 0.3);
    this.intro = withIntro;
    const training = this.training || withIntro;
    const h = this.human;
    const b = this.bot;
    this.match = new KiteMatch({
      rules: this.rules,
      seed: this.config.seed,
      training,
      player: { name: h.name, traits: this.traitsOf(h.equipmentId), pilot: this.pilotOf(h.attributes), assist: withIntro ? Math.max(assist, 0.8) : assist },
      opponent: !training && b ? { name: b.name, traits: this.traitsOf(b.equipmentId), pilot: this.pilotOf(b.attributes) } : undefined,
    });
    this.brain = !training && b ? new NandoBrain(NANDO[(b.difficulty ?? 'normal') as Difficulty], this.config.seed) : null;
    this.acc = 0;
    this.finishing = false;
    this.lastLine = this.match.player.kite.line;
    this.tutorialIndex = withIntro ? 0 : -1;
    this.tutorialHold = { x: 0, y: 0, line: 0 };
    this.lastTick = -1;
    this.root.classList.toggle('is-training', training);
    this.root.classList.toggle('is-intro', withIntro);
    this.updateCoach();
    this.updateHud(true);
    if (!training) {
      this.ctx.audio.play('duelStart');
      this.showBanner('Duelo Aéreo! 90 segundos', 'gold', 1.6);
    }
  }

  // ---------------- ciclo de vida ----------------

  pause(auto = false): void {
    if (this.paused || this.finishing || this.destroyed) return;
    this.paused = true;
    this.hud.pause.classList.remove('hidden');
    this.hud.pauseTitle.textContent = auto ? 'Jogo pausado' : 'Pausa';
    this.ctx.audio.stopWind();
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
    this.newMatch(false);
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
    this.ctx.audio.stopWind();
    this.scene3d?.dispose();
    this.scene3d = null;
    this.root.remove();
  }
  private onVis = () => {
    if (document.visibilityState === 'hidden') this.pause(true);
  };

  // ---------------- entrada ----------------

  private bindInput(): void {
    const R = () => Math.max(60, Math.min(window.innerWidth, window.innerHeight) * 0.16);
    const area = this.root;
    const down = (kind: 'steer' | 'pull') => (e: PointerEvent) => {
      if (this.paused || this.finishing) return;
      if (kind === 'steer' && (e.target as HTMLElement).closest('button, .kite-coach-card, .pause-overlay')) return;
      this.ctx.audio.unlock();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      } catch {
        /* ponteiro sintético/já solto: segue sem captura */
      }
      this.pointers.set(e.pointerId, { kind, ox: e.clientX, oy: e.clientY });
      if (kind === 'pull') this.hud.pull.classList.add('active');
      e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const r = R();
      this.steer.x = clamp((e.clientX - p.ox) / r, -1, 1);
      this.steer.y = clamp(-(e.clientY - p.oy) / r, -1, 1);
      this.hud.stick.style.transform = `translate(${this.steer.x * 26}px, ${-this.steer.y * 26}px)`;
    };
    const up = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return;
      if (![...this.pointers.values()].some((p) => p.kind === 'pull')) this.hud.pull.classList.remove('active');
      if (this.pointers.size === 0) {
        this.steer.x = 0;
        this.steer.y = 0;
        this.hud.stick.style.transform = '';
      }
    };
    area.addEventListener('pointerdown', down('steer'));
    this.hud.pull.addEventListener('pointerdown', down('pull'));
    for (const t of [area, this.hud.pull]) {
      t.addEventListener('pointermove', move);
      t.addEventListener('pointerup', up);
      t.addEventListener('pointercancel', up);
    }
    this.hud.pull.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return this.paused ? this.resume() : this.pause();
    if (e.code === 'Space') {
      this.pullKey = true;
      this.hud.pull.classList.add('active');
      e.preventDefault();
    }
    this.keys.add(e.key.toLowerCase());
  };
  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space') {
      this.pullKey = false;
      this.hud.pull.classList.remove('active');
    }
    this.keys.delete(e.key.toLowerCase());
  };
  private onBlur = () => {
    this.keys.clear();
    this.pullKey = false;
    this.pointers.clear();
    this.steer = { x: 0, y: 0 };
  };

  private currentInput() {
    const k = this.keys;
    let x = this.steer.x;
    let y = this.steer.y;
    if (k.has('arrowleft') || k.has('a')) x = -1;
    if (k.has('arrowright') || k.has('d')) x = 1;
    if (k.has('arrowup') || k.has('w')) y = 1;
    if (k.has('arrowdown') || k.has('s')) y = -1;
    const pull = this.pullKey || [...this.pointers.values()].some((p) => p.kind === 'pull');
    return { x, y, pull };
  }

  // ---------------- laço ----------------

  private loop = (now: number) => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    const running = !this.paused && !this.finishing && !this.coachBlocking();
    if (running) {
      this.acc += dt;
      const inp = this.currentInput();
      while (this.acc >= DT) {
        this.acc -= DT;
        const m = this.match;
        m.player.input = inp;
        if (this.brain && m.opponent) m.opponent.input = this.brain.decide(skySnapshot(m, m.opponent), DT);
        m.step(DT);
        if (this.intro && this.tutorialIndex >= 0) this.trackTutorial(inp);
        for (const ev of m.drainEvents()) this.onEvent(ev);
        if (m.ended) break;
      }
      this.audioFrame(dt, inp.pull);
    } else this.acc = 0;
    this.render(dt);
    this.updateHud(false);
    this.tickBanner(dt);
    if (this.ctx.debug) this.tickFps(dt);
  };

  private render(dt: number): void {
    const s = this.scene3d;
    if (!s) return;
    const m = this.match;
    const line = m.player.kite.line;
    const reel = clamp((this.lastLine - line) / Math.max(1e-3, dt) / 6, -1, 1);
    this.lastLine = line;
    s.frame({
      dt: this.paused ? 0 : dt,
      windX: m.wind.gustAt(m.wind.t) * 3,
      flyers: m.flyers.map((f) => ({
        pos: m.position(f),
        anchor: f.anchor,
        heading: f.kite.heading,
        wobble: f.kite.wobble,
        tension: f.kite.tension,
        shaken: f.shaken,
        visible: true,
      })),
      pulling: m.player.kite.pulling,
      reel: this.paused ? 0 : reel,
      cameraEffects: this.ctx.settings.reducedEffects ? 'off' : this.ctx.settings.cameraEffects,
    });
    // seta para a pipa do Nando quando fora da tela
    const opp = m.opponent;
    if (opp) {
      const p = s.project(m.position(opp));
      const off = p.behind || p.x < 0.04 || p.x > 0.96 || p.y < 0.1 || p.y > 0.9;
      this.hud.arrow.classList.toggle('hidden', !off);
      if (off) {
        let x = p.x;
        let y = p.y;
        if (p.behind) {
          x = 1 - x;
          y = 0.9;
        }
        this.hud.arrow.style.left = `${clamp(x, 0.06, 0.94) * 100}%`;
        this.hud.arrow.style.top = `${clamp(y, 0.16, 0.86) * 100}%`;
      }
    }
  }

  private audioFrame(dt: number, pulling: boolean): void {
    const m = this.match;
    this.windTimer -= dt;
    if (this.windTimer <= 0) {
      this.windTimer = 0.12;
      const level = clamp(m.wind.speedAt(m.wind.t, 1) / (this.rules.physics.wind * 1.5), 0.15, 1);
      this.ctx.audio.setWind(level, m.player.kite.tension);
    }
    this.reelTimer -= dt;
    if (this.reelTimer <= 0 && m.player.kite.phase === 'flying') {
      this.reelTimer = 0.22;
      const changing = pulling ? m.player.kite.line > this.rules.physics.lineMin + 0.2 : m.player.kite.line < this.rules.physics.lineMax - 0.2;
      if (changing) this.ctx.audio.play('reel', pulling ? 0.35 : 0.2);
    }
    if (!this.training && !this.intro && Number.isFinite(m.remaining)) {
      const sec = Math.ceil(m.remaining);
      if (sec <= 5 && sec !== this.lastTick && sec > 0) {
        this.lastTick = sec;
        this.ctx.audio.play('tick');
      }
    }
  }

  private onEvent(ev: KiteMatchEvent): void {
    const s = this.ctx.settings;
    switch (ev.type) {
      case 'launched':
        if (ev.who === 'p1') {
          this.ctx.audio.play('paper');
          this.showBanner('A pipa subiu!', 'good', 1.1);
        }
        break;
      case 'clash': {
        const c = ev.clash;
        const mine = c.winner === 'p1';
        this.ctx.audio.play('clash', 0.5 + Math.min(0.5, c.delta / 3));
        this.scene3d?.burst(c.at, c.delta > 1);
        if (s.vibration) this.ctx.vibrate(mine ? 20 : [30, 40, 30]);
        const why = c.reasons.length ? ` (${c.reasons.slice(0, 2).join(', ')})` : '';
        this.showBanner(mine ? `Você ganhou o encontro!${why}` : `${this.match.opponent?.name ?? 'Ele'} ganhou o encontro${why}`, mine ? 'good' : 'bad', 1.8);
        break;
      }
      case 'spin':
        if (ev.who === 'p1') this.showBanner('Pipa rodando! Solte PUXAR para ela se acalmar', 'bad', 1.6);
        break;
      case 'down':
        if (ev.who === 'p1') {
          this.ctx.audio.play('paper', 0.3);
          this.showBanner('Caiu no telhado. Ela volta para a sua mão.', 'bad', 1.8);
        }
        break;
      case 'end':
        this.finish();
        break;
    }
  }

  // ---------------- tutorial (intro) ----------------

  private coachBlocking(): boolean {
    return this.intro && this.tutorialIndex >= TUTORIAL.length;
  }

  private trackTutorial(inp: { x: number; y: number; pull: boolean }): void {
    const h = this.tutorialHold;
    if (Math.abs(inp.x) > 0.5) h.x += DT;
    if (Math.abs(inp.y) > 0.5) h.y += DT;
    h.line += Math.abs(this.match.player.kite.line - (this._prevLine ?? this.match.player.kite.line));
    this._prevLine = this.match.player.kite.line;
    const step = TUTORIAL[this.tutorialIndex];
    if (step && step.done(this)) {
      this.tutorialIndex++;
      this.ctx.audio.play('point', 0.4);
      this.updateCoach();
    }
  }
  private _prevLine: number | null = null;

  private updateCoach(): void {
    const c = this.hud.coach;
    if (!this.intro || this.tutorialIndex < 0) {
      c.classList.add('hidden');
      return;
    }
    c.classList.remove('hidden');
    const n = TUTORIAL.length;
    if (this.tutorialIndex < n) {
      const st = TUTORIAL[this.tutorialIndex];
      c.innerHTML = `<div class="kite-coach-card paper" data-testid="kite-coach"><span class="kite-coach-step">${this.tutorialIndex + 1}/${n + 1}</span><h3>${st.title}</h3><p>${st.text}</p><button class="btn btn-ghost btn-small" data-act="skip" data-testid="kite-coach-skip">Pular explicação</button></div>`;
    } else {
      const duel = !this.training;
      c.innerHTML = `<div class="kite-coach-card paper" data-testid="kite-coach"><span class="kite-coach-step">${n + 1}/${n + 1}</span><h3>${duel ? 'Agora é o duelo' : 'Pronto!'}</h3><p>${
        duel
          ? 'Quando as pipas se encontram, ganha quem estiver <b>por cima</b>, chegar <b>de frente</b> e <b>puxar na hora</b>. Quem perde o encontro perde firmeza. É tudo de brincadeira: ninguém corta nada.'
          : 'Treine à vontade. Quando quiser parar, use o botão de pausa.'
      }</p><button class="btn btn-primary" data-act="go" data-testid="kite-coach-go">${duel ? 'Começar o duelo' : 'Entendi'}</button></div>`;
    }
  }

  private endIntro(): void {
    this.intro = false;
    this.tutorialIndex = -1;
    this.hud.coach.classList.add('hidden');
    if (this.training) {
      this.root.classList.remove('is-intro');
      return;
    }
    this.newMatch(false);
  }

  // ---------------- HUD ----------------

  private buildHud(): void {
    const top = el('div', 'hud-top kite-top');
    const pauseBtn = el('button', 'hud-btn hud-pause', '<span aria-hidden="true">❚❚</span>');
    pauseBtn.setAttribute('aria-label', 'Pausar');
    pauseBtn.dataset.testid = 'pause';
    pauseBtn.addEventListener('click', () => {
      this.ctx.audio.play('ui');
      this.pause();
    });
    const oppName = (this.bot?.name ?? 'Nando').toUpperCase();
    const board = el(
      'div',
      'kite-board',
      `<div class="kb-side kb-me"><span class="kb-name">VOCÊ</span><span class="kb-bar"><i data-testid="kite-firm-me"></i></span></div>
       <div class="kb-mid"><span class="kb-clock" data-testid="kite-timer">1:30</span><span class="kb-sub"></span></div>
       <div class="kb-side kb-bot"><span class="kb-bar"><i data-testid="kite-firm-bot"></i></span><span class="kb-name">${oppName}</span></div>`,
    );
    const adv = el('div', 'kite-adv', '<span class="kite-adv-track"><i></i></span><span class="kite-adv-label"></span>');
    adv.dataset.testid = 'kite-adv';
    top.append(pauseBtn, board);
    const banner = el('div', 'hud-banner');
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    const stats = el('div', 'kite-stats', '<span data-k="alt">0 m</span><span data-k="line">0 m de linha</span><span class="kite-tension"><i></i></span>');
    stats.dataset.testid = 'kite-stats';
    const pull = el('button', 'kite-pull', '<span>PUXAR</span><small>segure</small>');
    pull.dataset.testid = 'kite-pull';
    pull.setAttribute('aria-label', 'Puxar (segure para recolher a linha)');
    pull.classList.toggle('left', this.ctx.settings.handedness === 'left');
    const stickWrap = el('div', 'kite-stick', '<i></i>');
    stickWrap.setAttribute('aria-hidden', 'true');
    const arrow = el('div', 'kite-arrow hidden', '🪁');
    arrow.setAttribute('aria-hidden', 'true');
    const fps = el('div', 'kite-fps hidden');
    fps.dataset.testid = 'fps';
    const pause = el(
      'div',
      'overlay pause-overlay hidden',
      `<div class="panel paper"><h2 class="pause-title">Pausa</h2>
        <button class="btn btn-primary" data-act="resume">Continuar</button>
        <button class="btn kite-only-duel" data-act="restart">Recomeçar</button>
        <button class="btn kite-only-training" data-act="finish" data-testid="kite-finish-training">Encerrar treino</button>
        <button class="btn btn-ghost" data-act="exit">Sair</button>
        <p class="small muted kite-only-duel">Sair agora encerra o duelo sem recompensa.</p></div>`,
    );
    pause.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest('button')?.dataset.act;
      if (!act) return;
      this.ctx.audio.play(act === 'exit' ? 'back' : 'ui');
      if (act === 'resume') this.resume();
      if (act === 'restart') this.restart();
      if (act === 'finish') {
        this.resume();
        // na explicação antes do duelo, "encerrar" só pula para o duelo (nunca gera resultado de treino)
        if (this.intro && !this.training) this.endIntro();
        else if (this.training) this.finish(); // duelo só termina pelo relógio ou por firmeza
      }
      if (act === 'exit') {
        this.cb.onCheckpoint?.(null);
        this.cb.onExit();
      }
    });
    const coach = el('div', 'kite-coach hidden');
    coach.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest('button')?.dataset.act;
      if (act === 'skip' || act === 'go') {
        this.ctx.audio.play('ui');
        this.endIntro();
      }
    });
    this.root.append(top, adv, banner, stats, stickWrap, pull, arrow, fps, coach, pause);
    this.hud = {
      top,
      banner,
      pause,
      coach,
      pull,
      arrow,
      fps,
      adv,
      advFill: adv.querySelector('.kite-adv-track i')!,
      advLabel: adv.querySelector('.kite-adv-label')!,
      stick: stickWrap.querySelector('i')!,
      pauseTitle: pause.querySelector('.pause-title')!,
      clock: board.querySelector('.kb-clock')!,
      sub: board.querySelector('.kb-sub')!,
      firmMe: board.querySelector('[data-testid="kite-firm-me"]')!,
      firmBot: board.querySelector('[data-testid="kite-firm-bot"]')!,
      alt: stats.querySelector('[data-k="alt"]')!,
      line: stats.querySelector('[data-k="line"]')!,
      tension: stats.querySelector('.kite-tension i')!,
    };
    if (this.ctx.debug) fps.classList.remove('hidden');
  }

  private updateHud(force: boolean): void {
    const m = this.match;
    const me = m.player;
    const opp = m.opponent;
    const training = !opp;
    const h = this.hud;
    if (training) {
      h.clock.textContent = this.intro ? 'Treino' : `${Math.round(me.kite.maxHeight)} m`;
      h.sub.textContent = this.intro ? '' : 'maior altura';
    } else {
      const r = Math.ceil(m.remaining);
      const txt = `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
      if (force || h.clock.textContent !== txt) h.clock.textContent = txt;
      h.clock.classList.toggle('urgent', r <= 10);
      h.sub.textContent = `${m.score(me)} × ${m.score(opp)}`;
      h.firmMe.style.width = `${me.firmness}%`;
      h.firmBot.style.width = `${opp.firmness}%`;
      // vantagem agora (mesma conta do encontro, só leitura)
      const flying = me.kite.phase === 'flying' && opp.kite.phase === 'flying';
      if (flying) {
        const a = m.advantage(me, opp);
        const b = m.advantage(opp, me);
        const d = clamp((a.total - b.total) / 3, -1, 1);
        h.advFill.style.transform = `scaleX(${Math.abs(d)})`;
        h.advFill.style.transformOrigin = d >= 0 ? 'left center' : 'right center';
        h.adv.classList.toggle('mine', d > 0.05);
        h.adv.classList.toggle('theirs', d < -0.05);
        const pa = m.position(me);
        const pb = m.position(opp);
        const dist = Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z);
        let label = d > 0.05 ? 'Vantagem sua' : d < -0.05 ? `Vantagem do ${opp.name}` : 'Equilibrado';
        if (a.height > 0.2) label += ' · por cima';
        if (dist < this.rules.duel.engageRadius * 2.2 && !me.kite.pulling) label = 'Chegando! PUXE agora';
        h.advLabel.textContent = label;
      } else h.advLabel.textContent = '';
    }
    const alt = Math.round(m.height(me));
    h.alt.textContent = `${alt} m`;
    h.line.textContent = `${Math.round(me.kite.line)} m de linha`;
    h.tension.style.width = `${Math.round(clamp(me.kite.tension, 0, 1) * 100)}%`;
    h.tension.parentElement!.classList.toggle('hot', me.kite.tension > 0.85);
    const hand = me.kite.phase === 'hand' || me.kite.phase === 'launch';
    h.pull.classList.toggle('pulse', hand);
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

  private finish(): void {
    if (this.finishing || this.destroyed) return;
    this.finishing = true;
    const m = this.match;
    const me = m.player;
    const opp = m.opponent;
    this.ctx.audio.stopWind();
    let result: MatchResult;
    const base = {
      matchId: this.config.matchId,
      gameId: this.config.gameId,
      mode: this.config.mode,
      rulesetId: this.config.ruleset.id,
      rulesetVersion: this.config.ruleset.version,
      durationMs: Math.round(m.time * 1000),
      finishedAt: Date.now(),
      variant: this.config.variant,
    };
    if (!opp) {
      const maxH = Math.round(me.kite.maxHeight);
      result = {
        ...base,
        outcome: 'draw',
        scores: { [this.human.id]: maxH },
        stats: { maxHeight: maxH, airTime: Math.round(me.kite.airTime) },
        tiebreak: false,
        rewardPoints: 0,
        records: { 'kite:height': maxH },
        summary: {
          title: 'Treino encerrado',
          subtitle: 'Treino não dá Tostões, mas conta para a maestria.',
          lines: [
            { label: 'Maior altura', value: `${maxH} m` },
            { label: 'Tempo no ar', value: `${Math.round(me.kite.airTime)} s` },
          ],
        },
      };
      this.ctx.audio.play('point');
    } else {
      const o = m.outcome();
      const outcome = o.winner === 'p1' ? 'win' : o.winner === 'p2' ? 'loss' : 'draw';
      const sMe = m.score(me);
      const sOp = m.score(opp);
      const byFirm = m.ended === 'firmness';
      const title = outcome === 'win' ? 'Você dominou o céu!' : outcome === 'loss' ? `${opp.name} levou essa` : 'Empate no céu';
      const subtitle = byFirm
        ? outcome === 'win'
          ? `A pipa do ${opp.name} perdeu toda a firmeza.`
          : 'Sua pipa perdeu toda a firmeza.'
        : o.tiebreak && o.tiebreak !== 'empate'
          ? `Pontos iguais: desempate por ${o.tiebreak}.`
          : 'Fim dos 90 segundos.';
      result = {
        ...base,
        outcome,
        scores: { [this.human.id]: sMe, [this.bot!.id]: sOp },
        stats: {
          clashesWon: me.clashesWon,
          clashesLost: opp.clashesWon,
          secondsAbove: Math.round(me.secondsAbove),
          firmness: Math.round(me.firmness),
          maxHeight: Math.round(me.kite.maxHeight),
        },
        tiebreak: !!o.tiebreak,
        rewardPoints: clamp(Math.round(me.clashesWon * 1.5 + me.secondsAbove / 12), 0, 10),
        records: { 'kite:clashes': me.clashesWon, 'kite:score': sMe },
        summary: {
          title,
          subtitle,
          lines: [
            { label: 'Pontos', value: `${sMe} × ${sOp}` },
            { label: 'Encontros vencidos', value: `${me.clashesWon} × ${opp.clashesWon}` },
            { label: 'Tempo por cima', value: `${Math.round(me.secondsAbove)} s` },
            { label: 'Firmeza no fim', value: `${Math.round(me.firmness)}%` },
          ],
        },
      };
      this.ctx.audio.play(outcome === 'win' ? 'win' : outcome === 'loss' ? 'loss' : 'draw');
      this.showBanner(title, outcome === 'win' ? 'gold' : outcome === 'loss' ? 'bad' : 'good', 2);
    }
    this.cb.onCheckpoint?.(null);
    window.setTimeout(() => {
      if (!this.destroyed) this.cb.onFinish(result);
    }, 1300);
  }
}
