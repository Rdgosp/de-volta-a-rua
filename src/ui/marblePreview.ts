import { marbleSprite } from '../games/marbles/render/sprites';

/** Pequena prévia de bolinha (canvas) para menus e loja. `r` em px CSS. */
export function marblePreview(look: string, r: number, extraClass = ''): HTMLCanvasElement {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const pad = Math.ceil(r * 0.45);
  const css = r * 2 + pad * 2;
  const c = document.createElement('canvas');
  c.className = `marble-preview ${extraClass}`.trim();
  c.width = Math.ceil(css * dpr);
  c.height = Math.ceil(css * dpr);
  c.style.width = `${css}px`;
  c.style.height = `${css}px`;
  c.setAttribute('aria-hidden', 'true');
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.scale(dpr, dpr);
  const cx = css / 2;
  const cy = css / 2 - pad * 0.25;
  ctx.fillStyle = 'rgba(60,35,15,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.3, cy + r * 0.45, r, r * 0.8, 0.4, 0, Math.PI * 2);
  ctx.fill();
  const s = marbleSprite(look, r * dpr);
  const size = s.body.width / dpr;
  ctx.drawImage(s.body, cx - size / 2, cy - size / 2, size, size);
  ctx.drawImage(s.gloss, cx - size / 2, cy - size / 2, size, size);
  return c;
}
