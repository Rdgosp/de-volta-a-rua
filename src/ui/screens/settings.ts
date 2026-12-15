import type { App, Screen } from '../../app/App';
import type { PlayerSettings } from '../../core/contracts';
import { VERSION_LABEL } from '../../config/version';
import { canInstall, isStandalone, promptInstall, checkForUpdate } from '../../platform/pwa';
import { h } from '../dom';
import { confirmDialog, dialog, toast } from '../overlay';
import { topBar } from './home';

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
      h('h2', { class: 'section-title' }, 'Jogo'),
      h(
        'div',
        { class: 'paper settings-group' },
        h('label', { class: 'setting-row' }, h('span', { class: 'setting-text' }, 'Seu apelido'), nameInput),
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
