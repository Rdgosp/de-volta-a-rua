import type { GameProgression, PlayerProfile, PlayerSettings } from '../contracts';
import { ECONOMY } from '../../config/economy';

/** Versão do formato de salvamento. Incrementar e adicionar migração ao mudar a forma. */
export const SAVE_VERSION = 3;

/** Equipamento inicial gratuito de cada brincadeira (sempre presente no inventário). */
export const STARTERS: { gameId: string; itemId: string; upgrades: Record<string, number> }[] = [
  { gameId: 'marbles', itemId: 'marble-common', upgrades: { power: 0, precision: 0, control: 0 } },
  { gameId: 'kite', itemId: 'kite-traditional', upgrades: {} },
  { gameId: 'leapfrog', itemId: 'shoe-canvas', upgrades: {} },
];
export const PLAYABLE_GAMES = STARTERS.map((s) => s.gameId);

export interface SaveFile {
  saveVersion: number;
  profile: PlayerProfile;
}

export const DEFAULT_SETTINGS: PlayerSettings = {
  music: true,
  sfx: true,
  ambience: true,
  vibration: true,
  difficulty: 'normal',
  rulesetId: 'triangulo-arcade-v1',
  reducedEffects: false,
  view: '3d',
  quality: 'auto',
  cameraSensitivity: 1,
  cameraEffects: 'full',
  handedness: 'right',
  skinTone: 2,
};

export function emptyProgression(gameId: string): GameProgression {
  return {
    gameId,
    masteryXp: 0,
    matches: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    bestScore: 0,
    bestWinStreak: 0,
    currentWinStreak: 0,
    totalPoints: 0,
  };
}

export function randomId(prefix = ''): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && 'randomUUID' in c) return prefix + c.randomUUID();
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function createDefaultProfile(now = Date.now()): PlayerProfile {
  return {
    localId: randomId('p-'),
    name: 'Jogador',
    level: 1,
    xp: 0,
    coins: ECONOMY.startingCoins,
    premium: 0,
    inventory: STARTERS.map((st) => ({ itemId: st.itemId, acquiredAt: now, upgrades: { ...st.upgrades } })),
    equipped: Object.fromEntries(STARTERS.map((st) => [st.gameId, st.itemId])),
    progression: Object.fromEntries(PLAYABLE_GAMES.map((g) => [g, emptyProgression(g)])),
    settings: { ...DEFAULT_SETTINGS },
    tutorialDone: {},
    claimedMatchIds: [],
    skills: {},
    records: {},
    challengeStars: {},
    createdAt: now,
    updatedAt: now,
  };
}

type Migration = (data: Record<string, any>) => Record<string, any>;

/**
 * Migrações: chave = versão de ORIGEM. Cada uma leva o save para a versão seguinte.
 * v1 → v2: v1 (rascunho interno) guardava `tostoes` e não tinha `premium` nem `claimedMatchIds`.
 */
export const MIGRATIONS: Record<number, Migration> = {
  1: (d) => {
    const p = d.profile ?? {};
    if (typeof p.tostoes === 'number' && typeof p.coins !== 'number') p.coins = p.tostoes;
    delete p.tostoes;
    p.premium = p.premium ?? 0;
    p.claimedMatchIds = p.claimedMatchIds ?? [];
    return { saveVersion: 2, profile: p };
  },
  /**
   * v2 → v3 (v0.3, três brincadeiras): mantém moedas, nível, inventário, melhorias e progresso;
   * acrescenta habilidades, recordes e estrelas vazios. Os itens iniciais da Pipa e da Pula-mula
   * entram pela sanitização (STARTERS).
   */
  2: (d) => {
    const p = d.profile ?? {};
    p.skills = p.skills ?? {};
    p.records = p.records ?? {};
    p.challengeStars = p.challengeStars ?? {};
    return { saveVersion: 3, profile: p };
  },
};

export function migrate(raw: Record<string, any>): SaveFile {
  let data = raw;
  let v = typeof data.saveVersion === 'number' ? data.saveVersion : 1;
  if (v > SAVE_VERSION) throw new Error(`Save de versão futura (${v}); atualize o jogo.`);
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Sem migração para a versão ${v}`);
    data = m(data);
    v = data.saveVersion;
  }
  return { saveVersion: SAVE_VERSION, profile: sanitizeProfile(data.profile) };
}

const num = (v: unknown, def: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const bool = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);
/** Mantém só números finitos entre 0 e max (níveis, estrelas, recordes). */
function cleanLevels(v: unknown, max: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (typeof x === 'number' && Number.isFinite(x)) out[k] = Math.min(max, Math.max(0, x));
  return out;
}

/** Corrige campos ausentes ou inválidos sem descartar o progresso válido. */
export function sanitizeProfile(p: any): PlayerProfile {
  const d = createDefaultProfile();
  if (!p || typeof p !== 'object') return d;
  const inventory = Array.isArray(p.inventory)
    ? p.inventory
        .filter((i: any) => i && typeof i.itemId === 'string')
        .map((i: any) => ({
          itemId: i.itemId,
          acquiredAt: num(i.acquiredAt, Date.now()),
          upgrades: cleanLevels(i.upgrades, 10),
        }))
    : d.inventory;
  const seen = new Set<string>();
  const dedup = inventory.filter((i: any) => (seen.has(i.itemId) ? false : (seen.add(i.itemId), true)));
  // Itens iniciais de todas as brincadeiras (nunca remove nada que já existia).
  STARTERS.slice()
    .reverse()
    .forEach((st) => {
      if (!dedup.some((i: any) => i.itemId === st.itemId)) dedup.unshift({ itemId: st.itemId, acquiredAt: Date.now(), upgrades: { ...st.upgrades } });
    });
  const equipped = { ...d.equipped, ...(p.equipped && typeof p.equipped === 'object' ? p.equipped : {}) };
  for (const [g, id] of Object.entries(equipped)) {
    if (!dedup.some((i: any) => i.itemId === id)) {
      const st = STARTERS.find((x) => x.gameId === g);
      if (st) equipped[g] = st.itemId;
      else delete equipped[g];
    }
  }
  const progression: Record<string, GameProgression> = {};
  const src = p.progression && typeof p.progression === 'object' ? p.progression : {};
  const baseProg = Object.fromEntries(PLAYABLE_GAMES.map((g) => [g, {}]));
  for (const [g, pr] of Object.entries<any>({ ...baseProg, ...src })) {
    const e = emptyProgression(g);
    progression[g] = Object.fromEntries(
      Object.entries(e).map(([k, v]) => [k, typeof v === 'number' ? num(pr?.[k], v, 0) : v]),
    ) as unknown as GameProgression;
  }
  const s = p.settings ?? {};
  return {
    localId: typeof p.localId === 'string' ? p.localId : d.localId,
    name: typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, 20) : d.name,
    level: Math.floor(num(p.level, 1, 1, 999)),
    xp: num(p.xp, 0, 0),
    coins: Math.floor(num(p.coins, d.coins, 0, 1e9)),
    premium: Math.floor(num(p.premium, 0, 0, 1e9)),
    inventory: dedup,
    equipped,
    progression,
    settings: {
      music: bool(s.music, true),
      sfx: bool(s.sfx, true),
      ambience: bool(s.ambience, true),
      vibration: bool(s.vibration, true),
      difficulty: ['easy', 'normal', 'hard'].includes(s.difficulty) ? s.difficulty : 'normal',
      rulesetId: typeof s.rulesetId === 'string' ? s.rulesetId : d.settings.rulesetId,
      reducedEffects: bool(s.reducedEffects, false),
      // v0.2: campos novos e opcionais — não exigem SAVE_VERSION nova (a v0.1 apenas os ignora).
      view: s.view === '2d' ? '2d' : '3d',
      quality: ['auto', 'low', 'medium', 'high'].includes(s.quality) ? s.quality : 'auto',
      cameraSensitivity: num(s.cameraSensitivity, 1, 0.5, 2),
      cameraEffects: ['full', 'reduced', 'off'].includes(s.cameraEffects) ? s.cameraEffects : 'full',
      handedness: s.handedness === 'left' ? 'left' : 'right',
      skinTone: Math.round(num(s.skinTone, 2, 0, 4)),
      assist: ['auto', 'on', 'off'].includes(s.assist) ? s.assist : 'auto',
    },
    tutorialDone: p.tutorialDone && typeof p.tutorialDone === 'object' ? { ...p.tutorialDone } : {},
    claimedMatchIds: Array.isArray(p.claimedMatchIds) ? p.claimedMatchIds.filter((x: any) => typeof x === 'string').slice(-200) : [],
    skills: Object.fromEntries(
      Object.entries<any>(p.skills && typeof p.skills === 'object' ? p.skills : {}).map(([g, v]) => [g, cleanLevels(v, 5)]),
    ),
    records: cleanLevels(p.records, 1e9),
    challengeStars: cleanLevels(p.challengeStars, 3),
    createdAt: num(p.createdAt, Date.now()),
    updatedAt: num(p.updatedAt, Date.now()),
  };
}
