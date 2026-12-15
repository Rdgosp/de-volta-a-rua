# Desempenho no celular

Meta: 60 FPS em aparelhos capazes; 30 estáveis no modo Econômico.

## Níveis de qualidade (`pov/quality.ts`)
| | Econômica | Média | Alta |
|---|---|---|---|
| Densidade de pixels máx. | 1 | 1,5 | 2 |
| Antisserrilhado | não | não | sim |
| Sombras dinâmicas | não (sombra falsa) | não | sim |
| Pedrinhas / tufos de mato | 50 / 40 | 120 / 90 | 220 / 160 |
| Segmentos da bolinha | 18 | 26 | 36 |
| Mapa de ambiente | 64 | 128 | 256 |

**Automática**: GPU de software → Econômica; ≤ 2 GB ou ≤ 2 núcleos → Econômica; ≥ 8 GB, ≥ 8 núcleos e tela ≥ 700 px → Alta; resto → Média.

**Resolução adaptativa**: mede o FPS em janelas de 1,5 s; abaixo de 45 reduz a escala (até 55%), acima de 57 por 3 janelas seguidas volta a subir. Pausas (aba em segundo plano) não contam.

## Orçamentos
- Pacote inicial (telas + 2D): ~120 kB (42 kB gzip). three.js + 3D: pedaço separado de ~570 kB (~143 kB gzip), baixado só ao abrir a partida 3D e guardado para jogar sem internet.
- Texturas procedurais geradas no aparelho (nada para baixar).
- Assets GLB futuros: até ~5 mil triângulos por objeto de cenário, texturas 512–1024.

## Recursos
- Tudo é liberado ao sair da partida (`destroy()` → geometrias, materiais, texturas, renderer).
- Perda de contexto WebGL tratada.
- `powerPreference: 'high-performance'` na partida; `'low-power'` na prévia da loja.

## O que foi medido e o que não foi
- Testado em Chromium (computador) com emulação de celular e GPU de software nos testes automáticos.
- **Nenhum iPhone ou Android físico foi testado pelo agente.** Ver `MOBILE_TESTING.md` para o roteiro.
