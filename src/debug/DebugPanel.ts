import type { App } from '../app/App';
import type { Difficulty } from '../core/contracts';
import { ATTRIBUTE_KEYS } from '../core/attributes/attributes';
import { addXp } from '../core/progression/progression';
import { MARBLE_CATALOG } from '../games/marbles/equipment/catalog';
import { DEFAULT_PHYSICS } from '../games/marbles/physics/config';
import { VERSION_LABEL } from '../config/version';
import { h } from '../ui/dom';
import { confirmDialog, toast } from '../ui/overlay';
import { debugState } from './debugState';

/**
 * Painel do desenvolvedor (abre com ?debug=1). Funciona no celular.
 * Não é mecanismo de segurança: só mexe no save local deste aparelho.
 */
export function mountDebugPanel(app: App): void {
  debugState.enabled = true;
  debugState.showFps = true;
  const fab = h('button', { class: 'dev-fab', 'data-testid': 'dev-toggle', 'aria-label': 'Painel do desenvolvedor' }, 'DEV');
  const fps = h('span', { class: 'dev-fps' }, '');
  const panel = h('div', { class: 'dev-panel', 'data-testid': 'dev-panel', hidden: true });
  document.body.append(fab, fps, panel);
  fab.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) render();
  });
  window.setInterval(() => {
    fps.textContent = app.currentSession && debugState.showFps ? `${debugState.fps} fps` : '';
  }, 500);

  const btn = (label: string, fn: () => void, testid?: string) => h('button', { class: 'dev-btn', 'data-testid': testid, onclick: () => (fn(), render()) }, label);
  const section = (title: string, ...kids: (Node | null)[]) => h('fieldset', {}, h('legend', {}, title), ...kids);

  const slider = (label: string, key: keyof typeof debugState.physics, min: number, max: number, step: number) => {
    const def = DEFAULT_PHYSICS[key];
    const val = debugState.physics[key] ?? def;
    const out = h('span', {}, String(val));
    const input = h('input', { type: 'range', min, max, step, value: val }) as HTMLInputElement;
    input.addEventListener('input', () => {
      debugState.physics[key] = Number(input.value);
      out.textContent = input.value;
    });
    return h('label', { class: 'dev-slider' }, `${label} (padrão ${def}) `, out, input);
  };

  const diagnostics = () =>
    JSON.stringify(
      {
        version: VERSION_LABEL,
        ua: navigator.userAgent,
        viewport: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
        standalone: matchMedia('(display-mode: standalone)').matches,
        route: app.route,
        session: debugState.session?.info() ?? null,
        profile: { level: app.profile.level, xp: app.profile.xp, coins: app.profile.coins, inventory: app.profile.inventory.map((i) => i.itemId), equipped: app.profile.equipped },
        physics: debugState.physics,
        logs: debugState.logs.slice(-30),
      },
      null,
      2,
    );

  function render(): void {
    if (panel.hidden) return;
    const p = app.profile;
    const levelIn = h('input', { type: 'number', min: 1, max: 99, value: p.level, class: 'dev-num' }) as HTMLInputElement;
    const equipSel = h('select', {}, ...MARBLE_CATALOG.map((m) => h('option', { value: m.id, selected: p.equipped['marbles'] === m.id }, m.name))) as HTMLSelectElement;
    const diffSel = h('select', {}, h('option', { value: '' }, '(da partida)'), ...(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => h('option', { value: d, selected: debugState.botDifficulty === d }, d))) as HTMLSelectElement;
    diffSel.addEventListener('change', () => (debugState.botDifficulty = (diffSel.value || null) as Difficulty | null));
    const targetIn = h('input', { type: 'number', min: 1, max: 15, value: debugState.targetCount ?? '', placeholder: 'padrão', class: 'dev-num' }) as HTMLInputElement;
    targetIn.addEventListener('change', () => (debugState.targetCount = targetIn.value ? Math.max(1, Math.min(15, Number(targetIn.value))) : null));
    const info = debugState.session ? h('pre', { class: 'dev-pre' }, JSON.stringify(debugState.session.info(), null, 1)) : h('p', {}, 'Sem partida em andamento.');

    panel.replaceChildren(
      h('div', { class: 'dev-head' }, h('strong', {}, 'Painel DEV'), h('span', { class: 'small' }, VERSION_LABEL), h('button', { class: 'dev-btn', onclick: () => (panel.hidden = true) }, '✕')),
      h('p', { class: 'dev-warn' }, 'Só altera o save deste aparelho. ?debug=1 não é segurança.'),
      section(
        'Economia',
        btn('+100 Tostões', () => app.save.update((pp) => void (pp.coins += 100)), 'dev-coins-100'),
        btn('+1000', () => app.save.update((pp) => void (pp.coins += 1000)), 'dev-coins-1000'),
        btn('Zerar', () => app.save.update((pp) => void (pp.coins = 0))),
        btn('+200 XP', () => app.save.update((pp) => void addXp(pp, 200))),
        h('div', {}, 'Nível ', levelIn, btn('Definir', () => app.save.update((pp) => ((pp.level = Math.max(1, Math.min(99, Number(levelIn.value) || 1))), (pp.xp = 0))))),
      ),
      section(
        'Bolinhas',
        btn('Liberar todas', () =>
          app.save.update((pp) => {
            for (const m of MARBLE_CATALOG) if (!pp.inventory.some((i) => i.itemId === m.id)) pp.inventory.push({ itemId: m.id, acquiredAt: Date.now(), upgrades: { power: 0, precision: 0, control: 0 } });
          }),
        ),
        h('div', {}, equipSel, btn('Equipar', () => app.save.update((pp) => {
          if (!pp.inventory.some((i) => i.itemId === equipSel.value)) pp.inventory.push({ itemId: equipSel.value, acquiredAt: Date.now(), upgrades: { power: 0, precision: 0, control: 0 } });
          pp.equipped['marbles'] = equipSel.value;
        }))),
        btn('Melhorias no máximo', () => app.save.update((pp) => {
          for (const it of pp.inventory) {
            const m = MARBLE_CATALOG.find((x) => x.id === it.itemId);
            if (m) for (const k of ATTRIBUTE_KEYS) it.upgrades[k] = m.maxUpgradeLevel;
          }
        })),
        btn('Zerar melhorias', () => app.save.update((pp) => pp.inventory.forEach((it) => ATTRIBUTE_KEYS.forEach((k) => (it.upgrades[k] = 0))))),
      ),
      section(
        'Partida',
        h('div', {}, 'Dificuldade do bot ', diffSel),
        h('div', {}, 'Bolinhas no triângulo ', targetIn),
        h('label', {}, (() => {
          const c = h('input', { type: 'checkbox' }) as HTMLInputElement;
          c.checked = debugState.showPhysics;
          c.addEventListener('change', () => (debugState.showPhysics = c.checked));
          return c;
        })(), ' Mostrar física'),
        h('div', {}, btn('Recomeçar partida', () => debugState.session?.restart(), 'dev-restart'), btn('Vencer agora', () => debugState.session?.finishNow?.('win'), 'dev-win'), btn('Perder agora', () => debugState.session?.finishNow?.('loss'))),
        info,
      ),
      section(
        'Pipa e Pula-mula',
        h('p', { class: 'small' }, 'O FPS aparece no canto da partida. "Vencer agora" encerra a pipa ou a pula-mula contando o que já foi jogado.'),
        h('div', {}, 'Fila da Pula-mula: ', h('strong', { 'data-testid': 'dev-lf-people' }, debugState.leapfrogPeople ? `${debugState.leapfrogPeople} pessoas` : 'normal')),
        h('div', {},
          btn('Fila de 20 pessoas', () => (debugState.leapfrogPeople = 20), 'dev-lf-20'),
          btn('Fila normal', () => (debugState.leapfrogPeople = null)),
        ),
        h('p', { class: 'small' }, 'Vale na próxima partida ou ao recomeçar.'),
        btn(debugState.unlockAll ? 'Travar desafios de novo' : 'Liberar todos os desafios', () => (debugState.unlockAll = !debugState.unlockAll), 'dev-unlock-all'),
      ),
      section(
        'Física (vale ao recomeçar)',
        slider('Atrito', 'friction', 5, 80, 1),
        slider('Restituição', 'restitution', 0.3, 1, 0.01),
        slider('Velocidade máx.', 'baseMaxSpeed', 40, 160, 1),
        slider('Amortecimento', 'linearDamping', 0, 2, 0.05),
        btn('Restaurar padrão', () => (debugState.physics = {})),
      ),
      section(
        'Diagnóstico',
        btn('Copiar diagnóstico', () => {
          navigator.clipboard?.writeText(diagnostics()).then(
            () => toast('Diagnóstico copiado.', 'good'),
            () => toast('Não deu para copiar.', 'bad'),
          );
        }),
        btn('Limpar logs', () => (debugState.logs.length = 0)),
        h('pre', { class: 'dev-pre dev-logs', 'data-testid': 'dev-logs' }, debugState.logs.length ? debugState.logs.slice(-20).map((l) => `[${l.level}] ${new Date(l.t).toLocaleTimeString()} ${l.msg}`).join('\n') : 'Sem erros registrados.'),
      ),
      section(
        'Perigo',
        h('button', {
          class: 'dev-btn danger',
          onclick: async () => {
            if (!(await confirmDialog('Resetar progresso?', 'Apaga todo o save deste aparelho.', 'Resetar', true))) return;
            app.save.reset();
            app.clearCheckpoint();
            app.go('home', true);
            render();
          },
        }, 'Resetar progresso'),
      ),
    );
  }
  debugState.listeners.add(() => {
    const logs = panel.querySelector('.dev-logs');
    if (logs && !panel.hidden) logs.textContent = debugState.logs.slice(-20).map((l) => `[${l.level}] ${l.msg}`).join('\n');
  });
}
