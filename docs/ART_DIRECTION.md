# Direção de arte

**Tema:** fim de tarde dourado num bairro brasileiro dos anos 80/90 — muro de tijolo, portão de ferro,
fios de poste, pipa no céu, chão de terra batida.

## Paleta
| Nome | Cor | Uso |
|---|---|---|
| Terracota | `#c8643b` | ação principal, tema do PWA |
| Verde | `#7f9a65` | sucesso, mato |
| Azul | `#4f7487` | bolinhas, céu ao entardecer |
| Amarelo | `#f2b84b` | botão JOGAR, Tostões, destaque |
| Papel | `#fbf1dc` | cartões |
| Marrom | — | texto e contornos |

## Regras
- Arte toda gerada por código (Canvas e SVG/CSS). Nenhuma imagem de terceiros, marca, personagem ou propriedade protegida.
- Cartões "de papel", cantos arredondados, sombras quentes. Tipografia do sistema em peso forte.
- Bolinhas com brilho especular e núcleo (olho de gato, leitosa, aço metálico, cristal facetado).
- Animações curtas; `prefers-reduced-motion` e a opção "Menos efeitos" reduzem tremor e partículas.
- Alvos de toque ≥ 44 px; respeita as áreas seguras (notch).
- Ícones do app: céu, casas, triângulo e bolinha olho de gato (`scripts/gen-icons.mjs`).

## Som
Tudo sintetizado em WebAudio (sem arquivos de áudio de terceiros): estalo de vidro proporcional ao impacto,
moedas, vitória, ambiente de rua (passarinhos, vento, crianças ao longe) e música leve. Cada canal tem liga/desliga.
