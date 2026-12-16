import type { App, Screen } from '../../app/App';
import type { AttributeKey, AttributeSet, Equipment } from '../../core/contracts';
import { ATTRIBUTE_HINTS, ATTRIBUTE_KEYS, ATTRIBUTE_LABELS, attributeKeysFor, attributeMeta, effectiveAttributes } from '../../core/attributes/attributes';
import { buy, canBuy, canUpgrade, canUpgradeSkill, equip, findOwned, SHOP_ERROR_TEXT, skillLevel, upgrade, upgradeCost, upgradeSkill } from '../../core/equipment/shop';
import { SKILLS } from '../../config/skills';
import { getGame } from '../../games/registry/registry';
import { equipmentPreview } from '../equipmentPreview';
import { MARBLE_CATALOG, RARITY_LABEL } from '../../games/marbles/equipment/catalog';
import { coinIcon, fmt, h } from '../dom';
import { confirmDialog, toast } from '../overlay';
import { marblePreview } from '../marblePreview';
import { topBar } from './home';

/** Barras de atributo; com `compare`, mostra a diferença em relação à bolinha equipada. */
export function attrBars(a: AttributeSet, compare: AttributeSet | null, compact = false, gameId = 'marbles'): HTMLElement {
  const keys = gameId === 'marbles' ? ATTRIBUTE_KEYS : attributeKeysFor(gameId);
  return h(
    'div',
    { class: `attrs ${compact ? 'attrs-compact' : ''}` },
    ...keys.map((k) => {
      const d = compare ? a[k] - compare[k] : 0;
      return h(
        'div',
        { class: `attr attr-${k}` },
        h('span', { class: 'attr-name' }, gameId === 'marbles' ? ATTRIBUTE_LABELS[k] : attributeMeta(gameId, k).label),
        h('span', { class: 'attr-bar' }, h('span', { class: 'attr-fill', style: `width:${a[k]}%` })),
        h('span', { class: 'attr-val' }, String(a[k])),
        compare ? h('span', { class: `attr-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}` }, d === 0 ? '=' : `${d > 0 ? '+' : ''}${d}`) : null,
      );
    }),
  );
}

const weightLabel = (m: number) => (m >= 2 ? 'Muito pesada' : m >= 1.15 ? 'Pesada' : m >= 1.05 ? 'Um pouco pesada' : 'Normal');
const handlingLabel = (hd: number) => (hd >= 1.8 ? 'Difícil de domar' : hd <= 0.7 ? 'Muito obediente' : hd <= 0.8 ? 'Obediente' : 'Normal');

/** Categorias da loja: uma por brincadeira disponível + Melhorias (habilidades). Moeda única: Tostões. */
export function shopCategories(): { id: string; name: string; noun: { one: string; many: string; article: 'a' | 'o' } }[] {
  const out: { id: string; name: string; noun: { one: string; many: string; article: 'a' | 'o' } }[] = [];
  for (const id of ['marbles', 'kite', 'leapfrog']) {
    const g = getGame(id);
    if (!g || g.status !== 'available' || !g.equipment?.length) continue;
    const noun = g.equipmentNoun ?? { one: 'bolinha', many: 'bolinhas', article: 'a' as const };
    out.push({ id, name: noun.many[0].toUpperCase() + noun.many.slice(1), noun });
  }
  if (out.some((c) => SKILLS[c.id]?.length)) out.push({ id: 'skills', name: 'Melhorias', noun: { one: 'melhoria', many: 'melhorias', article: 'a' } });
  return out;
}

export function shopScreen(app: App, initialTab: 'shop' | 'inventory', initialCategory = 'marbles'): Screen {
  let tab = initialTab;
  const cats = shopCategories();
  let cat = cats.some((c) => c.id === initialCategory) ? initialCategory : 'marbles';
  const curCat = () => cats.find((c) => c.id === cat) ?? cats[0];
  const catalog = (): Equipment[] => (cat === 'marbles' ? MARBLE_CATALOG : (getGame(cat)?.equipment ?? []));
  const list = h('div', { class: 'card-list' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const catRow = h('div', { class: 'cat-row', role: 'tablist', 'aria-label': 'Categorias' });
  const body = h('div', { class: 'page-body' }, catRow, tabs, list);
  const el = h('main', { class: 'page shop', 'data-testid': tab === 'shop' ? 'shop' : 'inventory' });
  let header = topBar(app, { back: () => app.go('home'), title: 'Loja' });
  el.append(header, body);

  const refreshHeader = () => {
    const nh = topBar(app, { back: () => app.go('home'), title: tab === 'shop' || cat === 'skills' ? 'Loja' : `Minh${curCat().noun.article}s ${curCat().noun.many}` });
    header.replaceWith(nh);
    header = nh;
  };

  const render = () => {
    const p = app.profile;
    refreshHeader();
    catRow.replaceChildren(
      ...cats.map((c) =>
        h(
          'button',
          {
            class: `cat ${c.id === cat ? 'selected' : ''}`,
            role: 'tab',
            'aria-selected': String(c.id === cat),
            'data-testid': `cat-${c.id}`,
            onclick: () => {
              app.click();
              cat = c.id;
              app.shopCategory = c.id;
              render();
            },
          },
          c.name,
        ),
      ),
    );
    catRow.classList.toggle('hidden', cats.length < 2);
    tabs.classList.toggle('hidden', cat === 'skills');
    if (cat === 'skills') return renderSkills();
    tabs.replaceChildren(
      ...(['shop', 'inventory'] as const).map((t) =>
        h(
          'button',
          {
            class: `tab ${t === tab ? 'selected' : ''}`,
            role: 'tab',
            'aria-selected': String(t === tab),
            'data-testid': `tab-${t}`,
            onclick: () => {
              app.click();
              tab = t;
              history.replaceState(null, '', `#/${t}`);
              render();
            },
          },
          t === 'shop' ? 'Loja' : `Minh${curCat().noun.article}s ${curCat().noun.many}`,
        ),
      ),
    );
    const items = catalog().filter((m) => (tab === 'shop' ? true : !!findOwned(p, m.id)));
    const eqId = p.equipped[cat];
    const fem = curCat().noun.article === 'a';
    list.replaceChildren(
      ...items.map((m) => {
        const owned = findOwned(p, m.id);
        const attrs = effectiveAttributes(m, owned);
        const locked = !owned && p.level < m.unlock.minLevel;
        let status: HTMLElement;
        if (eqId === m.id) status = h('span', { class: 'badge badge-eq' }, fem ? 'Equipada' : 'Equipado');
        else if (owned) status = h('span', { class: 'badge' }, fem ? 'Sua' : 'Seu');
        else if (locked) status = h('span', { class: 'badge badge-lock' }, `🔒 Nível ${m.unlock.minLevel}`);
        else status = h('span', { class: `price ${p.coins < m.price ? 'short' : ''}` }, coinIcon(), fmt(m.price));
        const lv = owned ? Object.values(owned.upgrades ?? {}).reduce((s, v) => s + (v ?? 0), 0) : 0;
        return h(
          'button',
          { class: `item-card paper rarity-${m.rarity} ${locked ? 'locked' : ''}`, 'data-testid': `item-${m.id}`, onclick: () => (app.click(), openDetail(m)) },
          equipmentPreview(m, 24),
          h(
            'div',
            { class: 'item-info' },
            h('div', { class: 'item-head' }, h('strong', {}, m.name), h('span', { class: `rarity rarity-${m.rarity}` }, RARITY_LABEL[m.rarity])),
            attrBars(attrs, null, true, cat),
            owned && lv > 0 ? h('span', { class: 'small muted' }, `Melhorias: ${lv}`) : null,
          ),
          status,
        );
      }),
    );
    if (tab === 'inventory') {
      list.append(h('button', { class: 'btn btn-ghost', onclick: () => (app.click(), (tab = 'shop'), history.replaceState(null, '', '#/shop'), render()) }, `Ver mais ${curCat().noun.many} na loja`));
    }
  };

  /** Melhorias: habilidades passivas por brincadeira (somam pontos de atributo). */
  const renderSkills = () => {
    const p = app.profile;
    const groups = cats.filter((c) => c.id !== 'skills' && SKILLS[c.id]?.length);
    list.replaceChildren(
      h('p', { class: 'small muted' }, 'Melhorias valem para qualquer equipamento daquela brincadeira. Seu saldo: ', coinIcon(), h('strong', {}, fmt(p.coins))),
      ...groups.flatMap((g) => [
        h('h2', { class: 'section-title' }, getGame(g.id)?.name ?? g.name),
        ...SKILLS[g.id].map((sk) => {
          const lvl = skillLevel(p, g.id, sk.key);
          const c = canUpgradeSkill(p, g.id, sk.key);
          const max = lvl >= sk.maxLevel;
          return h(
            'div',
            { class: 'upgrade-row paper', 'data-testid': `skill-${g.id}-${sk.key}` },
            h(
              'div',
              { class: 'upgrade-info' },
              h('strong', {}, sk.name),
              h('span', { class: 'pips', 'aria-label': `Nível ${lvl} de ${sk.maxLevel}` }, ...Array.from({ length: sk.maxLevel }, (_, i) => h('span', { class: `pip ${i < lvl ? 'on' : ''}` }))),
              h('span', { class: 'small muted hint' }, `${sk.description} (+${sk.pointsPerLevel} por nível)`),
              !max && !c.ok && c.error === 'level-locked' ? h('span', { class: 'small warn' }, `Libera no nível ${c.minLevel}`) : null,
            ),
            max
              ? h('span', { class: 'badge' }, 'MÁX')
              : h(
                  'button',
                  {
                    class: 'btn btn-small',
                    'data-testid': `skill-up-${g.id}-${sk.key}`,
                    disabled: !c.ok,
                    onclick: async () => {
                      const cost = c.cost ?? 0;
                      const ok = await confirmDialog('Comprar melhoria?', `${sk.name} vai para o nível ${lvl + 1} por ${fmt(cost)} Tostões. Saldo depois: ${fmt(app.profile.coins - cost)}.`, 'Comprar');
                      if (!ok) return app.click('back');
                      let res: ReturnType<typeof upgradeSkill> = { ok: false, error: 'unknown-item' };
                      app.save.update((pp) => {
                        res = upgradeSkill(pp, g.id, sk.key);
                      });
                      if (res.ok) {
                        app.audio.play('levelup', 0.6);
                        toast(`${sk.name} melhorou!`, 'good');
                      } else {
                        app.audio.play('error');
                        toast(SHOP_ERROR_TEXT[res.error], 'bad');
                      }
                      render();
                    },
                  },
                  coinIcon(),
                  fmt(c.cost ?? sk.costs[lvl] ?? 0),
                ),
          );
        }),
      ]),
    );
  };

  // ---------- detalhe ----------
  let sheet: HTMLElement | null = null;
  let stop3d: (() => void) | null = null;
  /** Bolinha grande; o botão “3D” carrega a prévia tridimensional só quando pedido. */
  const preview3d = (look: string): HTMLElement => {
    // redesenho do detalhe: libera a prévia anterior (nunca mais de um renderizador)
    stop3d?.();
    stop3d = null;
    const box = h('div', { class: 'preview-3d-box' }, marblePreview(look, 40, 'big'));
    const btn = h(
      'button',
      {
        class: 'chip-3d',
        'data-testid': 'preview-3d',
        'aria-label': 'Ver a bolinha em 3D',
        onclick: async () => {
          app.click();
          btn.disabled = true;
          try {
            const mod = await import('../../games/marbles/pov/marblePreview3d');
            stop3d?.();
            box.replaceChildren();
            stop3d = mod.mountMarblePreview(box, look);
          } catch {
            btn.disabled = false;
            toast('Não deu para abrir a vista 3D neste aparelho.', 'bad');
          }
        },
      },
      '3D',
    ) as HTMLButtonElement;
    return h('div', { class: 'preview-3d' }, box, btn);
  };
  const closeDetail = () => {
    stop3d?.();
    stop3d = null;
    sheet?.classList.remove('show');
    const s = sheet;
    window.setTimeout(() => s?.remove(), 200);
    sheet = null;
  };

  const openDetail = (m: Equipment) => {
    closeDetail();
    const wrap: HTMLDivElement = h('div', { class: 'overlay sheet-wrap', onclick: (e: Event) => e.target === wrap && closeDetail() });
    const card = h('div', { class: 'sheet paper', role: 'dialog', 'aria-modal': 'true', 'aria-label': m.name, 'data-testid': 'item-detail' });
    wrap.append(card);
    sheet = wrap;
    document.body.append(wrap);
    requestAnimationFrame(() => wrap.classList.add('show'));

    const draw = () => {
      const p = app.profile;
      const owned = findOwned(p, m.id);
      const attrs = effectiveAttributes(m, owned);
      const gid = m.gameId;
      const cat0 = cats.find((c) => c.id === gid) ?? curCat();
      const fem = cat0.noun.article === 'a';
      const eqItem = (gid === 'marbles' ? MARBLE_CATALOG : (getGame(gid)?.equipment ?? [])).find((x) => x.id === p.equipped[gid]) ?? m;
      const eqAttrs = effectiveAttributes(eqItem, findOwned(p, eqItem.id));
      const isEq = p.equipped[gid] === m.id;
      const actions: HTMLElement[] = [];

      if (!owned) {
        const c = canBuy(p, m);
        const btn = h(
          'button',
          {
            class: 'btn btn-primary btn-wide',
            'data-testid': 'buy',
            disabled: !c.ok,
            onclick: async () => {
              const ok = await confirmDialog(`Comprar ${cat0.noun.one}?`, `${m.name} por ${fmt(m.price)} Tostões. Seu saldo vai ficar em ${fmt(app.profile.coins - m.price)}.`, 'Comprar');
              if (!ok) return app.click('back');
              let res: ReturnType<typeof buy> = { ok: false, error: 'unknown-item' };
              app.save.update((pp) => {
                res = buy(pp, m);
                if (res.ok) equip(pp, m);
              });
              if (res.ok) {
                app.audio.play('buy');
                app.vibrate([15, 40, 15]);
                toast(fem ? `${m.name} é sua! Já está equipada.` : `${m.name} é seu! Já está equipado.`, 'good');
              } else {
                app.audio.play('error');
                toast(SHOP_ERROR_TEXT[res.error], 'bad');
              }
              render();
              draw();
            },
          },
          'Comprar ',
          coinIcon(),
          fmt(m.price),
        );
        actions.push(btn);
        if (!c.ok) actions.push(h('p', { class: 'small warn center', 'data-testid': 'buy-error' }, c.error === 'insufficient-funds' ? `Faltam ${fmt(m.price - p.coins)} Tostões. Jogue partidas para ganhar mais!` : SHOP_ERROR_TEXT[c.error]));
      } else if (!isEq) {
        actions.push(
          h(
            'button',
            {
              class: 'btn btn-primary btn-wide',
              'data-testid': 'equip',
              onclick: () => {
                app.save.update((pp) => equip(pp, m));
                app.audio.play('ui');
                toast(`${m.name} ${fem ? 'equipada' : 'equipado'}.`, 'good');
                render();
                draw();
              },
            },
            'Equipar',
          ),
        );
      } else actions.push(h('p', { class: 'center equipped-note' }, `✔ Est${fem ? 'a' : 'e'} é ${fem ? 'a' : 'o'} ${cat0.noun.one} que você está usando`));

      const upgrades = gid !== 'marbles'
        ? h('p', { class: 'small muted center' }, 'Para ficar mais forte nesta brincadeira, veja a aba Melhorias.')
        : owned
        ? h(
            'div',
            { class: 'upgrades' },
            h('h3', {}, 'Melhorias'),
            ...ATTRIBUTE_KEYS.map((k: AttributeKey) => {
              const level = owned.upgrades[k];
              const cost = upgradeCost(m, level);
              const c = canUpgrade(p, m, k);
              return h(
                'div',
                { class: 'upgrade-row', 'data-testid': `upgrade-row-${k}` },
                h(
                  'div',
                  { class: 'upgrade-info' },
                  h('strong', {}, ATTRIBUTE_LABELS[k]),
                  h('span', { class: 'pips', 'aria-label': `Nível ${level} de ${m.maxUpgradeLevel}` }, ...Array.from({ length: m.maxUpgradeLevel }, (_, i) => h('span', { class: `pip ${i < level ? 'on' : ''}` }))),
                  h('span', { class: 'small muted' }, cost === null ? 'Nível máximo' : `Próximo: +${m.upgradeStep} ${ATTRIBUTE_LABELS[k].toLowerCase()} (${attrs[k]} → ${Math.min(100, attrs[k] + m.upgradeStep)})`),
                  h('span', { class: 'small muted hint' }, ATTRIBUTE_HINTS[k]),
                ),
                cost === null
                  ? h('span', { class: 'badge' }, 'MÁX')
                  : h(
                      'button',
                      {
                        class: 'btn btn-small',
                        'data-testid': `upgrade-${k}`,
                        disabled: !c.ok,
                        onclick: async () => {
                          const ok = await confirmDialog('Melhorar bolinha?', `${ATTRIBUTE_LABELS[k]} da ${m.name} vai para o nível ${level + 1} por ${fmt(cost)} Tostões. Saldo depois: ${fmt(app.profile.coins - cost)}.`, 'Melhorar');
                          if (!ok) return app.click('back');
                          let res: ReturnType<typeof upgrade> = { ok: false, error: 'unknown-item' };
                          app.save.update((pp) => {
                            res = upgrade(pp, m, k);
                          });
                          if (res.ok) {
                            app.audio.play('levelup', 0.6);
                            toast(`${ATTRIBUTE_LABELS[k]} melhorada!`, 'good');
                          } else {
                            app.audio.play('error');
                            toast(SHOP_ERROR_TEXT[res.error], 'bad');
                          }
                          render();
                          draw();
                        },
                      },
                      coinIcon(),
                      fmt(cost),
                    ),
              );
            }),
          )
        : h('p', { class: 'small muted center' }, 'Compre para poder melhorar Potência, Precisão e Controle.');

      card.replaceChildren(
        ...[
        h('button', { class: 'icon-btn sheet-close', 'aria-label': 'Fechar', 'data-testid': 'close-detail', onclick: () => (app.click('back'), closeDetail()) }, '✕'),
        h(
          'div',
          { class: 'detail-head' },
          gid === 'marbles' ? preview3d(m.look) : h('div', { class: 'preview-3d' }, h('div', { class: 'preview-3d-box' }, equipmentPreview(m, 40))),
          h(
            'div',
            {},
            h('h2', {}, m.name),
            h('span', { class: `rarity rarity-${m.rarity}` }, RARITY_LABEL[m.rarity]),
            h('p', { class: 'small' }, m.description),
            gid === 'marbles' ? h('p', { class: 'small muted' }, `Peso: ${weightLabel(m.traits.mass ?? 1)} · Manuseio: ${handlingLabel(m.traits.handling ?? 1)}`) : null,
          ),
        ),
        h('div', { class: 'balance small' }, 'Seu saldo: ', coinIcon(), h('strong', {}, fmt(p.coins))),
        attrBars(attrs, isEq ? null : eqAttrs, false, gid),
        isEq ? null : h('p', { class: 'small muted' }, `Comparando com ${fem ? 'a sua' : 'o seu'} ${eqItem.name}.`),
        ...actions,
        upgrades,
        ].filter((x) => !!x) as HTMLElement[],
      );
    };
    draw();
  };

  render();
  return { el, destroy: closeDetail };
}
