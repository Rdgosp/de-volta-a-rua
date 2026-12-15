import type { App, Screen } from '../../app/App';
import type { Difficulty } from '../../core/contracts';
import { RULESETS } from '../../games/marbles/rules/rulesets';
import { getEquipment } from '../../games/registry/registry';
import { effectiveAttributes } from '../../core/attributes/attributes';
import { findOwned } from '../../core/equipment/shop';
import { h } from '../dom';
import { marblePreview } from '../marblePreview';
import { topBar } from './home';
import { attrBars } from './shop';

const DIFFS: { id: Difficulty; name: string; hint: string }[] = [
  { id: 'easy', name: 'Fácil', hint: 'Juninho ainda está aprendendo' },
  { id: 'normal', name: 'Normal', hint: 'Joga direitinho' },
  { id: 'hard', name: 'Difícil', hint: 'O craque da rua' },
];

/** Preparação da partida: regra, dificuldade e bolinha. JOGAR → COMEÇAR = 2 toques. */
export function playScreen(app: App): Screen {
  const p = app.profile;
  let rulesetId = RULESETS.some((r) => r.id === p.settings.rulesetId) ? p.settings.rulesetId : RULESETS[0].id;
  let diff: Difficulty = p.settings.difficulty;

  const ruleList = h('div', { class: 'choice-list', role: 'radiogroup', 'aria-label': 'Regras' });
  const renderRules = () => {
    ruleList.replaceChildren(
      ...RULESETS.map((r) =>
        h(
          'button',
          {
            class: `choice ${r.id === rulesetId ? 'selected' : ''}`,
            role: 'radio',
            'aria-checked': String(r.id === rulesetId),
            'data-testid': `ruleset-${r.id}`,
            onclick: () => {
              app.click();
              rulesetId = r.id;
              renderRules();
            },
          },
          h('span', { class: 'choice-name' }, r.name, r.category === 'regional' ? h('span', { class: 'tag tag-soft' }, 'variação') : null),
          h('span', { class: 'choice-desc' }, r.description),
        ),
      ),
    );
  };
  renderRules();

  const diffRow = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Dificuldade' });
  const diffHint = h('p', { class: 'small muted center' });
  const renderDiff = () => {
    diffRow.replaceChildren(
      ...DIFFS.map((d) =>
        h(
          'button',
          {
            class: `seg-btn ${d.id === diff ? 'selected' : ''}`,
            role: 'radio',
            'aria-checked': String(d.id === diff),
            'data-testid': `diff-${d.id}`,
            onclick: () => {
              app.click();
              diff = d.id;
              renderDiff();
            },
          },
          d.name,
        ),
      ),
    );
    diffHint.textContent = DIFFS.find((d) => d.id === diff)!.hint;
  };
  renderDiff();

  const eq = getEquipment('marbles', p.equipped['marbles'] ?? 'marble-common')!;
  const attrs = effectiveAttributes(eq, findOwned(p, eq.id));
  const equipped = h(
    'button',
    { class: 'equipped-card paper', 'data-testid': 'change-marble', onclick: () => (app.click(), app.go('inventory')) },
    marblePreview(eq.look, 22),
    h('div', { class: 'equipped-info' }, h('span', { class: 'small muted' }, 'Sua bolinha'), h('strong', {}, eq.name), attrBars(attrs, null, true)),
    h('span', { class: 'link' }, 'Trocar'),
  );

  const start = h(
    'button',
    {
      class: 'btn btn-play btn-start',
      'data-testid': 'start-match',
      onclick: () => {
        app.click();
        app.save.update((pp) => {
          pp.settings.rulesetId = rulesetId;
          pp.settings.difficulty = diff;
        });
        app.startMatch({ rulesetId, difficulty: diff, tutorial: false });
      },
    },
    h('span', { class: 'play-label' }, 'COMEÇAR'),
  );

  const el = h(
    'main',
    { class: 'page play', 'data-testid': 'play-setup' },
    topBar(app, { back: () => app.go('home'), title: 'Bolinha de Gude' }),
    h(
      'div',
      { class: 'page-body' },
      h('h2', { class: 'section-title' }, 'Regras'),
      ruleList,
      h('h2', { class: 'section-title' }, 'Contra o Juninho'),
      diffRow,
      diffHint,
      equipped,
      h('button', { class: 'btn btn-ghost small', 'data-testid': 'replay-tutorial', onclick: () => (app.click(), app.startMatch({ tutorial: true })) }, 'Como jogar? Partida com dicas'),
    ),
    h('div', { class: 'page-foot' }, start),
  );
  return { el };
}
