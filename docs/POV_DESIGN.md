# Design da visão em primeira pessoa (POV)

"A infância pelos seus próprios olhos": o jogador vê o chão de terra de perto, agachado atrás da bolinha, com a própria mão na tela.

## Câmeras (`pov/povMath.ts`)
| Modo | Quando | Posição (unidades do jogo; 1 = 1,2 cm) |
|---|---|---|
| `position` | Sua vez, escolhendo o lugar | 26 atrás, 40 de altura, olhando 44 à frente |
| `aim` | Dedo na bolinha | 22 atrás, 35 de altura (mais baixa, mais perto) |
| `observe` | Depois do lançamento | Recua (78) e sobe (88) para mostrar o triângulo |
| `opponent` | Vez do Juninho | De lado e acima da cabeça dele (side 64, altura 96) |

- Inclinação sempre entre 18° e 62° abaixo do horizonte (nunca olha para o céu nem só para o chão).
- Transições com suavização exponencial independente da taxa de quadros (`damp`).
- FOV vertical calculado para manter ~52° de abertura horizontal em telas em pé (48°–78°).
- Juninho some da tela se ficar a menos de ~22 cm da câmera (não tapa a visão).

## Controles (sem joystick, sem FPS)
| Gesto | Efeito |
|---|---|
| Deslizar para o lado (fora da bolinha) | Muda de lugar na linha, **só se a regra permitir** (`canPlace`); o host aplica `moveOnLine` |
| Deslizar quando não pode mudar de lugar | Só gira a visão em volta da bolinha (limitado); não muda o ponto físico |
| Encostar e segurar na mão/bolinha | Entra na mira |
| Arrastar para os lados (mirando) | Gira a direção (largura da tela ≈ 70° × sensibilidade) |
| Puxar para baixo (mirando) | Força (barra discreta embaixo) |
| Soltar | Lança; abaixo da força mínima, cancela |
| Segundo dedo durante a mira | Cancela |

A trajetória curta mostrada é a mesma prévia da física (`previewFor`). O estalo do dedo é animação **depois** do lançamento físico: não altera o resultado.

## Conforto (Configurações → Visão da partida)
- **Movimento da câmera**: Completo, Reduzido (movimentos menores) e Parado (sem deslizar pela cena).
- **Sensibilidade**: Baixa, Normal, Alta.
- **Mão de lançar**: Direita ou Esquerda. **Tom de pele**: 5 opções.
- **Visão**: Agachado (3D) ou De cima (2D).
- Sem tremor de câmera. `prefers-reduced-motion` também reduz.

## Adversário
Juninho aparece como um boneco simples e honesto (placeholder procedural), agachado na linha quando é a vez dele, e esperando do outro lado do triângulo na sua vez. Será trocado por um modelo de verdade (ver `ASSET_REQUESTS.md`).
