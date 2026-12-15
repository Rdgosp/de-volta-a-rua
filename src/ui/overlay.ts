import { h } from './dom';

let toastTimer = 0;

export function toast(text: string, tone: 'info' | 'good' | 'bad' = 'info', ms = 2200): void {
  let el = document.querySelector<HTMLElement>('.toast');
  if (!el) {
    el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(el);
  }
  el.textContent = text;
  el.className = `toast tone-${tone} show`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('show'), ms);
}

export interface DialogButton {
  label: string;
  kind?: 'primary' | 'danger' | 'ghost';
  value: string;
}

/** Diálogo modal simples. Resolve com o `value` do botão (ou 'cancel' ao fechar). */
export function dialog(opts: { title: string; body?: string | Node; buttons: DialogButton[]; testid?: string }): Promise<string> {
  return new Promise((resolve) => {
    const close = (v: string) => {
      wrap.classList.remove('show');
      window.setTimeout(() => wrap.remove(), 180);
      document.removeEventListener('keydown', onKey);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close('cancel');
    const body = typeof opts.body === 'string' ? h('p', {}, opts.body) : opts.body ?? null;
    const card = h(
      'div',
      { class: 'dialog paper', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title, 'data-testid': opts.testid },
      h('h2', {}, opts.title),
      body,
      h('div', { class: 'dialog-actions' }, ...opts.buttons.map((b) => h('button', { class: `btn ${b.kind ? 'btn-' + b.kind : ''}`, 'data-value': b.value, onclick: () => close(b.value) }, b.label))),
    );
    const wrap: HTMLDivElement = h('div', { class: 'overlay dialog-wrap', onclick: (e: Event) => e.target === wrap && close('cancel') }, card);
    document.body.append(wrap);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => wrap.classList.add('show'));
    (card.querySelector('.btn-primary, .btn') as HTMLElement | null)?.focus();
  });
}

export async function confirmDialog(title: string, body: string, okLabel = 'Confirmar', danger = false): Promise<boolean> {
  const v = await dialog({
    title,
    body,
    buttons: [
      { label: 'Cancelar', kind: 'ghost', value: 'cancel' },
      { label: okLabel, kind: danger ? 'danger' : 'primary', value: 'ok' },
    ],
  });
  return v === 'ok';
}
