type Attrs = Record<string, string | number | boolean | undefined | null | ((e: Event) => void)>;
type Child = Node | string | number | null | undefined | false;

/** Criação de elementos sem framework. Textos sempre como texto (sem innerHTML com dados). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, '').toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'html') el.innerHTML = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');

export function coinIcon(): HTMLElement {
  return h('span', { class: 'coin', 'aria-hidden': 'true' });
}

/** Anima um número subindo (contador de recompensa). */
export function countUp(el: HTMLElement, from: number, to: number, ms = 900, onTick?: () => void): void {
  const t0 = performance.now();
  let lastShown = from;
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / ms);
    const v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (v !== lastShown) {
      lastShown = v;
      onTick?.();
    }
    el.textContent = fmt(v);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
