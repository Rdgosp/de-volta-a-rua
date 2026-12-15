import type { Difficulty, GameSession, MatchConfiguration, MatchResult, PlayerProfile, Reward } from '../core/contracts';
import { AudioEngine } from '../core/audio/AudioEngine';
import { LocalStorageAdapter, MemoryStorageAdapter } from '../core/storage/LocalStorageAdapter';
import { SaveManager } from '../core/storage/SaveManager';
import { claimReward, computeReward } from '../core/rewards/rewards';
import { getGame } from '../games/registry/registry';
import { getRuleset, TUTORIAL_RULESET } from '../games/marbles/rules/rulesets';
import { customRuleset } from '../games/marbles/rules/rulesets';
import { buildSingleMatch } from '../modes/single/singleMatch';
import { debugState, log } from '../debug/debugState';
import { h } from '../ui/dom';
import { toast } from '../ui/overlay';
import { homeScreen } from '../ui/screens/home';
import { playScreen } from '../ui/screens/play';
import { resultScreen } from '../ui/screens/result';
import { shopScreen } from '../ui/screens/shop';
import { settingsScreen } from '../ui/screens/settings';

export type Route = 'home' | 'play' | 'match' | 'result' | 'shop' | 'inventory' | 'settings';

export interface Screen {
  el: HTMLElement;
  destroy?(): void;
}

export interface StoredResult {
  result: MatchResult;
  reward: Reward;
  granted: boolean;
  configRulesetName: string;
  difficulty: Difficulty;
  records: string[];
  prevCoins: number;
  prevXp: number;
  prevLevel: number;
}

const CHECKPOINT_KEY = 'dvr.match.checkpoint';
const LAST_RESULT_KEY = 'dvr.lastResult';

/** Controlador da aplicação: rotas, save, áudio e ciclo de vida das partidas. */
export class App {
  readonly save: SaveManager;
  readonly audio = new AudioEngine();
  readonly root: HTMLElement;
  private screen: Screen | null = null;
  private session: GameSession | null = null;
  route: Route = 'home';
  readonly debug: boolean;

  constructor(root: HTMLElement, debug: boolean) {
    this.root = root;
    this.debug = debug;
    this.save = new SaveManager(new LocalStorageAdapter(), new MemoryStorageAdapter());
    const rep = this.save.lastReport;
    if (rep.warning) log('warn', rep.warning);
    this.audio.apply(this.profile.settings);
    this.save.onChange((p) => {
      this.audio.apply(p.settings);
      // Mantém o saldo do topo sempre atualizado (loja, painel DEV).
      document.querySelectorAll('.coin-val').forEach((el) => (el.textContent = p.coins.toLocaleString('pt-BR')));
    });
    window.addEventListener('hashchange', () => this.fromHash());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.audio.suspend();
      else this.audio.resume();
    });
    // Desbloqueio do áudio no primeiro gesto (política de autoplay dos navegadores).
    const unlock = () => {
      this.audio.unlock();
      if (this.route !== 'match') this.audio.setScene('menu');
    };
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
    if (!this.save.persistent) window.setTimeout(() => toast('Armazenamento bloqueado: o progresso não será salvo neste navegador.', 'bad', 5000), 600);
    else if (rep.source === 'imported') window.setTimeout(() => toast('Versão de teste: começamos com o seu progresso da versão normal. O que acontecer aqui não muda a outra.', 'info', 5000), 600);
    else if (rep.source === 'backup') window.setTimeout(() => toast('Recuperamos seu progresso de uma cópia de segurança.', 'info', 4000), 600);
  }

  get profile(): PlayerProfile {
    return this.save.profile;
  }

  start(): void {
    this.fromHash(true);
  }

  private fromHash(initial = false): void {
    const r = (location.hash.replace(/^#\/?/, '') || 'home') as Route;
    const valid: Route[] = ['home', 'play', 'result', 'shop', 'inventory', 'settings'];
    if (r === 'match') {
      // Recarregou no meio da partida: volta à tela inicial, que oferece "Continuar partida".
      if (!this.session) this.go('home', true);
      return;
    }
    if (this.session) {
      // Botão "voltar" do aparelho durante a partida: pausa em vez de sair.
      this.session.pause();
      history.pushState(null, '', '#/match');
      return;
    }
    this.show(valid.includes(r) ? r : 'home', initial);
  }

  go(route: Route, replace = false): void {
    const hash = `#/${route}`;
    if (location.hash !== hash) {
      if (replace) history.replaceState(null, '', hash);
      else history.pushState(null, '', hash);
    }
    this.show(route);
  }

  private show(route: Route, initial = false): void {
    if (route === 'result' && !this.lastResult()) route = 'home';
    this.screen?.destroy?.();
    this.screen?.el.remove();
    this.route = route;
    let s: Screen;
    switch (route) {
      case 'play':
        s = playScreen(this);
        break;
      case 'result':
        s = resultScreen(this, this.lastResult()!);
        break;
      case 'shop':
        s = shopScreen(this, 'shop');
        break;
      case 'inventory':
        s = shopScreen(this, 'inventory');
        break;
      case 'settings':
        s = settingsScreen(this);
        break;
      default:
        s = homeScreen(this);
    }
    s.el.classList.add('screen');
    if (!initial) s.el.classList.add('enter');
    this.screen = s;
    this.root.append(s.el);
    if (this.audio.ready) this.audio.setScene('menu');
    window.scrollTo(0, 0);
  }

  click(kind: 'ui' | 'back' = 'ui'): void {
    this.audio.unlock();
    this.audio.play(kind, 0.5);
  }

  vibrate(ms: number | number[]): void {
    if (!this.profile.settings.vibration) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* sem suporte */
    }
  }

  // ---------- partidas ----------

  checkpoint(): { config: MatchConfiguration; savedAt: number } | null {
    try {
      const raw = localStorage.getItem(CHECKPOINT_KEY);
      if (!raw) return null;
      const c = JSON.parse(raw);
      if (!c?.config?.matchId || !c.snapshot) return null;
      if (Date.now() - c.savedAt > 1000 * 60 * 60 * 24) return null; // expira em 24 h
      if (this.profile.claimedMatchIds.includes(c.config.matchId)) return null;
      return c;
    } catch {
      return null;
    }
  }

  clearCheckpoint(): void {
    try {
      localStorage.removeItem(CHECKPOINT_KEY);
    } catch {
      /* ignorado */
    }
  }

  /** Começa uma partida nova contra o bot. */
  startMatch(opts: { rulesetId?: string; difficulty?: Difficulty; tutorial?: boolean } = {}): void {
    const p = this.profile;
    const tutorial = opts.tutorial ?? !p.tutorialDone['marbles'];
    let ruleset = tutorial ? TUTORIAL_RULESET : getRuleset(opts.rulesetId ?? p.settings.rulesetId);
    if (debugState.targetCount) ruleset = customRuleset({ targetCount: debugState.targetCount }, ruleset);
    const difficulty = tutorial ? 'easy' : opts.difficulty ?? p.settings.difficulty;
    const config = buildSingleMatch(p, 'marbles', ruleset, difficulty);
    config.tutorial = tutorial;
    this.clearCheckpoint();
    this.launch(config);
  }

  resumeMatch(): void {
    const cp = this.checkpoint();
    if (!cp) return this.startMatch();
    this.launch(cp.config, cp);
  }

  private launch(config: MatchConfiguration, resume?: unknown): void {
    const game = getGame(config.gameId);
    if (!game?.createSession) return;
    this.screen?.destroy?.();
    this.screen?.el.remove();
    this.screen = null;
    this.route = 'match';
    history.pushState(null, '', '#/match');
    const host = h('div', { class: 'match-host', 'data-testid': 'match' });
    this.root.append(host);
    this.audio.unlock();
    try {
      this.session = game.createSession(
        host,
        config,
        {
          onFinish: (r) => this.finishMatch(r, config),
          onExit: () => this.endSession('home'),
          onCheckpoint: (state) => {
            try {
              if (state) localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(state));
              else localStorage.removeItem(CHECKPOINT_KEY);
            } catch {
              /* sem espaço: segue sem retomada */
            }
          },
        },
        { audio: this.audio, settings: this.profile.settings, vibrate: (ms) => this.vibrate(ms), debug: this.debug, resume },
      );
    } catch (e) {
      console.error('Falha ao iniciar a partida:', e);
      host.remove();
      this.clearCheckpoint();
      toast('Não foi possível iniciar a partida.', 'bad');
      this.go('home', true);
    }
  }

  private endSession(route: Route): void {
    this.session?.destroy();
    this.session = null;
    this.root.querySelector('.match-host')?.remove();
    this.go(route, true);
  }

  /** O núcleo decide a recompensa; a brincadeira só entrega o resultado. */
  private finishMatch(result: MatchResult, config: MatchConfiguration): void {
    this.clearCheckpoint();
    const before = this.profile;
    const prog = before.progression['marbles'];
    const records: string[] = [];
    const myScore = result.scores['human'] ?? 0;
    if (prog && myScore > prog.bestScore && prog.matches > 0) records.push(`Novo recorde: ${myScore} bolinhas numa partida!`);
    if (prog && result.outcome === 'win' && prog.currentWinStreak + 1 > prog.bestWinStreak && prog.currentWinStreak + 1 >= 2) records.push(`Melhor sequência: ${prog.currentWinStreak + 1} vitórias seguidas!`);
    let reward: Reward = computeReward(result, 'human');
    let granted = false;
    this.save.update((p) => {
      const out = claimReward(p, result, 'human');
      if (out.granted) {
        reward = out.reward;
        granted = true;
      }
      if (config.tutorial) p.tutorialDone['marbles'] = true;
    });
    const stored: StoredResult = {
      result,
      reward,
      granted,
      configRulesetName: config.ruleset.name,
      difficulty: config.participants.find((x) => x.kind === 'bot')?.difficulty ?? 'normal',
      records,
      prevCoins: before.coins,
      prevXp: before.xp,
      prevLevel: before.level,
    };
    try {
      localStorage.setItem(LAST_RESULT_KEY, JSON.stringify(stored));
    } catch {
      /* ignorado */
    }
    this.memResult = stored;
    this.endSession('result');
  }

  private memResult: StoredResult | null = null;

  lastResult(): StoredResult | null {
    if (this.memResult) return this.memResult;
    try {
      const raw = localStorage.getItem(LAST_RESULT_KEY);
      if (!raw) return null;
      const r = JSON.parse(raw) as StoredResult;
      // Recarregou a tela de resultado: mostra, mas sem animar como se fosse nova recompensa.
      r.granted = false;
      this.memResult = r;
      return r;
    } catch {
      return null;
    }
  }

  get currentSession(): GameSession | null {
    return this.session;
  }
}
