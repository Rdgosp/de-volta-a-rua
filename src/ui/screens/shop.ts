import type { App, Screen } from '../../app/App';
import type { AttributeKey, AttributeSet, Equipment } from '../../core/contracts';
import { ATTRIBUTE_HINTS, ATTRIBUTE_KEYS, ATTRIBUTE_LABELS, effectiveAttributes } from '../../core/attributes/attributes';
import { buy, canBuy, canUpgrade, equip, findOwned, SHOP_ERROR_TEXT, upgrade, upgradeCost } from '../../core/equipment/shop';
import { MARBLE_CATALOG, RARITY_LABEL } from '../../games/marbles/equipment/catalog';
import { coinIcon, fmt, h } from '../dom';
import { confirmDialog, toast } from '../overlay';
import { marblePreview } from '../marblePreview';
import { topBar } from './home';

/** Barras de atributo; com `compare`, mostra a diferença em relação à bolinha equipada. */
export function attrBars(a: AttributeSet, compare: AttributeSet | null, compact = false): HTMLElement {
  return h(
    'div',
    { class: `attrs ${compact ? 'attrs-compact' : ''}` },
    ...ATTRIBUTE_KEYS.map((k) => {
      const d = compare ? a[k] - compare[k] : 0;
      return h(
        'div',
        { class: `attr attr-${k}` },
        h('span', { class: 'attr-name' }, ATTRIBUTE_LABELS[k]),
        h('span', { class: 'attr-bar' }, h('span', { class: 'attr-fill', style: `width:${a[k]}%` })),
        h('span', { class: 'attr-val' }, String(a[k])),
        compare ? h('span', { class: `attr-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}` }, d === 0 ? '=' : `${d > 0 ? '+' : ''}${d}`) : null,
      );
    }),
  );
}

const weightLabel = (m: number) => (m >= 2 ? 'Muito pesada' : m >= 1.15 ? 'Pesada' : m >= 1.05 ? 'Um pouco pesada' : 'Normal');
const handlingLabel = (hd: number) => (hd >= 1.8 ? 'Difícil de domar' : hd <= 0.7 ? 'Muito obediente' : hd <= 0.8 ? 'Obediente' : 'Normal');

export function shopScreen(app: App, initialTab: 'shop' | 'inventory'): Screen {
  let tab = initialTab;
  const list = h('div', { class: 'card-list' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const body = h('div', { class: 'page-body' }, tabs, list);
  const el = h('main', { class: 'page shop', 'data-testid': tab === 'shop' ? 'shop' : 'inventory' });
  let header = topBar(app, { back: () => app.go('home'), title: 'Loja' });
  el.append(header, body);

  const refreshHeader = () => {
    const nh = topBar(app, { back: () => app.go('home'), title: tab === 'shop' ? 'Loja' : 'Minhas bolinhas' });
    header.replaceWith(nh);
    header = nh;
  };

  const render = () => {
    const p = app.profile;
    refreshHeader();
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
          t === 'shop' ? 'Loja' : 'Minhas bolinhas',
        ),
      ),
    );
    const items = MARBLE_CATALOG.filter((m) => (tab === 'shop' ? true : !!findOwned(p, m.id)));
    const eqId = p.equipped['marbles'];
    list.replaceChildren(
      ...items.map((m) => {
        const owned = findOwned(p, m.id);
        const attrs = effectiveAttributes(m, owned);
        const locked = !owned && p.level < m.unlock.minLevel;
        let status: HTMLElement;
        if (eqId === m.id) status = h('span', { class: 'badge badge-eq' }, 'Equipada');
        else if (owned) status = h('span', { class: 'badge' }, 'Sua');
        else if (locked) status = h('span', { class: 'badge badge-lock' }, `🔒 Nível ${m.unlock.minLevel}`);
        else status = h('span', { class: `price ${p.coins < m.price ? 'short' : ''}` }, coinIcon(), fmt(m.price));
        const lv = owned ? ATTRIBUTE_KEYS.reduce((s, k) => s + owned.upgrades[k], 0) : 0;
        return h(
          'button',
          { class: `item-card paper rarity-${m.rarity} ${locked ? 'locked' : ''}`, 'data-testid': `item-${m.id}`, onclick: () => (app.click(), openDetail(m)) },
          marblePreview(m.look, 24),
          h(
            'div',
            { class: 'item-info' },
            h('div', { class: 'item-head' }, h('strong', {}, m.name), h('span', { class: `rarity rarity-${m.rarity}` }, RARITY_LABEL[m.rarity])),
            attrBars(attrs, null, true),
            owned && lv > 0 ? h('span', { class: 'small muted' }, `Melhorias: ${lv}`) : null,
          ),
          status,
        );
      }),
    );
    if (tab === 'inventory') {
      list.append(h('button', { class: 'btn btn-ghost', onclick: () => (app.click(), (tab = 'shop'), history.replaceState(null, '', '#/shop'), render()) }, 'Ver mais bolinhas na loja'));
    }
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
      const eqItem = MARBLE_CATALOG.find((x) => x.id === p.equipped['marbles'])!;
      const eqAttrs = effectiveAttributes(eqItem, findOwned(p, eqItem.id));
      const isEq = p.equipped['marbles'] === m.id;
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
              const ok = await confirmDialog('Comprar bolinha?', `${m.name} por ${fmt(m.price)} Tostões. Seu saldo vai ficar em ${fmt(app.profile.coins - m.price)}.`, 'Comprar');
              if (!ok) return app.click('back');
              let res: ReturnType<typeof buy> = { ok: false, error: 'unknown-item' };
              app.save.update((pp) => {
                res = buy(pp, m);
                if (res.ok) equip(pp, m);
              });
              if (res.ok) {
                app.audio.play('buy');
                app.vibrate([15, 40, 15]);
                toast(`${m.name} é sua! Já está equipada.`, 'good');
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
                toast(`${m.name} equipada.`, 'good');
                render();
                draw();
              },
            },
            'Equipar',
          ),
        );
      } else actions.push(h('p', { class: 'center equipped-note' }, '✔ Esta é a bolinha que você está usando'));

      const upgrades = owned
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
          preview3d(m.look),
          h(
            'div',
            {},
            h('h2', {}, m.name),
            h('span', { class: `rarity rarity-${m.rarity}` }, RARITY_LABEL[m.rarity]),
            h('p', { class: 'small' }, m.description),
            h('p', { class: 'small muted' }, `Peso: ${weightLabel(m.traits.mass ?? 1)} · Manuseio: ${handlingLabel(m.traits.handling ?? 1)}`),
          ),
        ),
        h('div', { class: 'balance small' }, 'Seu saldo: ', coinIcon(), h('strong', {}, fmt(p.coins))),
        attrBars(attrs, isEq ? null : eqAttrs),
        isEq ? null : h('p', { class: 'small muted' }, `Comparando com a sua ${eqItem.name}.`),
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
