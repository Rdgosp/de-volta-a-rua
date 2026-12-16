import type { App, Screen } from '../../app/App';
import type { Difficulty } from '../../core/contracts';
import { effectiveAttributes, skillModifiers } from '../../core/attributes/attributes';
import { findOwned } from '../../core/equipment/shop';
import { getEquipment, getGame } from '../../games/registry/registry';
import { fmt, h } from '../dom';
import { equipmentPreview } from '../equipmentPreview';
import { topBar } from './home';
import { attrBars } from './shop';

const DIFFS: { id: Difficulty; name: string }[] = [
  { id: 'easy', name: 'Fácil' },
  { id: 'normal', name: 'Normal' },
  { id: 'hard', name: 'Difícil' },
];

const VARIANT_KEY = (id: string) => `dvr.variant.${id}`;

/** Preparação genérica (Pipa, Pula-mula…): variante, dificuldade, desafio, equipamento e recordes. */
export function gameSetupScreen(app: App, gameId: string): Screen {
  const game = getGame(gameId)!;
  const p = app.profile;
  const variants = game.variants ?? [];
  let variant = (() => {
    try {
      const v = sessionStorage.getItem(VARIANT_KEY(gameId));
      if (v && variants.some((x) => x.id === v)) return v;
    } catch {
      /* ignorado */
    }
    return variants[0]?.id;
  })();
  let diff: Difficulty = p.settings.difficulty ?? 'normal';
  const challenges = game.challenges ?? [];
  // desafio: o primeiro ainda sem estrela (ou o último liberado)
  const unlockedCount = () => {
    let n = 1;
    for (let i = 0; i < challenges.length - 1; i++) if ((p.challengeStars?.[challenges[i].id] ?? 0) > 0) n = i + 2;
    return Math.min(challenges.length, n);
  };
  let challengeId = challenges[Math.max(0, unlockedCount() - 1)]?.id;

  const variantList = h('div', { class: 'choice-list', role: 'radiogroup', 'aria-label': 'Modo' });
  const extra = h('div', { class: 'setup-extra' });

  const renderExtra = () => {
    const v = variants.find((x) => x.id === variant);
    const parts: HTMLElement[] = [];
    if (v?.needsDifficulty) {
      parts.push(h('h2', { class: 'section-title' }, `Contra o ${game.opponentName ?? 'adversário'}`));
      parts.push(
        h(
          'div',
          { class: 'seg', role: 'radiogroup', 'aria-label': 'Dificuldade' },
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
                  renderExtra();
                },
              },
              d.name,
            ),
          ),
        ),
      );
    }
    if (variant === 'challenge' && challenges.length) {
      const open = unlockedCount();
      parts.push(h('h2', { class: 'section-title' }, 'Desafios'));
      parts.push(
        h(
          'div',
          { class: 'challenge-grid', 'data-testid': 'challenge-list' },
          ...challenges.map((c, i) => {
            const stars = p.challengeStars?.[c.id] ?? 0;
            const locked = i >= open && !app.debugUnlockAll;
            return h(
              'button',
              {
                class: `challenge ${c.id === challengeId ? 'selected' : ''} ${locked ? 'locked' : ''}`,
                disabled: locked,
                'data-testid': `challenge-${c.id}`,
                title: c.description,
                onclick: () => {
                  app.click();
                  challengeId = c.id;
                  renderExtra();
                },
              },
              h('span', { class: 'ch-num' }, String(i + 1)),
              h('span', { class: 'ch-name small' }, c.name),
              h('span', { class: 'ch-stars', 'aria-label': `${stars} de 3 estrelas` }, locked ? '🔒' : '★'.repeat(stars) + '☆'.repeat(3 - stars)),
            );
          }),
        ),
      );
      const sel = challenges.find((c) => c.id === challengeId);
      if (sel) parts.push(h('p', { class: 'small muted center' }, sel.description));
    }
    if (v?.rewardNote) parts.push(h('p', { class: 'small muted center' }, v.rewardNote));
    extra.replaceChildren(...parts);
  };

  const renderVariants = () => {
    variantList.replaceChildren(
      ...variants.map((v) =>
        h(
          'button',
          {
            class: `choice ${v.id === variant ? 'selected' : ''}`,
            role: 'radio',
            'aria-checked': String(v.id === variant),
            'data-testid': `variant-${v.id}`,
            onclick: () => {
              app.click();
              variant = v.id;
              try {
                sessionStorage.setItem(VARIANT_KEY(gameId), v.id);
              } catch {
                /* ignorado */
              }
              renderVariants();
              renderExtra();
            },
          },
          h('span', { class: 'choice-name' }, v.name),
          h('span', { class: 'choice-desc' }, v.description),
        ),
      ),
    );
  };
  renderVariants();
  renderExtra();

  const eq = getEquipment(gameId, p.equipped[gameId] ?? game.starterItemId ?? '');
  const noun = game.equipmentNoun;
  const equipped = eq
    ? h(
        'button',
        { class: 'equipped-card paper', 'data-testid': 'change-equipment', onclick: () => (app.click(), app.openShop('inventory', gameId)) },
        equipmentPreview(eq, 22),
        h(
          'div',
          { class: 'equipped-info' },
          h('span', { class: 'small muted' }, noun ? `${noun.article === 'a' ? 'Sua' : 'Seu'} ${noun.one}` : 'Equipado'),
          h('strong', {}, eq.name),
          attrBars(effectiveAttributes(eq, findOwned(p, eq.id), skillModifiers(gameId, p.skills?.[gameId])), null, true, gameId),
        ),
        h('span', { class: 'link' }, 'Trocar'),
      )
    : null;

  const recs = Object.entries(game.recordLabels ?? {})
    .map(([k, l]) => ({ l, v: p.records?.[k] ?? 0 }))
    .filter((r) => r.v > 0);
  const records = recs.length
    ? h('div', { class: 'setup-records small', 'data-testid': 'setup-records' }, ...recs.map((r) => h('span', {}, `${r.l.label}: `, h('strong', {}, `${fmt(r.v)}${r.l.unit}`))))
    : null;

  const start = h(
    'button',
    {
      class: 'btn btn-play btn-start',
      'data-testid': 'start-match',
      onclick: () => {
        app.click();
        app.save.update((pp) => {
          pp.settings.difficulty = diff;
        });
        app.startGame(gameId, { variant, difficulty: diff, options: challengeId && variant === 'challenge' ? { challengeId } : undefined });
      },
    },
    h('span', { class: 'play-label' }, 'COMEÇAR'),
  );

  const el = h(
    'main',
    { class: 'page play', 'data-testid': 'game-setup' },
    topBar(app, { back: () => app.go('modes'), title: game.name }),
    h(
      'div',
      { class: 'page-body' },
      h('h2', { class: 'section-title' }, 'Modo'),
      variantList,
      extra,
      equipped,
      records,
      h('button', { class: 'btn btn-ghost small', 'data-testid': 'replay-tutorial', onclick: () => (app.click(), app.startGame(gameId, { variant: variants[0]?.id, difficulty: diff, tutorial: true })) }, 'Como jogar? Partida com dicas'),
    ),
    h('div', { class: 'page-foot' }, start),
  );
  return { el };
}
