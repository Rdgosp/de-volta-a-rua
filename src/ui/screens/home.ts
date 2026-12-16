import type { App, Screen } from '../../app/App';
import { levelProgress } from '../../core/progression/progression';
import { GAMES } from '../../games/registry/registry';
import { MODES } from '../../modes/modes';
import { neighborhoodSVG } from '../art/neighborhood';
import { coinIcon, fmt, h } from '../dom';
import { dialog } from '../overlay';
import { marblePreview } from '../marblePreview';
import { getEquipment } from '../../games/registry/registry';

export function topBar(app: App, opts: { back?: () => void; title?: string } = {}): HTMLElement {
  const p = app.profile;
  const prog = levelProgress(p);
  const left = opts.back
    ? h('button', { class: 'icon-btn', 'aria-label': 'Voltar', 'data-testid': 'back', onclick: () => (app.click('back'), opts.back!()) }, '‹')
    : h(
        'div',
        { class: 'level-chip', 'aria-label': `Nível ${p.level}` },
        h('span', { class: 'level-num' }, String(p.level)),
        h('span', { class: 'level-bar' }, h('span', { class: 'level-fill', style: `width:${Math.round(prog * 100)}%` })),
      );
  return h(
    'header',
    { class: 'topbar' },
    left,
    opts.title ? h('h1', { class: 'topbar-title' }, opts.title) : h('span', { class: 'spacer' }),
    h('div', { class: 'coin-chip', 'data-testid': 'coins', 'aria-label': `${p.coins} Tostões` }, coinIcon(), h('span', { class: 'coin-val' }, fmt(p.coins))),
    opts.back ? null : h('button', { class: 'icon-btn', 'aria-label': 'Configurações', 'data-testid': 'open-settings', onclick: () => (app.click(), app.go('settings')) }, h('span', { class: 'gear', 'aria-hidden': 'true' }, '⚙')),
  );
}

export function homeScreen(app: App): Screen {
  const p = app.profile;
  const cp = app.checkpoint();
  const eq = getEquipment('marbles', p.equipped['marbles'] ?? 'marble-common');
  const firstTime = !p.tutorialDone['marbles'];

  const play = h(
    'button',
    {
      class: 'btn btn-play',
      'data-testid': 'play',
      onclick: () => {
        app.click();
        app.go('modes');
      },
    },
    h('span', { class: 'play-label' }, 'JOGAR'),
    h('span', { class: 'play-sub' }, firstTime ? 'Escolha a brincadeira (a primeira vem com dicas)' : GAMES.filter((g) => g.status === 'available').map((g) => g.name).join(' · ')),
  );

  const resume = cp
    ? h(
        'button',
        { class: 'btn btn-resume', 'data-testid': 'resume', onclick: () => (app.click(), app.resumeMatch()) },
        '▶ Continuar partida',
      )
    : null;

  const locked = (id: string) => {
    const m = MODES.find((x) => x.id === id)!;
    return h(
      'button',
      {
        class: 'tile tile-locked',
        'data-testid': `mode-${id}`,
        onclick: () => {
          app.click();
          void dialog({ title: m.name, body: m.unavailableText ?? '', buttons: [{ label: 'Entendi', kind: 'primary', value: 'ok' }] });
        },
      },
      h('span', { class: 'tile-name' }, m.name),
      h('span', { class: 'tag' }, 'Em breve'),
    );
  };

  const soon = GAMES.filter((g) => g.status === 'coming-soon');

  const el = h(
    'main',
    { class: 'home', 'data-testid': 'home' },
    h('div', { class: 'home-art', html: neighborhoodSVG() }),
    topBar(app),
    h(
      'div',
      { class: 'home-title' },
      h('div', { class: 'logo' }, h('span', { class: 'logo-small' }, 'DE VOLTA À'), h('span', { class: 'logo-big' }, 'RUA')),
      h('p', { class: 'logo-tag' }, 'As brincadeiras de rua, do jeito que a gente lembra.'),
    ),
    h(
      'div',
      { class: 'home-actions' },
      resume,
      play,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { class: 'tile', 'data-testid': 'open-shop', onclick: () => (app.click(), app.go('shop')) },
          h('span', { class: 'tile-icon shop-icon', 'aria-hidden': 'true' }),
          h('span', { class: 'tile-name' }, 'Loja'),
        ),
        h(
          'button',
          { class: 'tile', 'data-testid': 'open-inventory', onclick: () => (app.click(), app.go('inventory')) },
          eq ? marblePreview(eq.look, 13) : null,
          h('span', { class: 'tile-name' }, 'Minhas bolinhas'),
        ),
      ),
      h('div', { class: 'row row-small' }, locked('multiplayer'), locked('arena'), locked('events')),
      h('p', { class: 'soon' }, 'Em breve na rua: ', soon.map((g) => g.name).join(' · ')),
    ),
  );
  return { el };
}
