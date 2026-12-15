import type { GameSession, GameSessionCallbacks, MatchConfiguration, SessionContext } from '../../../core/contracts';
import { debugState } from '../../../debug/debugState';
import { MatchController, type MatchEvent, type MatchSnapshot } from '../gameplay/MatchController';
import { computeAimPreview } from '../gameplay/aimPreview';
import { rng, rollDistance, speedForPower } from '../gameplay/launch';
import { planShot, BOT_PERSONAS, type BotPlan } from '../ai/bot';
import { DEFAULT_PHYSICS } from '../physics/config';
import { FIELD } from '../rules/field';
import { MarblesRenderer, type AimVisual } from '../render/Renderer';
import { toWorld } from '../render/background';

export interface MarblesCheckpoint {
  v: 1;
  config: MatchConfiguration;
  snapshot: MatchSnapshot;
  savedAt: number;
}

type Mode = 'idle' | 'aim' | 'place';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};

/**
 * Cena jogável: canvas + HUD em HTML. Liga entrada (Pointer Events), física, bot,
 * áudio, tutorial, pausa e retomada. Não conhece moedas nem XP (isso é do núcleo).
 */
export class MarblesScene implements GameSession {
  config: MatchConfiguration;
  private match!: MatchController;
  private root: HTMLDivElement;
  private renderer: MarblesRenderer;
  private raf = 0;
  private last = 0;
  private paused = false;
  private destroyed = false;
  private finishing = false;
  private mode: Mode = 'idle';
  private pointerId: number | null = null;
  private start = { x: 0, y: 0 };
  private aim: AimVisual | null = null;
  private botTimer = 0;
  private botAnim: { plan: BotPlan; t: number; startX: number } | null = null;
  private botRand: () => number;
  private unsub: (() => void) | null = null;
  private hud: Record<string, HTMLElement> = {};
  private bannerTimer = 0;
  private lastTickSecond = -1;
  private fpsAcc = { t: 0, n: 0 };
  private tutorialStep = -1;
  private coachOpen = false;
  private resizeObs: ResizeObserver | null = null;
  private onVis = () => {
    if (document.visibilityState === 'hidden') this.pause(true);
  };

  constructor(
    host: HTMLElement,
    config: MatchConfiguration,
    private cb: GameSessionCallbacks,
    private ctx: SessionContext,
  ) {
    this.config = config;
    this.botRand = rng(config.seed ^ 0x9e3779b9);
    this.root = el('div', 'marbles-scene');
    host.appendChild(this.root);
    const params = config.ruleset.params as { triangleSide: number };
    this.renderer = new MarblesRenderer(this.root, params.triangleSide);
    this.renderer.reducedEffects = ctx.settings.reducedEffects;
    this.buildHud();
    this.bindInput();
    this.newMatch(config, ctx.resume as MarblesCheckpoint | undefined);
    this.layout();
    this.resizeObs = new ResizeObserver(() => this.layout());
    this.resizeObs.observe(this.root);
    document.addEventListener('visibilitychange', this.onVis);
    this.ctx.audio.setScene('match');
    debugState.session = {
      restart: () => this.restart(),
      info: () => this.info(),
      finishNow: (o) => this.finishNow(o),
    };
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------- ciclo de vida ----------

  private newMatch(config: MatchConfiguration, resume?: MarblesCheckpoint): void {
    this.unsub?.();
    this.config = config;
    this.match = new MatchController(config, { ...DEFAULT_PHYSICS, ...debugState.physics });
    if (resume && resume.snapshot && resume.config?.matchId === config.matchId) {
      try {
        this.match.restore(resume.snapshot);
      } catch {
        /* snapshot inválido: começa do zero */
      }
    }
    this.unsub = this.match.on((e) => this.onEvent(e));
    this.finishing = false;
    this.mode = 'idle';
    this.aim = null;
    this.botAnim = null;
    this.renderer.setTriangleSide(this.match.params.triangleSide);
    this.updateHud(true);
    this.tutorialStep = config.tutorial ? 0 : -1;
    this.beginTurn(resume ? 'Partida retomada' : undefined);
  }

  pause(auto = false): void {
    if (this.paused || this.match.phase === 'finished' || this.destroyed) return;
    this.paused = true;
    this.cancelAim();
    this.ctx.audio.setRolling(0);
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
    const id = `${this.config.matchId.split('~')[0]}~${Math.floor(Math.random() * 1e9).toString(36)}`;
    const cfg: MatchConfiguration = { ...this.config, matchId: id, seed: (Math.random() * 2 ** 31) | 0, tutorial: false };
    this.cb.onCheckpoint?.(null);
    this.newMatch(cfg);
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.unsub?.();
    this.resizeObs?.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    clearTimeout(this.bannerTimer);
    this.ctx.audio.setRolling(0);
    if (debugState.session?.info === undefined || debugState.session) debugState.session = null;
    this.root.remove();
  }

  private layout(): void {
    const top = this.hud.top.getBoundingClientRect().height || 64;
    const bottom = this.hud.bottom.getBoundingClientRect().height || 36;
    this.renderer.hudTop = top + 4;
    this.renderer.hudBottom = bottom + 4;
    this.renderer.resize();
    this.placeCoachHand();
  }

  // ---------- HUD ----------

  private buildHud(): void {
    const top = el('div', 'hud-top');
    const pauseBtn = el('button', 'hud-btn hud-pause', '<span aria-hidden="true">❚❚</span>');
    pauseBtn.setAttribute('aria-label', 'Pausar');
    pauseBtn.dataset.testid = 'pause';
    pauseBtn.addEventListener('click', () => {
      this.ctx.audio.play('ui');
      this.pause();
    });
    const human = this.config.participants.find((p) => p.kind === 'human')!;
    const bot = this.config.participants.find((p) => p.kind === 'bot')!;
    const board = el(
      'div',
      'scoreboard',
      `<div class="sb-side sb-human" data-id="${human.id}"><span class="sb-name">VOCÊ</span><span class="sb-score" data-testid="score-human">0</span></div>
       <div class="sb-mid"><span class="sb-clock" data-testid="clock">2:00</span><span class="sb-sub"></span></div>
       <div class="sb-side sb-bot" data-id="${bot.id}"><span class="sb-score" data-testid="score-bot">0</span><span class="sb-name">${bot.name.toUpperCase()}</span></div>`,
    );
    top.append(pauseBtn, board);
    const banner = el('div', 'hud-banner hidden');
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    const bottom = el('div', 'hud-bottom', '<span class="hud-hint"></span><span class="hud-left"></span>');
    const pause = el(
      'div',
      'overlay pause-overlay hidden',
      `<div class="panel paper"><h2 class="pause-title">Pausa</h2>
        <button class="btn btn-primary" data-act="resume">Continuar</button>
        <button class="btn" data-act="restart">Recomeçar partida</button>
        <button class="btn btn-ghost" data-act="exit">Sair da partida</button>
        <p class="small muted">Sair agora encerra a partida sem recompensa.</p></div>`,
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
    const coach = el('div', 'coach hidden');
    this.root.append(top, banner, bottom, pause, coach);
    this.hud = {
      top,
      bottom,
      banner,
      pause,
      coach,
      pauseTitle: pause.querySelector('.pause-title')!,
      human: board.querySelector('.sb-human')!,
      bot: board.querySelector('.sb-bot')!,
      scoreHuman: board.querySelector('[data-testid="score-human"]')!,
      scoreBot: board.querySelector('[data-testid="score-bot"]')!,
      clock: board.querySelector('.sb-clock')!,
      sub: board.querySelector('.sb-sub')!,
      hint: bottom.querySelector('.hud-hint')!,
      left: bottom.querySelector('.hud-left')!,
    };
  }

  private updateHud(force = false): void {
    const m = this.match;
    const h = m.human.id;
    const b = m.players.find((p) => p.id !== h)!.id;
    const board = m.tiebreak ? m.tbScores : m.scores;
    const hs = String(m.tiebreak ? `${m.scores[h]}+${board[h]}` : board[h]);
    const bs = String(m.tiebreak ? `${m.scores[b]}+${board[b]}` : board[b]);
    if (force || this.hud.scoreHuman.textContent !== hs) this.hud.scoreHuman.textContent = hs;
    if (force || this.hud.scoreBot.textContent !== bs) this.hud.scoreBot.textContent = bs;
    const mine = m.current.id === h;
    this.hud.human.classList.toggle('active', mine && m.phase !== 'finished');
    this.hud.bot.classList.toggle('active', !mine && m.phase !== 'finished');
    let clock: string;
    let sub = '';
    if (m.tiebreak) {
      clock = 'DESEMPATE';
      sub = `rodada ${m.tbRound}`;
    } else if (m.lastRound) {
      clock = 'ÚLTIMA';
      sub = 'rodada';
    } else {
      const s = Math.ceil(m.clock);
      clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      sub = `${m.remainingTargets.length} no triângulo`;
      if (s <= 10 && s !== this.lastTickSecond && s > 0) {
        this.lastTickSecond = s;
        this.ctx.audio.play('tick', 0.5);
      }
    }
    this.hud.clock.textContent = clock;
    this.hud.clock.classList.toggle('urgent', !m.tiebreak && !m.lastRound && m.clock <= 10);
    this.hud.sub.textContent = sub;
    const maxShots = m.maxShots;
    this.hud.left.textContent = m.phase === 'finished' ? '' : maxShots > 1 ? `Jogada ${Math.min(m.shotInTurn + 1, maxShots)}/${maxShots}` : '';
  }

  private banner(text: string, ms = 1400, tone: 'info' | 'good' | 'bad' | 'gold' = 'info'): void {
    const b = this.hud.banner;
    b.textContent = text;
    b.className = `hud-banner tone-${tone}`;
    void b.offsetWidth;
    b.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => b.classList.remove('show'), ms);
  }

  private hint(text: string): void {
    this.hud.hint.textContent = text;
  }

  // ---------- turnos ----------

  private get humanTurn(): boolean {
    return this.match.current.kind === 'human';
  }

  private beginTurn(msg?: string): void {
    const m = this.match;
    if (m.phase === 'finished') return;
    this.updateHud(true);
    if (msg) this.banner(msg, 1200);
    if (this.humanTurn) {
      this.hint(m.canPlace ? 'Toque na linha para mudar de lugar · puxe a bolinha para trás' : 'Puxe para trás e solte para lançar');
      this.maybeCoach();
    } else {
      const persona = BOT_PERSONAS[m.current.difficulty ?? 'normal'];
      const [a, b] = persona.thinkMs;
      this.botTimer = a + this.botRand() * (b - a);
      this.hint(`${m.current.name} está mirando…`);
    }
  }

  private onEvent(e: MatchEvent): void {
    const m = this.match;
    const r = this.renderer;
    const audio = this.ctx.audio;
    const settings = this.ctx.settings;
    switch (e.type) {
      case 'physics': {
        const ev = e.e;
        if (ev.type === 'out') {
          r.impact(ev.x, ev.y, 0.6, 'out');
          break;
        }
        const i = Math.min(1, ev.intensity / 70);
        const pan = (ev.x / FIELD.width) * 2 - 1;
        if (ev.type === 'hit') {
          const steel = [ev.a, ev.b].some((id) => m.world.get(id)?.look === 'steel');
          audio.play(steel ? 'steel' : 'clink', i, pan);
          r.impact(ev.x, ev.y, i, 'hit');
          if (settings.vibration && this.humanTurn && i > 0.25) this.ctx.vibrate(i > 0.6 ? 28 : 12);
        } else {
          audio.play(ev.type === 'rock' ? 'rock' : 'wall', i, pan);
          r.impact(ev.x, ev.y, i * 0.8, ev.type);
        }
        break;
      }
      case 'launch':
        audio.play('launch', e.power);
        break;
      case 'scored': {
        const mine = e.player === m.human.id;
        r.scorePop(e.x, e.y, '+1', mine ? '#ffe27a' : '#ffb4a2');
        audio.play('point', 0.8);
        if (settings.vibration && mine) this.ctx.vibrate([20, 30, 20]);
        const node = mine ? this.hud.scoreHuman : this.hud.scoreBot;
        node.classList.remove('bump');
        void node.offsetWidth;
        node.classList.add('bump');
        this.updateHud();
        break;
      }
      case 'shot-end': {
        const me = e.player === m.human.id;
        const who = me ? 'Você' : m.players.find((p) => p.id === e.player)!.name;
        const msg: Record<string, string> = {
          continue: me ? `Boa! +${e.scored} — joga de novo de onde parou` : `${who} acertou e joga de novo`,
          'shooter-in-triangle': 'A atiradora ficou dentro do triângulo — passou a vez',
          'shooter-out': 'A atiradora saiu do campo — passou a vez',
          'max-shots': e.scored ? `+${e.scored}! Limite de jogadas da vez` : 'Limite de jogadas da vez',
          miss: me ? 'Não tirou nenhuma… passou a vez' : `${who} errou!`,
          'tiebreak-shot': e.scored ? `+${e.scored} no desempate!` : 'Nada no desempate',
        };
        const tone = e.scored ? (me ? 'good' : 'bad') : 'info';
        this.banner(msg[e.reason], 1500, tone);
        if (this.tutorialStep === 1 && me) this.coach(1);
        break;
      }
      case 'turn-start':
        this.cb.onCheckpoint?.({ v: 1, config: this.config, snapshot: m.snapshot(), savedAt: Date.now() } satisfies MarblesCheckpoint);
        if (e.fromLine) {
          audio.play('turn', 0.5);
          window.setTimeout(() => {
            if (!this.destroyed && m.phase === 'aiming') this.banner(e.player === m.human.id ? 'Sua vez!' : `Vez do ${m.current.name}`, 1100, e.player === m.human.id ? 'gold' : 'info');
          }, 900);
        }
        this.beginTurn();
        break;
      case 'last-round':
        this.banner('Tempo esgotado! Última rodada', 1800, 'gold');
        this.updateHud(true);
        break;
      case 'tiebreak-start':
        this.banner(e.round === 1 ? 'Empate! Desempate com 3 bolinhas' : `Desempate — rodada ${e.round}`, 2000, 'gold');
        this.renderer.setTriangleSide(m.params.triangleSide);
        break;
      case 'finished': {
        this.finishing = true;
        this.cancelAim();
        audio.setRolling(0);
        const o = e.result.outcome;
        this.banner(o === 'win' ? 'Você venceu!' : o === 'loss' ? `${m.players.find((p) => p.kind === 'bot')!.name} venceu!` : 'Empate!', 2200, o === 'win' ? 'gold' : o === 'loss' ? 'bad' : 'info');
        audio.play(o === 'win' ? 'win' : o === 'loss' ? 'loss' : 'draw');
        if (settings.vibration && o === 'win') this.ctx.vibrate([40, 60, 40, 60, 80]);
        this.cb.onCheckpoint?.(null);
        this.updateHud(true);
        window.setTimeout(() => !this.destroyed && this.cb.onFinish(e.result), 1700);
        break;
      }
    }
  }

  // ---------- tutorial ----------

  private maybeCoach(): void {
    if (this.tutorialStep === 0 && this.humanTurn) this.coach(0);
    else if (this.tutorialStep === 2 && this.humanTurn && this.match.canPlace) this.coach(2);
  }

  /** Posiciona a mãozinha sobre o atirador (só depois que o canvas tem tamanho). */
  private placeCoachHand(): void {
    const hand = this.hud.coach?.querySelector('.coach-hand') as HTMLElement | null;
    const s = this.match?.shooter;
    if (!hand || !s || !this.renderer.view) return;
    const p = this.renderer.toScreenPoint(s.x, s.y);
    hand.style.left = `${p.x}px`;
    hand.style.top = `${p.y}px`;
  }

  private coach(step: number): void {
    const texts = [
      {
        t: 'Como jogar',
        b: 'Encoste o dedo e <b>puxe para trás</b>, como um estilingue. A linha mostra para onde a bolinha vai e o arco mostra a força. <b>Solte</b> para lançar. Voltar o dedo até o começo cancela.',
        hand: true,
      },
      { t: 'Pontos', b: 'Cada bolinha que <b>sai do triângulo</b> vale 1 ponto. Tirou alguma? Você <b>joga de novo</b> de onde a sua parou. Se a sua ficar dentro do triângulo, passa a vez.', hand: false },
      { t: 'Posição', b: 'Antes do primeiro tiro da vez, <b>toque na linha</b> e arraste para escolher de onde lançar. Quem fizer mais pontos em 2 minutos vence!', hand: false },
    ][step];
    this.coachOpen = true;
    clearTimeout(this.bannerTimer);
    this.hud.banner.classList.remove('show');
    const c = this.hud.coach;
    c.innerHTML = `<div class="coach-card paper"><h3>${texts.t}</h3><p>${texts.b}</p><button class="btn btn-primary" data-testid="coach-ok">Entendi</button></div>${texts.hand ? '<div class="coach-hand" aria-hidden="true"></div>' : ''}`;
    c.classList.remove('hidden');
    this.placeCoachHand();
    c.querySelector('button')!.addEventListener(
      'click',
      () => {
        this.ctx.audio.unlock();
        this.ctx.audio.play('ui');
        c.classList.add('hidden');
        this.coachOpen = false;
        this.tutorialStep = step === 2 ? -1 : step + 1;
        this.last = performance.now();
      },
      { once: true },
    );
  }

  // ---------- entrada ----------

  private bindInput(): void {
    const cv = this.renderer.canvas;
    cv.addEventListener('pointerdown', (e) => this.onDown(e));
    cv.addEventListener('pointermove', (e) => this.onMove(e));
    cv.addEventListener('pointerup', (e) => this.onUp(e));
    cv.addEventListener('pointercancel', () => this.cancelAim());
    cv.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === this.pointerId) this.cancelAim();
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private local(e: PointerEvent) {
    const rect = this.renderer.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private canAct(): boolean {
    return !this.paused && !this.coachOpen && !this.finishing && this.match.phase === 'aiming' && this.humanTurn;
  }

  private onDown(e: PointerEvent): void {
    e.preventDefault();
    this.ctx.audio.unlock();
    if (this.pointerId !== null) {
      // Segundo dedo = cancelar.
      this.cancelAim();
      this.hint('Lançamento cancelado');
      return;
    }
    if (!this.canAct()) return;
    const p = this.local(e);
    const w = toWorld(this.renderer.view, p.x, p.y);
    const s = this.match.shooter!;
    const nearShooter = Math.hypot(w.x - s.x, w.y - s.y) < s.r * 2.6;
    const onLine = Math.abs(w.y - FIELD.lineY) < 4.5 && w.x > FIELD.lineMinX - 4 && w.x < FIELD.lineMaxX + 4;
    this.pointerId = e.pointerId;
    try {
      this.renderer.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* alguns navegadores antigos */
    }
    if (this.match.canPlace && onLine && !nearShooter) {
      this.mode = 'place';
      this.match.moveOnLine(w.x);
      return;
    }
    this.mode = 'aim';
    this.start = p;
    this.updateAim(p);
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const p = this.local(e);
    if (this.mode === 'place') {
      const w = toWorld(this.renderer.view, p.x, p.y);
      this.match.moveOnLine(w.x);
    } else if (this.mode === 'aim') this.updateAim(p);
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const mode = this.mode;
    const aim = this.aim;
    this.pointerId = null;
    this.mode = 'idle';
    this.aim = null;
    if (mode === 'aim' && aim && !aim.belowMin && this.canAct()) {
      const s = this.match.shooter!;
      if (this.match.shoot(this.match.human.id, aim.angle, aim.power)) {
        this.renderer.launchDust(s.x, s.y, aim.angle, aim.power);
        this.hint('');
        if (this.tutorialStep === 0) this.tutorialStep = 1;
        if (this.ctx.settings.vibration) this.ctx.vibrate(10);
      }
    } else if (mode === 'aim') this.hint('Cancelado — puxe mais para lançar');
  }

  private maxDrag(): number {
    return Math.min(170, Math.max(110, this.renderer.view.w * 0.42));
  }

  private updateAim(p: { x: number; y: number }): void {
    const dx = p.x - this.start.x;
    const dy = p.y - this.start.y;
    const dist = Math.hypot(dx, dy);
    const power = Math.min(1, dist / this.maxDrag());
    const prof = this.match.profiles[this.match.human.id];
    const belowMin = power < prof.minPower + 0.03 || dist < 12;
    const angle = Math.atan2(-dy, -dx);
    this.aim = { owner: 'human', angle, power, belowMin, preview: this.previewFor(angle, power) };
  }

  private previewFor(angle: number, power: number) {
    const m = this.match;
    const s = m.shooter;
    if (!s) return null;
    const prof = m.profiles[m.current.id];
    const reach = rollDistance(speedForPower(prof, power), m.world.cfg);
    return computeAimPreview(m.world.bodies, s, angle, Math.min(prof.previewLength, reach));
  }

  private cancelAim(): void {
    if (this.pointerId !== null) {
      try {
        this.renderer.canvas.releasePointerCapture(this.pointerId);
      } catch {
        /* ignorado */
      }
    }
    this.pointerId = null;
    this.mode = 'idle';
    if (this.aim?.owner === 'human') this.aim = null;
  }

  // ---------- bot ----------

  private updateBot(dtMs: number): void {
    const m = this.match;
    if (this.humanTurn || m.phase !== 'aiming' || this.finishing) return;
    if (!this.botAnim) {
      this.botTimer -= dtMs;
      if (this.botTimer > 0) return;
      const diff = debugState.botDifficulty ?? m.current.difficulty ?? 'normal';
      const plan = planShot(m, diff, this.botRand);
      this.botAnim = { plan, t: 0, startX: m.shooter!.x };
      return;
    }
    const a = this.botAnim;
    a.t += dtMs;
    const placeT = 380;
    const aimT = 750;
    if (a.plan.placeX !== null && m.canPlace) {
      const k = Math.min(1, a.t / placeT);
      m.moveOnLine(a.startX + (a.plan.placeX - a.startX) * easeInOut(k));
    }
    const k2 = Math.max(0, Math.min(1, (a.t - placeT) / aimT));
    if (k2 > 0) {
      const from = -Math.PI / 2;
      let d = a.plan.angle - from;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const angle = from + d * easeInOut(k2);
      const power = a.plan.power * easeInOut(k2);
      this.aim = { owner: 'bot', angle, power, belowMin: false, preview: null };
    }
    if (a.t >= placeT + aimT + 180) {
      const s = m.shooter!;
      m.shoot(m.current.id, a.plan.angle, a.plan.power);
      this.renderer.launchDust(s.x, s.y, a.plan.angle, a.plan.power);
      this.botAnim = null;
      this.aim = null;
      this.hint('');
    }
  }

  // ---------- laço ----------

  private loop = (now: number): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.fpsAcc.t += dt;
    this.fpsAcc.n++;
    if (this.fpsAcc.t >= 0.5) {
      debugState.fps = Math.round(this.fpsAcc.n / this.fpsAcc.t);
      this.fpsAcc = { t: 0, n: 0 };
    }
    const m = this.match;
    if (!this.paused && !this.coachOpen) {
      m.update(dt);
      this.updateBot(dt * 1000);
      if (m.phase === 'rolling') {
        this.ctx.audio.setRolling(Math.min(1, m.world.maxSpeed() / 60));
      } else this.ctx.audio.setRolling(0);
      this.updateHud();
    }
    this.renderer.debug = debugState.showPhysics;
    this.renderer.draw(m.world, this.paused ? 0 : dt, this.aim, {
      placeable: this.canAct() && m.canPlace && this.mode !== 'aim',
      highlightShooter: this.canAct() && this.mode === 'idle',
      tri: { side: m.params.triangleSide },
    });
  };

  // ---------- debug ----------

  private info(): Record<string, unknown> {
    const m = this.match;
    return {
      matchId: m.config.matchId,
      ruleset: m.config.ruleset.id,
      phase: m.phase,
      turn: m.current.id,
      shotInTurn: m.shotInTurn,
      clock: m.clock.toFixed(1),
      lastRound: m.lastRound,
      tiebreak: m.tiebreak,
      scores: m.scores,
      tbScores: m.tbScores,
      remaining: m.remainingTargets.length,
      bodies: m.world.bodies.length,
      physics: m.world.cfg,
      steps: m.world.stepCount,
    };
  }

  private finishNow(outcome: 'win' | 'loss' | 'draw'): void {
    const m = this.match;
    if (m.phase === 'finished') return;
    const h = m.human.id;
    const b = m.players.find((p) => p.id !== h)!.id;
    m.scores[h] = outcome === 'win' ? 5 : outcome === 'loss' ? 2 : 3;
    m.scores[b] = outcome === 'win' ? 2 : outcome === 'loss' ? 5 : 3;
    // força o fim: marca todas como resolvidas e encerra pelo caminho normal
    (m as unknown as { finish(): void }).finish();
  }
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
