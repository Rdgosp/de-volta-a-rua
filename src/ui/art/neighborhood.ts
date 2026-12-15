/**
 * Ilustração original do bairro (SVG vetorial, sem assets externos).
 * Fim de tarde dourado, casas brasileiras de muro baixo, fios, árvore, pipa no céu
 * e o triângulo riscado na terra. Paleta: terracota, verde desbotado, azul envelhecido,
 * amarelo quente, bege, marrom e âmbar.
 */
interface House {
  x: number;
  w: number;
  h: number;
  wall: string;
  roof: string;
  trim: string;
  door: string;
  kind: 'gable' | 'flat' | 'hip';
}

const HOUSES: House[] = [
  { x: -10, w: 78, h: 58, wall: '#d9b46a', roof: '#a8502f', trim: '#f1e2c0', door: '#5d7b6a', kind: 'gable' },
  { x: 66, w: 70, h: 66, wall: '#8fa79a', roof: '#9a4a2c', trim: '#efe3c6', door: '#6b4a32', kind: 'hip' },
  { x: 134, w: 86, h: 52, wall: '#e8d5b0', roof: '#b45d36', trim: '#fff3da', door: '#4f6f8f', kind: 'flat' },
  { x: 218, w: 74, h: 62, wall: '#7f9bb3', roof: '#a14f2e', trim: '#f2e6cb', door: '#7a4b2c', kind: 'gable' },
  { x: 290, w: 64, h: 56, wall: '#d98f5f', roof: '#8e4227', trim: '#f6e6c8', door: '#3f5f56', kind: 'hip' },
  { x: 352, w: 70, h: 60, wall: '#c9b98f', roof: '#a8502f', trim: '#f4e8cc', door: '#5a6f88', kind: 'gable' },
];

function house(hs: House, ground: number): string {
  const top = ground - hs.h;
  const { x, w } = hs;
  let roof = '';
  if (hs.kind === 'gable') roof = `<path d="M${x - 4} ${top + 2} L${x + w / 2} ${top - 24} L${x + w + 4} ${top + 2} Z" fill="${hs.roof}"/><path d="M${x - 4} ${top + 2} L${x + w / 2} ${top - 24} L${x + w / 2} ${top - 18} L${x + 2} ${top + 2} Z" fill="#000" opacity=".12"/>`;
  else if (hs.kind === 'hip') roof = `<path d="M${x - 5} ${top + 2} L${x + 12} ${top - 16} L${x + w - 12} ${top - 16} L${x + w + 5} ${top + 2} Z" fill="${hs.roof}"/>`;
  else roof = `<rect x="${x - 3}" y="${top - 7}" width="${w + 6}" height="9" fill="${hs.trim}"/><rect x="${x + w - 26}" y="${top - 20}" width="16" height="13" fill="#5c87a8" opacity=".9"/><rect x="${x + w - 27}" y="${top - 22}" width="18" height="3" fill="#47627a"/>`;
  // telhas
  const tiles =
    hs.kind !== 'flat'
      ? Array.from({ length: 4 }, (_, i) => `<line x1="${x}" y1="${top - 3 - i * 5}" x2="${x + w}" y2="${top - 3 - i * 5}" stroke="#000" stroke-opacity=".08" stroke-width="1"/>`).join('')
      : '';
  const winW = Math.min(20, w * 0.26);
  const win = (wx: number) => `
    <rect x="${wx}" y="${top + 14}" width="${winW}" height="18" fill="#3b2f2a" />
    <rect x="${wx}" y="${top + 14}" width="${winW}" height="18" fill="#ffcf7a" opacity=".35"/>
    ${[1, 2, 3].map((i) => `<line x1="${wx + (winW / 4) * i}" y1="${top + 14}" x2="${wx + (winW / 4) * i}" y2="${top + 32}" stroke="${hs.trim}" stroke-width="1.2"/>`).join('')}
    <rect x="${wx - 2}" y="${top + 12}" width="${winW + 4}" height="3" fill="${hs.trim}"/>
    <rect x="${wx - 2}" y="${top + 32}" width="${winW + 4}" height="3" fill="${hs.trim}"/>`;
  return `<g>
    <rect x="${x}" y="${top}" width="${w}" height="${hs.h}" fill="${hs.wall}"/>
    <rect x="${x}" y="${top}" width="${w}" height="${hs.h}" fill="url(#wallShade)"/>
    <rect x="${x}" y="${ground - 9}" width="${w}" height="9" fill="#000" opacity=".1"/>
    ${roof}${tiles}
    ${win(x + 8)}
    <rect x="${x + w - 24}" y="${ground - 34}" width="16" height="34" fill="${hs.door}"/>
    <circle cx="${x + w - 11}" cy="${ground - 17}" r="1.3" fill="#e8c66a"/>
  </g>`;
}

export function neighborhoodSVG(): string {
  const ground = 214;
  const houses = HOUSES.map((hs) => house(hs, ground)).join('');
  // muro baixo com grade e portões
  const wall = `<rect x="0" y="${ground - 2}" width="400" height="16" fill="#e9dcc0"/>
    <rect x="0" y="${ground - 4}" width="400" height="4" fill="#d1c1a0"/>
    ${Array.from({ length: 40 }, (_, i) => `<rect x="${i * 10 + 2}" y="${ground - 16}" width="2" height="12" fill="#6d5a48" opacity=".8"/>`).join('')}
    <rect x="0" y="${ground - 17}" width="400" height="2" fill="#6d5a48" opacity=".8"/>`;
  return `<svg class="hood" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6c06b"/>
      <stop offset=".55" stop-color="#f8d79a"/>
      <stop offset="1" stop-color="#fbe7bf"/>
    </linearGradient>
    <radialGradient id="sun" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#fff6d6"/>
      <stop offset=".35" stop-color="#ffe29a" stop-opacity=".95"/>
      <stop offset="1" stop-color="#ffcf70" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="dirt" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c58e57"/>
      <stop offset="1" stop-color="#9b6a3f"/>
    </linearGradient>
    <linearGradient id="wallShade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity=".12"/>
      <stop offset="1" stop-color="#5a3a1a" stop-opacity=".18"/>
    </linearGradient>
    <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffb84d" stop-opacity="0"/>
      <stop offset="1" stop-color="#ff9a3d" stop-opacity=".25"/>
    </linearGradient>
  </defs>
  <rect width="400" height="300" fill="url(#sky)"/>
  <circle cx="300" cy="96" r="70" fill="url(#sun)"/>
  <circle cx="300" cy="96" r="20" fill="#fff3c9"/>
  <g fill="#fff" opacity=".55">
    <ellipse cx="80" cy="54" rx="34" ry="7"/><ellipse cx="104" cy="49" rx="20" ry="7"/>
    <ellipse cx="220" cy="34" rx="28" ry="5"/>
  </g>
  <!-- morros e prédios distantes -->
  <path d="M0 170 Q60 140 120 158 T240 150 T400 146 V214 H0Z" fill="#d9a36b" opacity=".55"/>
  <g fill="#c48d5c" opacity=".55">
    <rect x="30" y="128" width="16" height="40"/><rect x="50" y="138" width="12" height="30"/>
    <rect x="330" y="122" width="18" height="46"/><rect x="352" y="134" width="12" height="34"/>
  </g>
  <!-- pipa -->
  <g class="kite">
    <path d="M118 62 L128 50 L138 62 L128 78 Z" fill="#c7402d"/>
    <path d="M128 50 L128 78 M118 62 L138 62" stroke="#f6e3b8" stroke-width="1"/>
    <path d="M128 78 q6 10 -2 18 q-8 8 2 16" stroke="#7a4b2c" stroke-width="1" fill="none"/>
    <path d="M126 92 l4 2 M126 102 l4 2" stroke="#2f6e8f" stroke-width="2"/>
  </g>
  <path d="M128 78 Q170 150 214 200" stroke="#6d5a48" stroke-width=".6" fill="none" opacity=".6"/>
  ${houses}
  <!-- poste e fios -->
  <rect x="246" y="96" width="5" height="120" fill="#7b6a5a"/>
  <rect x="236" y="100" width="25" height="3" fill="#7b6a5a"/>
  <path d="M0 108 Q120 124 238 101 M260 101 Q330 116 400 104" stroke="#3d2e26" stroke-width="1" fill="none"/>
  <path d="M0 114 Q120 132 238 106 M260 106 Q330 122 400 110" stroke="#3d2e26" stroke-width=".8" fill="none"/>
  <g fill="#3d2e26"><circle cx="170" cy="117" r="2.2"/><circle cx="177" cy="116" r="2"/><circle cx="330" cy="113" r="2.1"/></g>
  ${wall}
  <!-- árvore -->
  <g>
    <path d="M44 230 Q46 190 40 172 Q52 182 54 230 Z" fill="#6b4a32"/>
    <circle cx="30" cy="160" r="28" fill="#6f8f4e"/><circle cx="60" cy="150" r="30" fill="#7c9c58"/>
    <circle cx="44" cy="132" r="24" fill="#86a762"/><circle cx="78" cy="170" r="20" fill="#6a8a49"/>
    <circle cx="52" cy="146" r="10" fill="#9bbd71" opacity=".6"/>
  </g>
  <!-- calçada e rua de terra -->
  <rect x="0" y="${ground + 14}" width="400" height="10" fill="#cdbb9a"/>
  <rect x="0" y="${ground + 22}" width="400" height="4" fill="#a89878"/>
  <rect x="0" y="${ground + 26}" width="400" height="80" fill="url(#dirt)"/>
  <g fill="#7f5533" opacity=".35">
    <ellipse cx="60" cy="262" rx="18" ry="2"/><ellipse cx="300" cy="280" rx="26" ry="2.5"/><ellipse cx="190" cy="292" rx="30" ry="2"/>
  </g>
  <!-- triângulo riscado com bolinhas -->
  <g transform="translate(206 270)">
    <path d="M0 -18 L22 14 L-22 14 Z" fill="none" stroke="#6b4426" stroke-width="1.6" stroke-linejoin="round" opacity=".8"/>
    <g>
      <circle cx="0" cy="-4" r="2.6" fill="#4f9bd6"/><circle cx="-5" cy="4" r="2.6" fill="#e0a43a"/>
      <circle cx="5" cy="4" r="2.6" fill="#58a46b"/><circle cx="-10" cy="11" r="2.6" fill="#c94c3a"/>
      <circle cx="0" cy="11" r="2.6" fill="#ece5d6"/><circle cx="10" cy="11" r="2.6" fill="#7e64b8"/>
      <circle cx="-31" cy="22" r="3.2" fill="#b9e0f5"/>
    </g>
    <g fill="#fff" opacity=".8"><circle cx="-1" cy="-5" r=".8"/><circle cx="-6" cy="3" r=".8"/><circle cx="4" cy="3" r=".8"/><circle cx="-32" cy="21" r="1"/></g>
  </g>
  <rect width="400" height="300" fill="url(#glow)"/>
</svg>`;
}
