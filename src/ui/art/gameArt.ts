/** Ilustrações pequenas (SVG) dos cards de brincadeira. Leves, sem textura, sem carregar 3D. */
export function gameArt(id: string): string {
  switch (id) {
    case 'marbles':
      return `<svg viewBox="0 0 120 80" aria-hidden="true"><rect width="120" height="80" fill="#c99863"/><path d="M60 18 L88 62 L32 62 Z" fill="none" stroke="#f3e2c2" stroke-width="2.5" stroke-dasharray="4 3"/>
        <circle cx="60" cy="40" r="6" fill="#3d8fd6"/><circle cx="52" cy="50" r="6" fill="#e2473a"/><circle cx="68" cy="50" r="6" fill="#f2c140"/><circle cx="96" cy="22" r="8" fill="#5bbf8a"/>
        <circle cx="94" cy="20" r="2.5" fill="#fff" opacity=".7"/></svg>`;
    case 'kite':
      return `<svg viewBox="0 0 120 80" aria-hidden="true"><defs><linearGradient id="gk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb4e8"/><stop offset="1" stop-color="#cde8f5"/></linearGradient></defs>
        <rect width="120" height="80" fill="url(#gk)"/><ellipse cx="28" cy="20" rx="14" ry="5" fill="#fff" opacity=".8"/>
        <path d="M78 10 L94 26 L78 48 L62 26 Z" fill="#e2473a"/><path d="M78 10 L78 48 M62 26 L94 26" stroke="#7a5233" stroke-width="1.5"/><path d="M78 10 L94 26 L78 26 Z" fill="#f2c140"/>
        <path d="M78 48 q-4 8 2 12 q6 4 0 10" fill="none" stroke="#fff" stroke-width="1.5"/>
        <path d="M30 60 L44 26 L58 62 Z" fill="#1f8a8a"/><path d="M78 26 Q40 50 4 80" fill="none" stroke="#fff" stroke-width=".8"/>
        <rect x="0" y="66" width="120" height="14" fill="#b7724a"/><rect x="10" y="60" width="26" height="8" fill="#e9d8bd"/><rect x="70" y="62" width="34" height="6" fill="#d7c1a0"/></svg>`;
    case 'leapfrog':
      return `<svg viewBox="0 0 120 80" aria-hidden="true"><rect width="120" height="80" fill="#f3dcae"/><rect y="58" width="120" height="22" fill="#8a8f96"/><path d="M0 58 H120" stroke="#fff" stroke-dasharray="8 6" stroke-width="1.5"/>
        <g fill="#3d8fd6"><ellipse cx="40" cy="52" rx="12" ry="6"/><circle cx="52" cy="50" r="4" fill="#a86b47"/><rect x="30" y="52" width="3" height="8"/><rect x="47" y="52" width="3" height="8"/></g>
        <g fill="#e2473a"><ellipse cx="78" cy="52" rx="12" ry="6"/><circle cx="90" cy="50" r="4" fill="#6d432a"/><rect x="68" y="52" width="3" height="8"/><rect x="85" y="52" width="3" height="8"/></g>
        <g transform="translate(58 22) rotate(-15)"><rect x="-4" y="-2" width="8" height="14" rx="3" fill="#f2c140"/><circle cx="0" cy="-6" r="4" fill="#c58a5e"/><path d="M-4 2 L-12 -6 M4 2 L12 -6 M-3 12 L-9 20 M3 12 L9 20" stroke="#c58a5e" stroke-width="2.5" stroke-linecap="round"/></g>
        <path d="M18 30 q30 -24 70 4" fill="none" stroke="#7a5233" stroke-width="1" stroke-dasharray="3 3"/></svg>`;
    default:
      return `<svg viewBox="0 0 120 80" aria-hidden="true"><rect width="120" height="80" fill="#d9c7a6"/></svg>`;
  }
}
