# GDD — Bolinha de Gude (Triângulo Arcade V1)

> Adaptação arcade **inspirada** na brincadeira do triângulo. Não pretende cobrir todas as regras
> tradicionais, que mudam de turma para turma.

## Regras oficiais (Triângulo Arcade V1)
| Parâmetro | Valor |
|---|---|
| Bolinhas no triângulo | 9 |
| Duração | 120 s de relógio de jogo (pausa durante cartões, pausa e app em segundo plano) |
| Vez | Alternada. Começa o jogador humano |
| Ponto | 1 por bolinha que sai do triângulo. Cada bolinha conta uma vez só |
| Continuar | Quem conquista bolinha joga de novo **de onde a atiradora parou**, até 3 tiros seguidos |
| Posição | Antes do 1º tiro da vez, pode escolher o lugar na linha de lançamento |
| Atiradora no triângulo | Se parar dentro, encerra a vez |
| Fim antecipado | Quando o resultado não pode mais mudar, ou todas as bolinhas saíram |
| Relógio zerado | A rodada termina para que os dois tenham o mesmo número de vezes |
| Desempate | 3 bolinhas, até 3 rodadas de morte súbita; persistindo, empate |

## Variações incluídas (dados em `rules/rulesets.ts`)
- **Triângulo Rápido** — 6 bolinhas, 75 s.
- **Um tiro por vez** (regional) — sem continuar ao acertar, sem escolher posição.
- **Regras da turma** — `customRuleset()` valida limites (1–15 bolinhas, 20–600 s, 1–10 tiros).

## Controle (estilingue)
1. Tocar perto da atiradora e **puxar para trás**; a linha de mira aparece no sentido oposto.
2. A distância do puxão define a força; abaixo de 6% o gesto é cancelado.
3. Soltar lança. Segundo dedo, arrastar de volta à bolinha ou `pointercancel` cancelam.
4. Tocar na linha (no 1º tiro da vez) muda a posição.
5. Não há novo lançamento enquanto a física resolve.

A linha de mira mostra a direção até o primeiro contato e um "fantasma" no ponto de toque;
o comprimento depende da **Precisão**. A rolagem prevista usa a mesma fórmula da física (teste ±5%).

## Física
Implementação própria (`physics/world.ts`), passo fixo de 1/120 s, determinística por seed.
- Colisão círculo×círculo com massa e restituição (0,9); impulso com conservação de momento.
- Atrito de rolamento (34 u/s²) + amortecimento linear (0,35/s); repouso abaixo de 0,6 u/s.
- Meio-fio (restituição 0,45) e pedras (0,55) como obstáculos; saída lateral = bolinha fora.
- **Anti-atravessamento**: sub-passos para que nenhuma bolinha avance mais que 35% do raio por sub-passo.
- Tempo máximo de jogada 9 s, depois frenagem forçada.
- Feedback de impacto: som com intensidade pela velocidade, vibração opcional, partículas, tremor de tela leve (desligável).
- Visualização de física no painel de debug.

## Atributos → jogo
| Atributo | Efeito |
|---|---|
| Potência | Velocidade máxima do lançamento (×0,78 a ×1,28) |
| Precisão | Linha de mira mais longa (9 a 35 u) e menor desvio |
| Controle | Menor desvio angular e menor variação de força |
| Massa (traço) | Bolinha pesada empurra mais e perde menos velocidade no choque |
| Manuseio (traço) | Multiplica o desvio natural (aço = 2,2: forte mas difícil) |

## Juninho (bot)
- Usa os **mesmos** limites de lançamento (perfil de atributos) e o mesmo desvio natural.
- Planeja simulando cópias do mundo; nunca altera o mundo real ao planejar (testado).
- Erra de forma natural: ruído de mira e força, às vezes escolhe uma jogada boa em vez da melhor.

| Nível | Ruído de mira | Ruído de força | Simulações | Posições na linha | Tiros exploratórios | Desleixo |
|---|---|---|---|---|---|---|
| Fácil | 4,2° | 14% | 0 (intuição) | 1 | 0 | 50% |
| Normal | 1,6° | 6% | 10 | 5 | 0 | 20% |
| Difícil | 0,6° | 3% | 26 | 9 | 14 | 0% |

Teste automatizado verifica que o Difícil conquista mais bolinhas que o Fácil, em média.

## Partida guiada (primeira vez)
Primeiro toque em JOGAR → partida de 6 bolinhas e 90 s com cartões explicando mira, pontos,
posição e vez do Juninho. O relógio para enquanto o cartão está aberto. Pode ser refeita em Configurações.

## Interrupções
A partida é salva em checkpoint a cada fim de jogada (`dvr.match.checkpoint`). Ao voltar, a tela inicial
oferece **Continuar partida**. Sair do app pausa o relógio.
