import type { Equipment } from '../core/contracts';
import { KITE_LOOKS } from '../games/kite/equipment/catalog';
import { h } from './dom';
import { marblePreview } from './marblePreview';

/** Miniatura de um equipamento de qualquer brincadeira (2D, leve, sem 3D). */
export function equipmentPreview(eq: Equipment, size = 22): HTMLElement {
  if (eq.gameId === 'marbles') return marblePreview(eq.look, size) as unknown as HTMLElement;
  const s = size * 2;
  if (eq.gameId === 'kite') {
    const k = KITE_LOOKS[eq.look] ?? KITE_LOOKS.traditional;
    const [a, b, c] = k.colors;
    const shape =
      k.shape === 'hex'
        ? 'M20 2 L34 12 L34 28 L20 38 L6 28 L6 12 Z'
        : k.shape === 'delta'
          ? 'M20 4 L37 30 L20 24 L3 30 Z'
          : k.shape === 'raia'
            ? 'M20 2 L36 18 L20 34 L4 18 Z'
            : 'M20 2 L34 16 L20 36 L6 16 Z';
    const svg = `<svg viewBox="0 0 40 52" width="${s}" height="${s * 1.3}" aria-hidden="true"><path d="${shape}" fill="${a}" stroke="#5b3b22" stroke-width="1"/>
      <path d="M20 2 L34 16 L20 16 Z" fill="${b}" opacity=".95"/><path d="M6 16 L20 16 L20 36 Z" fill="${c}" opacity=".6"/>
      <path d="M20 36 q-5 5 0 8 q5 3 0 8" fill="none" stroke="${k.tailColor}" stroke-width="2"/></svg>`;
    return h('span', { class: 'eq-preview', html: svg });
  }
  // calçados (pula-mula): silhueta de tênis com as cores do item
  const colors = (eq.look.split(':')[1] ?? '#3d8fd6,#f4efe2').split(',');
  const svg = `<svg viewBox="0 0 48 30" width="${s}" height="${s * 0.62}" aria-hidden="true"><path d="M4 22 L6 8 L18 8 L22 14 L40 16 Q46 18 46 24 L46 26 L4 26 Z" fill="${colors[0]}"/>
    <rect x="4" y="24" width="42" height="4" rx="2" fill="${colors[1] ?? '#f4efe2'}"/><path d="M10 12 L18 12 M11 16 L20 16" stroke="#fff" stroke-width="1.5"/></svg>`;
  return h('span', { class: 'eq-preview', html: svg });
}
