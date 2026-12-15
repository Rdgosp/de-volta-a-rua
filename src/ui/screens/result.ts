import type { App, Screen, StoredResult } from '../../app/App';
import { coinIcon, countUp, fmt, h } from '../dom';

const TITLE = { win: 'VOCÊ GANHOU!', loss: 'O JUNINHO GANHOU', draw: 'EMPATE!' } as const;
const SUB = {
  win: ['Mão boa! A rua inteira viu.', 'Ganhou de lavada!', 'Bolinha certeira!'],
  loss: ['Faltou pouco. Bora a revanche?', 'Treino é treino. Vamos de novo!', 'Ele teve sorte… ou não?'],
  draw: ['Ninguém leva essa. Mais uma?', 'Empatado no capricho.'],
} as const;

export function resultScreen(app: App, s: StoredResult): Screen {
  const r = s.result;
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
  const statRows: [string, string][] = [
    ['Suas jogadas', fmt(st.shots ?? 0)],
    ['Melhor jogada', `${fmt(st.bestShot ?? 0)} bolinha${st.bestShot === 1 ? '' : 's'}`],
    ['Batidas', fmt(st.hits ?? 0)],
    ['Duração', `${mins}:${String(secs).padStart(2, '0')}`],
  ];
  if (r.tiebreak) statRows.push(['Desempate', `${st.tiebreakHuman ?? 0} × ${st.tiebreakBot ?? 0}`]);
  const prog = app.profile.progression['marbles'];
  if (prog) statRows.push(['Vitórias no total', `${fmt(prog.wins)} de ${fmt(prog.matches)}`]);

  const el = h(
    'main',
    { class: `page result result-${r.outcome}`, 'data-testid': 'result' },
    h(
      'div',
      { class: 'result-hero' },
      h('div', { class: 'burst', 'aria-hidden': 'true' }),
      h('h1', { class: 'result-title', 'data-testid': 'result-title' }, TITLE[r.outcome]),
      h('p', { class: 'result-sub' }, sub),
      h(
        'div',
        { class: 'final-score' },
        h('div', { class: 'fs-side' }, h('span', { class: 'fs-name' }, 'VOCÊ'), h('span', { class: 'fs-num', 'data-testid': 'final-human' }, String(me))),
        h('span', { class: 'fs-x' }, '×'),
        h('div', { class: 'fs-side' }, h('span', { class: 'fs-name' }, 'JUNINHO'), h('span', { class: 'fs-num' }, String(bot))),
      ),
      h('p', { class: 'small muted' }, `${s.configRulesetName} · ${s.difficulty === 'easy' ? 'Fácil' : s.difficulty === 'hard' ? 'Difícil' : 'Normal'}`),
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
      h('button', { class: 'btn btn-play', 'data-testid': 'play-again', onclick: () => (app.click(), app.startMatch({ tutorial: false })) }, h('span', { class: 'play-label' }, 'JOGAR NOVAMENTE')),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn', 'data-testid': 'go-upgrade', onclick: () => (app.click(), app.go('inventory')) }, 'Melhorar equipamento'),
        h('button', { class: 'btn btn-ghost', 'data-testid': 'go-home', onclick: () => (app.click('back'), app.go('home')) }, 'Voltar'),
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
