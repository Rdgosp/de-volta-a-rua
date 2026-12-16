import type { App, Screen } from '../../app/App';
import type { GameDefinition } from '../../core/contracts';
import { masteryLevelFromXp } from '../../config/economy';
import { GAMES, getEquipment } from '../../games/registry/registry';
import { gameArt } from '../art/gameArt';
import { fmt, h } from '../dom';
import { topBar } from './home';

/** Melhor recorde para mostrar no card (o primeiro rótulo com valor). */
export function bestRecordText(app: App, g: GameDefinition): string {
  const p = app.profile;
  if (g.id === 'marbles') {
    const pr = p.progression['marbles'];
    return pr && pr.matches ? `Recorde: ${fmt(pr.bestScore)} bolinhas` : 'Sem recorde ainda';
  }
  if (g.challenges?.length) {
    const stars = g.challenges.reduce((a, c) => a + (p.challengeStars?.[c.id] ?? 0), 0);
    if (stars) return `⭐ ${stars}/${g.challenges.length * 3} estrelas`;
  }
  for (const [k, l] of Object.entries(g.recordLabels ?? {})) {
    const v = p.records?.[k];
    if (v) return `${l.label}: ${fmt(v)}${l.unit}`;
  }
  return 'Sem recorde ainda';
}

/** Seleção de brincadeira: nome, imagem, maestria, recorde e item equipado. Toque no card = preparar; "Jogar já" = direto. */
export function modesScreen(app: App): Screen {
  const p = app.profile;
  const open = (g: GameDefinition) => {
    app.click();
    app.selectGame(g.id);
    if (g.id === 'marbles' && !p.tutorialDone['marbles']) return app.startMatch({ tutorial: true });
    app.go(g.id === 'marbles' ? 'play' : 'game');
  };
  const quick = (g: GameDefinition) => {
    app.click();
    app.selectGame(g.id);
    if (g.id === 'marbles') return app.startMatch({ tutorial: !p.tutorialDone['marbles'] });
    const v = g.variants?.[0];
    app.startGame(g.id, { variant: v?.id, difficulty: p.settings.difficulty });
  };

  const cards = GAMES.filter((g) => g.status === 'available').map((g) => {
    const prog = p.progression[g.id];
    const m = masteryLevelFromXp(prog?.masteryXp ?? 0);
    const eq = g.equipment ? getEquipment(g.id, p.equipped[g.id] ?? g.starterItemId ?? '') : undefined;
    const first = !p.tutorialDone[g.id];
    return h(
      'article',
      { class: 'mode-card paper', 'data-testid': `mode-card-${g.id}` },
      h(
        'button',
        { class: 'mode-card-main', 'data-testid': `mode-open-${g.id}`, 'aria-label': `${g.name}: escolher modo`, onclick: () => open(g) },
        h('div', { class: 'mode-art', html: gameArt(g.id) }),
        h(
          'div',
          { class: 'mode-info' },
          h('h2', { class: 'mode-name' }, g.name),
          h('p', { class: 'mode-tag small' }, g.tagline),
          h(
            'div',
            { class: 'mode-meta small' },
            h('span', { class: 'mode-mastery', title: 'Maestria nesta brincadeira' }, `Maestria ${m.level}`, h('span', { class: 'mode-mbar' }, h('i', { style: `width:${Math.round((m.into / m.next) * 100)}%` }))),
            h('span', {}, bestRecordText(app, g)),
            eq ? h('span', {}, `${g.equipmentNoun ? g.equipmentNoun.one[0].toUpperCase() + g.equipmentNoun.one.slice(1) : 'Item'}: ${eq.name}`) : null,
          ),
        ),
      ),
      h(
        'button',
        { class: 'btn btn-primary mode-play', 'data-testid': `mode-play-${g.id}`, onclick: () => quick(g) },
        first ? 'Jogar (com dicas)' : 'Jogar já',
      ),
    );
  });

  const soon = GAMES.filter((g) => g.status === 'coming-soon');
  const el = h(
    'main',
    { class: 'page modes', 'data-testid': 'modes' },
    topBar(app, { back: () => app.go('home'), title: 'Brincadeiras' }),
    h(
      'div',
      { class: 'page-body' },
      ...cards,
      soon.length
        ? h(
            'div',
            { class: 'mode-soon small muted', 'data-testid': 'modes-soon' },
            ...soon.map((g) => h('span', { class: 'tag tag-soft' }, `${g.icon} ${g.name} · EM BREVE`)),
          )
        : null,
    ),
  );
  return { el };
}
