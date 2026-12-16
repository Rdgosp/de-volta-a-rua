import type { App, Screen, StoredResult } from '../../app/App';
import { coinIcon, countUp, fmt, h } from '../dom';
import { getGame } from '../../games/registry/registry';

const TITLE = (opp: string) => ({ win: 'VOCÊ GANHOU!', loss: `O ${opp.toUpperCase()} GANHOU`, draw: 'EMPATE!' }) as const;
const SUB = {
  win: ['Mão boa! A rua inteira viu.', 'Ganhou de lavada!', 'Bolinha certeira!'],
  loss: ['Faltou pouco. Bora a revanche?', 'Treino é treino. Vamos de novo!', 'Ele teve sorte… ou não?'],
  draw: ['Ninguém leva essa. Mais uma?', 'Empatado no capricho.'],
} as const;

export function resultScreen(app: App, s: StoredResult): Screen {
  const r = s.result;
  const isMarbles = r.gameId === 'marbles';
  const game = getGame(r.gameId);
  const opp = isMarbles ? 'Juninho' : (game?.opponentName ?? 'Adversário');
  const solo = !isMarbles && !('bot' in r.scores);
  const me = r.scores['human'] ?? 0;
  const bot = r.scores['bot'] ?? 0;
  const subs = SUB[r.outcome];
  const sub = subs[Math.abs(r.matchId.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % subs.length];
  const fresh = s.granted;

  const coinsEl = h('span', { class: 'big-num', 'data-testid': 'reward-coins' }, fmt(fresh ? 0 : s.reward.coins));
  const xpEl = h('span', { class: 'big-num' }, fmt(fresh ? 0 : s.reward.xp));
  const totalEl = h('span', {}, fmt(fresh ? s.prevCoins : app.profile.coins));

  const st = r.stats;
  const mins = Math.floor(r.durationMs / 60000);
  const secs = Math.round((r.durationMs % 60000) / 1000);
  const statRows: [string, string][] = isMarbles
    ? [
        ['Suas jogadas', fmt(st.shots ?? 0)],
        ['Melhor jogada', `${fmt(st.bestShot ?? 0)} bolinha${st.bestShot === 1 ? '' : 's'}`],
        ['Batidas', fmt(st.hits ?? 0)],
      ]
    : (r.summary?.lines ?? []).map((l) => [l.label, l.value] as [string, string]);
  statRows.push(['Duração', `${mins}:${String(secs).padStart(2, '0')}`]);
  if (r.tiebreak && isMarbles) statRows.push(['Desempate', `${st.tiebreakHuman ?? 0} × ${st.tiebreakBot ?? 0}`]);
  const prog = app.profile.progression[r.gameId];
  if (prog && !solo) statRows.push(['Vitórias no total', `${fmt(prog.wins)} de ${fmt(prog.matches)}`]);
  const title = r.summary?.title ?? TITLE(opp)[r.outcome];
  const subtitle = r.summary?.subtitle ?? sub;
  const diffName = s.difficulty === 'easy' ? 'Fácil' : s.difficulty === 'hard' ? 'Difícil' : 'Normal';
  const variantName = game?.variants?.find((v) => v.id === r.variant)?.name;
  const caption = isMarbles ? `${s.configRulesetName} · ${diffName}` : [game?.name, variantName, solo ? null : diffName].filter(Boolean).join(' · ');

  const el = h(
    'main',
    { class: `page result result-${r.outcome}`, 'data-testid': 'result' },
    h(
      'div',
      { class: 'result-hero' },
      h('div', { class: 'burst', 'aria-hidden': 'true' }),
      h('h1', { class: 'result-title', 'data-testid': 'result-title' }, title),
      h('p', { class: 'result-sub' }, subtitle),
      solo
        ? null
        : h(
            'div',
            { class: 'final-score' },
            h('div', { class: 'fs-side' }, h('span', { class: 'fs-name' }, 'VOCÊ'), h('span', { class: 'fs-num', 'data-testid': 'final-human' }, fmt(me))),
            h('span', { class: 'fs-x' }, '×'),
            h('div', { class: 'fs-side' }, h('span', { class: 'fs-name' }, opp.toUpperCase()), h('span', { class: 'fs-num' }, fmt(bot))),
          ),
      r.stars ? h('div', { class: 'result-stars', 'data-testid': 'result-stars', 'aria-label': `${r.stars.stars} de 3 estrelas` }, '★'.repeat(r.stars.stars) + '☆'.repeat(3 - r.stars.stars)) : null,
      h('p', { class: 'small muted' }, caption),
    ),
    h(
      'div',
      { class: 'page-body' },
      h(
        'div',
        { class: 'reward-card paper' },
        h('div', { class: 'reward-cell' }, h('span', { class: 'small muted' }, 'Tostões'), h('div', { class: 'reward-val' }, coinIcon(), h('span', {}, '+'), coinsEl)),
        h('div', { class: 'reward-cell' }, h('span', { class: 'small muted' }, 'Experiência'), h('div', { class: 'reward-val xp' }, h('span', {}, '+'), xpEl, h('span', { class: 'small' }, ' XP'))),
        h('div', { class: 'reward-reasons small muted' }, ...s.reward.reasons.map((x) => h('span', {}, `${x.label}: +${x.coins} · +${x.xp} XP`))),
        h('div', { class: 'reward-total small' }, 'Saldo: ', coinIcon(), totalEl),
        !fresh ? h('p', { class: 'small muted center', 'data-testid': 'already-claimed' }, 'Recompensa desta partida já recebida.') : null,
      ),
      s.reward.levelUps.length && fresh ? h('div', { class: 'levelup paper', 'data-testid': 'levelup' }, `⭐ Subiu para o nível ${s.reward.levelUps[s.reward.levelUps.length - 1]}!`) : null,
      ...s.records.map((t) => h('div', { class: 'record paper' }, `🏆 ${t}`)),
      h('dl', { class: 'stats paper' }, ...statRows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    ),
    h(
      'div',
      { class: 'page-foot result-actions' },
      h('button', { class: 'btn btn-play', 'data-testid': 'play-again', onclick: () => (app.click(), app.rematch(s)) }, h('span', { class: 'play-label' }, isMarbles || !solo ? 'REVANCHE' : 'JOGAR NOVAMENTE')),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn', 'data-testid': 'go-upgrade', onclick: () => (app.click(), app.openShop(isMarbles ? 'inventory' : 'shop', isMarbles ? 'marbles' : 'skills')) }, 'Melhorar equipamento'),
        h('button', { class: 'btn btn-ghost', 'data-testid': 'go-modes', onclick: () => (app.click('back'), app.go('modes')) }, 'Trocar modo'),
        h('button', { class: 'btn btn-ghost', 'data-testid': 'go-home', onclick: () => (app.click('back'), app.go('home')) }, 'Início'),
      ),
    ),
  );

  let timers: number[] = [];
  if (fresh) {
    // Mostra a recompensa só uma vez; recarregar a página não anima nem concede de novo.
    s.granted = false;
    app.audio.play(r.outcome === 'win' ? 'win' : r.outcome === 'loss' ? 'loss' : 'draw');
    timers.push(
      window.setTimeout(() => {
        countUp(coinsEl, 0, s.reward.coins, 900, () => app.audio.play('coin', 0.25));
        countUp(totalEl, s.prevCoins, app.profile.coins, 900);
      }, 650),
      window.setTimeout(() => countUp(xpEl, 0, s.reward.xp, 800), 900),
    );
    if (s.reward.levelUps.length) timers.push(window.setTimeout(() => app.audio.play('levelup'), 1700));
  }
  return { el, destroy: () => timers.forEach(clearTimeout) };
}
