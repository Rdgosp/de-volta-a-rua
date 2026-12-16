import type { App, Screen } from '../../app/App';
import type { PlayerSettings } from '../../core/contracts';
import { VERSION_LABEL } from '../../config/version';
import { canInstall, isStandalone, promptInstall, checkForUpdate } from '../../platform/pwa';
import { h } from '../dom';
import { confirmDialog, dialog, toast } from '../overlay';
import { topBar } from './home';
import { SKIN_TONES } from '../../games/marbles/pov/skinTones';

type ToggleKey = 'music' | 'sfx' | 'ambience' | 'vibration' | 'reducedEffects';

export function settingsScreen(app: App): Screen {
  const toggle = (key: ToggleKey, label: string, hint?: string) => {
    const input = h('input', {
      type: 'checkbox',
      role: 'switch',
      'data-testid': `toggle-${key}`,
      onchange: (e: Event) => {
        const v = (e.target as HTMLInputElement).checked;
        app.save.update((p) => {
          (p.settings as PlayerSettings)[key] = v;
        });
        app.click();
        if (key === 'vibration' && v) app.vibrate(30);
      },
    }) as HTMLInputElement;
    input.checked = !!app.profile.settings[key];
    return h('label', { class: 'setting-row' }, h('span', { class: 'setting-text' }, h('span', {}, label), hint ? h('span', { class: 'small muted' }, hint) : null), h('span', { class: 'switch' }, input, h('span', { class: 'switch-ui', 'aria-hidden': 'true' })));
  };


  /** Escolha segmentada que salva direto no perfil. */
  const choice = <K extends keyof PlayerSettings>(key: K, label: string, options: { v: PlayerSettings[K]; t: string }[], hint?: string) => {
    const wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label, 'data-testid': `seg-${String(key)}` });
    const render = () =>
      wrap.replaceChildren(
        ...options.map((o) =>
          h(
            'button',
            {
              class: `seg-btn ${app.profile.settings[key] === o.v ? 'selected' : ''}`,
              role: 'radio',
              'aria-checked': String(app.profile.settings[key] === o.v),
              onclick: () => {
                app.save.update((p) => {
                  (p.settings as PlayerSettings)[key] = o.v;
                });
                app.click();
                render();
              },
            },
            o.t,
          ),
        ),
      );
    render();
    return h('div', { class: 'setting-row setting-col' }, h('span', { class: 'setting-text' }, h('span', {}, label), hint ? h('span', { class: 'small muted' }, hint) : null), wrap);
  };

  const skins = h('div', { class: 'skin-row', role: 'radiogroup', 'aria-label': 'Tom de pele da mão', 'data-testid': 'skin-tones' });
  const renderSkins = () =>
    skins.replaceChildren(
      ...SKIN_TONES.map((c, i) =>
        h('button', {
          class: `skin-dot ${app.profile.settings.skinTone === i ? 'selected' : ''}`,
          role: 'radio',
          'aria-checked': String(app.profile.settings.skinTone === i),
          'aria-label': `Tom ${i + 1}`,
          style: `background:${c}`,
          onclick: () => {
            app.save.update((p) => {
              p.settings.skinTone = i;
            });
            app.click();
            renderSkins();
          },
        }),
      ),
    );
  renderSkins();

  const nameInput = h('input', { class: 'text-input', maxlength: 16, 'aria-label': 'Seu apelido', value: app.profile.name }) as HTMLInputElement;
  nameInput.addEventListener('change', () => {
    const v = nameInput.value.trim().slice(0, 16);
    if (!v) return void (nameInput.value = app.profile.name);
    app.save.update((p) => {
      p.name = v;
    });
    toast('Apelido salvo.', 'good');
  });

  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', class: 'hidden' }) as HTMLInputElement;
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    try {
      const text = await f.text();
      const ok = await confirmDialog('Restaurar cópia?', 'O progresso atual deste aparelho será substituído pelo da cópia.', 'Restaurar', true);
      if (!ok) return;
      app.save.importBackup(text);
      toast('Progresso restaurado!', 'good');
      app.go('home', true);
    } catch {
      app.audio.play('error');
      toast('Arquivo inválido. Nada foi alterado.', 'bad', 3500);
    } finally {
      fileInput.value = '';
    }
  });

  const exportBackup = async () => {
    const data = app.save.exportBackup();
    const name = `de-volta-a-rua-backup-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      const blob = new Blob([data], { type: 'application/json' });
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'De Volta à Rua — cópia do progresso' });
        return;
      }
      const a = h('a', { href: URL.createObjectURL(blob), download: name });
      document.body.append(a);
      a.click();
      a.remove();
      toast('Cópia salva nos downloads.', 'good');
    } catch {
      try {
        await navigator.clipboard.writeText(data);
        toast('Cópia copiada para a área de transferência.', 'good');
      } catch {
        toast('Não foi possível exportar neste navegador.', 'bad');
      }
    }
  };

  const install = h('div', { class: 'install-box' });
  const renderInstall = () => {
    if (isStandalone()) install.replaceChildren(h('p', { class: 'small' }, '✔ O jogo já está instalado neste aparelho.'));
    else
      install.replaceChildren(
        ...[
        canInstall() ? h('button', { class: 'btn btn-primary btn-wide', onclick: async () => (await promptInstall(), renderInstall()) }, 'Instalar na tela inicial') : null,
        h('p', { class: 'small' }, h('strong', {}, 'Android (Chrome): '), 'menu ⋮ → “Instalar app” ou “Adicionar à tela inicial”.'),
        h('p', { class: 'small' }, h('strong', {}, 'iPhone (Safari): '), 'botão Compartilhar → “Adicionar à Tela de Início”.'),
        ].filter((x) => !!x) as HTMLElement[],
      );
  };
  renderInstall();

  const el = h(
    'main',
    { class: 'page settings', 'data-testid': 'settings' },
    topBar(app, { back: () => app.go('home'), title: 'Configurações' }),
    h(
      'div',
      { class: 'page-body' },
      h('h2', { class: 'section-title' }, 'Som e vibração'),
      h('div', { class: 'paper settings-group' }, toggle('sfx', 'Efeitos sonoros'), toggle('music', 'Música'), toggle('ambience', 'Ambiente da rua', 'Passarinhos, vento e a criançada ao longe'), toggle('vibration', 'Vibração')),
      h('h2', { class: 'section-title' }, 'Visão da partida'),
      h(
        'div',
        { class: 'paper settings-group' },
        choice('view', 'Visão', [
          { v: '3d', t: 'Agachado (3D)' },
          { v: '2d', t: 'De cima (2D)' },
        ], 'A vista 3D é experimental. A de cima é a clássica.'),
        choice('quality', 'Qualidade gráfica', [
          { v: 'auto', t: 'Automática' },
          { v: 'low', t: 'Econômica' },
          { v: 'medium', t: 'Média' },
          { v: 'high', t: 'Alta' },
        ], 'Econômica gasta menos bateria.'),
        choice('cameraEffects', 'Movimento da câmera', [
          { v: 'full', t: 'Completo' },
          { v: 'reduced', t: 'Reduzido' },
          { v: 'off', t: 'Parado' },
        ], 'Se sentir enjoo, use “Reduzido” ou “Parado”.'),
        choice('cameraSensitivity', 'Sensibilidade', [
          { v: 0.6, t: 'Baixa' },
          { v: 1, t: 'Normal' },
          { v: 1.5, t: 'Alta' },
        ]),
        choice('handedness', 'Mão de lançar', [
          { v: 'right', t: 'Direita' },
          { v: 'left', t: 'Esquerda' },
        ]),
        h('div', { class: 'setting-row setting-col' }, h('span', { class: 'setting-text' }, 'Tom de pele da mão'), skins),
      ),
      h('h2', { class: 'section-title' }, 'Jogo'),
      h(
        'div',
        { class: 'paper settings-group' },
        h('label', { class: 'setting-row' }, h('span', { class: 'setting-text' }, 'Seu apelido'), nameInput),
        choice('assist', 'Ajuda de iniciante (Pipa e Pula-mula)', [
          { v: 'auto', t: 'Automática' },
          { v: 'on', t: 'Sempre' },
          { v: 'off', t: 'Desligada' },
        ], 'A ajuda facilita o controle, mas nunca ganha a partida sozinha.'),
        toggle('reducedEffects', 'Menos efeitos', 'Sem tremor de tela e com menos partículas'),
        h('button', { class: 'setting-row link-row', 'data-testid': 'tutorial-again', onclick: () => (app.click(), app.startMatch({ tutorial: true })) }, 'Rever o tutorial', h('span', {}, '›')),
      ),
      h('h2', { class: 'section-title' }, 'Seu progresso'),
      h(
        'div',
        { class: 'paper settings-group' },
        h('p', { class: 'small notice', 'data-testid': 'device-notice' }, '📱 Seu progresso fica salvo só neste aparelho e neste navegador. Se limpar os dados do navegador ou trocar de celular, ele se perde. Faça uma cópia de vez em quando.'),
        h('div', { class: 'row' }, h('button', { class: 'btn', 'data-testid': 'export', onclick: exportBackup }, 'Exportar cópia'), h('button', { class: 'btn', 'data-testid': 'import', onclick: () => fileInput.click() }, 'Importar cópia')),
        fileInput,
      ),
      h('h2', { class: 'section-title' }, 'Instalar'),
      h('div', { class: 'paper settings-group' }, install),
      h('h2', { class: 'section-title' }, 'Sobre'),
      h(
        'div',
        { class: 'paper settings-group' },
        h('p', { class: 'small' }, h('strong', {}, 'De Volta à Rua'), ' — protótipo jogável. ', h('span', { 'data-testid': 'version' }, VERSION_LABEL)),
        h('p', { class: 'small muted' }, 'A regra “Triângulo Arcade” é uma adaptação para o celular. Cada rua tinha o seu jeito de jogar bolinha de gude: esta é uma delas, não a única.'),
        h('p', { class: 'small muted' }, 'Sem anúncios e sem compras com dinheiro real nesta versão.'),
        h('button', { class: 'btn btn-ghost small', onclick: async () => toast((await checkForUpdate()) ? 'Atualização encontrada: ela será aplicada em instantes.' : 'Você já está na versão mais recente.', 'info', 3000) }, 'Procurar atualização'),
      ),
      h(
        'button',
        {
          class: 'btn btn-danger-ghost small',
          'data-testid': 'reset',
          onclick: async () => {
            const v = await dialog({
              title: 'Apagar todo o progresso?',
              body: 'Tostões, bolinhas, melhorias e nível deste aparelho serão apagados. Não dá para desfazer (a não ser que você tenha uma cópia exportada).',
              buttons: [
                { label: 'Cancelar', kind: 'ghost', value: 'cancel' },
                { label: 'Apagar tudo', kind: 'danger', value: 'ok' },
              ],
              testid: 'reset-dialog',
            });
            if (v !== 'ok') return;
            app.save.reset();
            app.clearCheckpoint();
            toast('Progresso apagado. Começando do zero!', 'info');
            app.go('home', true);
          },
        },
        'Apagar progresso',
      ),
    ),
  );
  return { el };
}
