// Gera os ícones PNG do PWA sem dependências (rasterização própria + zlib do Node).
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Desenha o ícone: fundo de terra ao entardecer, triângulo riscado e uma bolinha de vidro. */
function render(size, { maskable = false, rounded = true } = {}) {
  const S = 4; // supersampling
  const buf = Buffer.alloc(size * size * 4);
  const sky1 = hex('#f6c46b'), sky2 = hex('#d9773f'), dirt = hex('#b9784a'), dirt2 = hex('#8f5532');
  const line = hex('#f3e4c6'), m1 = hex('#9be0ee'), m2 = hex('#2b7d96'), m3 = hex('#123e4d'), swirl = hex('#f2b84b');
  const pad = maskable ? 0.12 : 0; // zona segura de ícones mascaráveis
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      let acc = [0, 0, 0], alpha = 0;
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const u = (px + (sx + 0.5) / S) / size, v = (py + (sy + 0.5) / S) / size;
          // cantos arredondados (só ícone "any")
          if (rounded && !maskable) {
            const r = 0.2, cx = clamp(u, r, 1 - r), cy = clamp(v, r, 1 - r);
            if ((u - cx) ** 2 + (v - cy) ** 2 > r * r) continue;
          }
          let c;
          const horizon = 0.42;
          if (v < horizon) {
            c = mix(sky1, sky2, v / horizon);
            const sd = Math.hypot(u - 0.78, v - 0.2);
            if (sd < 0.09) c = mix(c, hex('#fff3c4'), clamp((0.09 - sd) * 40));
          } else c = mix(dirt, dirt2, (v - horizon) / (1 - horizon));
          // casinhas no horizonte
          const houses = [[0.02, 0.18, 0.3, '#a84f2f'], [0.2, 0.36, 0.33, '#6f8a5c'], [0.38, 0.52, 0.29, '#4f7487'], [0.86, 1.0, 0.31, '#c98a3a']];
          for (const [a, b, top, col] of houses) if (u > a && u < b && v > top && v < horizon) c = hex(col);
          // u, v → espaço interno (com margem para maskable)
          const U = (u - pad) / (1 - 2 * pad), V = (v - pad) / (1 - 2 * pad);
          // triângulo
          const A = [0.5, 0.5], B = [0.16, 0.9], C = [0.84, 0.9];
          const segD = (P, Q) => {
            const dx = Q[0] - P[0], dy = Q[1] - P[1];
            const t = clamp(((U - P[0]) * dx + (V - P[1]) * dy) / (dx * dx + dy * dy));
            return Math.hypot(U - (P[0] + t * dx), V - (P[1] + t * dy));
          };
          const dl = Math.min(segD(A, B), segD(B, C), segD(C, A));
          if (dl < 0.014) c = mix(c, line, 0.85);
          // bolinha
          const mx = 0.5, my = 0.66, mr = 0.2;
          const d = Math.hypot(U - mx, V - my);
          // sombra
          const sd2 = Math.hypot((U - mx - 0.05) / 1.1, (V - my - 0.06) / 0.8);
          if (sd2 < mr) c = mix(c, [40, 20, 10], 0.35 * clamp((mr - sd2) * 30));
          if (d < mr) {
            const nx = (U - mx) / mr, ny = (V - my) / mr;
            const shade = clamp(0.55 - nx * 0.35 - ny * 0.45);
            c = shade > 0.5 ? mix(m2, m1, (shade - 0.5) * 2) : mix(m3, m2, shade * 2);
            // espiral do "olho de gato"
            const ang = Math.atan2(ny, nx), rr = Math.hypot(nx, ny);
            if (Math.abs(Math.sin(ang * 1 + rr * 5)) < 0.18 && rr < 0.8 && rr > 0.1) c = mix(c, swirl, 0.9);
            const g = Math.hypot(nx + 0.38, ny + 0.42);
            if (g < 0.22) c = mix(c, [255, 255, 255], clamp((0.22 - g) * 8));
            if (d > mr * 0.93) c = mix(c, m3, 0.5);
          }
          acc = acc.map((x, i) => x + c[i]);
          alpha++;
        }
      const i = (py * size + px) * 4, n = S * S;
      if (alpha) {
        buf[i] = Math.round(acc[0] / alpha);
        buf[i + 1] = Math.round(acc[1] / alpha);
        buf[i + 2] = Math.round(acc[2] / alpha);
      }
      buf[i + 3] = Math.round((alpha / n) * 255);
    }
  return png(size, size, buf);
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', render(192));
writeFileSync('public/icons/icon-512.png', render(512));
writeFileSync('public/icons/maskable-512.png', render(512, { maskable: true }));
writeFileSync('public/icons/apple-touch-icon.png', render(180, { rounded: false }));
console.log('Ícones gerados em public/icons');
