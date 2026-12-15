/**
 * Contratos tipados da plataforma DE VOLTA À RUA.
 *
 * Regra de ouro: uma brincadeira (GameDefinition) recebe uma MatchConfiguration
 * e devolve um MatchResult padronizado. Moedas, experiência e ranking são
 * decididos pelo núcleo (core/rewards), nunca pela brincadeira.
 */

export type GameId = string;
export type ItemId = string;
export type ModeId = 'single' | 'multiplayer' | 'arena' | 'events';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Rarity = 'comum' | 'incomum' | 'raro' | 'epico' | 'lendario';

/** Atributos compartilhados (0–100). Cada brincadeira interpreta os que usa. */
export type AttributeKey = 'power' | 'precision' | 'control';
export type AttributeSet = Record<AttributeKey, number>;

export interface AttributeModifier {
  attribute: AttributeKey;
  /** Soma direta em pontos de atributo. */
  add?: number;
  /** Multiplicador aplicado depois das somas. */
  mul?: number;
  source: string;
}

export type RulesetCategory = 'official' | 'regional' | 'custom';

export interface Ruleset<P = Record<string, unknown>> {
  id: string;
  gameId: GameId;
  /** Versão do regulamento; incrementar quando parâmetros mudarem. */
  version: number;
  category: RulesetCategory;
  name: string;
  description: string;
  params: P;
}

export interface Equipment {
  id: ItemId;
  gameId: GameId;
  name: string;
  description: string;
  rarity: Rarity;
  price: number;
  /** Aparência: identificador visual interpretado pelo renderizador da brincadeira. */
  look: string;
  baseAttributes: AttributeSet;
  /** Propriedades específicas da brincadeira (ex.: massa da bolinha). */
  traits: Record<string, number>;
  unlock: { minLevel: number };
  maxUpgradeLevel: number;
  /** Ganho em pontos de atributo por nível de melhoria. */
  upgradeStep: number;
  free?: boolean;
}

export interface InventoryItem {
  itemId: ItemId;
  acquiredAt: number;
  upgrades: AttributeSet;
}

export interface GameProgression {
  gameId: GameId;
  masteryXp: number;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  bestScore: number;
  bestWinStreak: number;
  currentWinStreak: number;
  totalPoints: number;
}

export interface AudioSettings {
  music: boolean;
  sfx: boolean;
  ambience: boolean;
  vibration: boolean;
}

export interface PlayerSettings extends AudioSettings {
  difficulty: Difficulty;
  rulesetId: string;
  reducedEffects: boolean;
  /** v0.2 — visualização da partida: POV 3D ou vista de cima 2D (campos aditivos; o save da v0.1 continua válido). */
  view: ViewMode;
  quality: GraphicsQuality;
  /** Sensibilidade da câmera/mira (0.5–2). */
  cameraSensitivity: number;
  /** Movimentos automáticos de câmera: completos, reduzidos ou desligados. */
  cameraEffects: CameraEffects;
  /** Mão usada para lançar na vista 3D. */
  handedness: 'right' | 'left';
  /** Tom de pele da mão (índice da paleta em pov/hands.ts, 0–4). */
  skinTone: number;
}

export type ViewMode = '3d' | '2d';
export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';
export type CameraEffects = 'full' | 'reduced' | 'off';

export interface PlayerProfile {
  localId: string;
  name: string;
  level: number;
  xp: number;
  coins: number; // Tostões
  premium: number; // Fichas (sem obtenção nesta versão)
  inventory: InventoryItem[];
  equipped: Record<GameId, ItemId>;
  progression: Record<GameId, GameProgression>;
  settings: PlayerSettings;
  tutorialDone: Record<GameId, boolean>;
  claimedMatchIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface MatchParticipant {
  id: string;
  name: string;
  kind: 'human' | 'bot';
  equipmentId: ItemId;
  attributes: AttributeSet;
  difficulty?: Difficulty;
}

export interface MatchConfiguration {
  matchId: string;
  gameId: GameId;
  mode: ModeId;
  ruleset: Ruleset;
  participants: MatchParticipant[];
  /** Semente para variações (posições iniciais, erros naturais do bot). */
  seed: number;
  tutorial: boolean;
}

export type MatchOutcome = 'win' | 'loss' | 'draw';

export interface MatchResult {
  matchId: string;
  gameId: GameId;
  mode: ModeId;
  rulesetId: string;
  rulesetVersion: number;
  outcome: MatchOutcome; // do ponto de vista do jogador humano local
  scores: Record<string, number>;
  durationMs: number;
  stats: Record<string, number>;
  tiebreak: boolean;
  finishedAt: number;
}

export interface Reward {
  coins: number;
  xp: number;
  masteryXp: number;
  reasons: { label: string; coins: number; xp: number }[];
  levelUps: number[];
}

export interface GameSession {
  readonly config: MatchConfiguration;
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
}

export interface GameSessionCallbacks {
  onFinish(result: MatchResult): void;
  onExit(): void;
  /** Ponto de retomada (entre jogadas); `null` quando a partida termina ou é abandonada. */
  onCheckpoint?(state: unknown | null): void;
}

export interface GameDefinition {
  id: GameId;
  name: string;
  tagline: string;
  status: 'available' | 'coming-soon';
  /** Emoji/ícone provisório usado no catálogo. */
  icon: string;
  rulesets?: Ruleset[];
  defaultRulesetId?: string;
  equipment?: Equipment[];
  /** Cria uma sessão de partida montada no elemento informado. */
  createSession?(host: HTMLElement, config: MatchConfiguration, cb: GameSessionCallbacks, ctx: SessionContext): GameSession;
}

/** Serviços da plataforma que uma sessão pode usar (áudio, vibração, ajustes). */
export interface SessionContext {
  audio: import('./audio/AudioEngine').AudioEngine;
  settings: PlayerSettings;
  vibrate(ms: number | number[]): void;
  debug: boolean;
  /** Estado salvo por onCheckpoint para retomar uma partida interrompida. */
  resume?: unknown;
}

export interface EventDefinition {
  id: string;
  name: string;
  description: string;
  startsAt: string; // ISO
  endsAt: string;
  gameIds: GameId[];
  rulesetOverrides?: Record<GameId, string>;
  rewards?: Partial<Reward>;
}

export interface SeasonDefinition {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  premiumCoinBonus: number;
  premiumXpBonus: number;
  tiers: { level: number; free?: Partial<Reward>; premium?: Partial<Reward> }[];
}

/** Persistência chave-valor. Hoje: localStorage. Futuro: IndexedDB/servidor. */
export interface StorageAdapter {
  readonly name: string;
  available(): boolean;
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}
