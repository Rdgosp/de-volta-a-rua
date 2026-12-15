# Economia (valores provisórios)

Todos os números ficam em `src/config/economy.ts` e no catálogo. Mudar valores não exige mudar lógica.

## Moedas
| Moeda | Estado v0.1 |
|---|---|
| **Tostões** | Única moeda ativa. Ganha jogando. Início: **250** |
| **Fichas** | Campo `premium` no perfil, sempre 0. **Sem obtenção e sem compra.** Só arquitetura |

## Recompensa por partida
| Resultado | Tostões | XP |
|---|---|---|
| Vitória | 50 | 20 + 30 |
| Empate | 25 | 20 + 10 |
| Derrota | 15 | 20 |
| + por bolinha conquistada | +2 | +3 |

Maestria: 10 por partida + 2 por bolinha. Nível: precisa de `100 + 50 × (nível − 1)` XP.
**Idempotência:** cada `matchId` paga uma vez (lista dos últimos 60 IDs no perfil). Testado em unidade e em e2e com recarga.

## Bolinhas
| Bolinha | Raridade | Preço | Nível | Pot/Prec/Ctrl | Traços | Melhorias |
|---|---|---|---|---|---|---|
| Bolinha de vidro | comum | grátis | 1 | 40/40/40 | massa 1 | 3 × +6 |
| Olho de gato | incomum | 150 | 1 | 40/46/62 | manuseio 0,75 | 4 × +6 |
| Leitosa | incomum | 300 | 2 | 50/64/46 | massa 1,08 | 4 × +6 |
| Bolinha de aço | raro | 600 | 3 | 62/42/24 | massa 2,3, manuseio 2,2 | 4 × +7 |
| Cristal especial | épico | 1400 | 5 | 64/66/66 | massa 1,2, manuseio 0,6 | 5 × +6 |

Custo de melhoria por nível atual: 60, 120, 200, 320, 480 × multiplicador de raridade (comum 1; incomum 1,15; raro 1,35; épico 1,6), arredondado de 5 em 5.

## Ritmo esperado
Com ~35–60 Tostões por partida, a Olho de gato sai em 0–3 partidas (já dá para comprar no início),
a Leitosa em ~5, o Aço em ~12 e o Cristal em ~30. Melhorias dão um objetivo entre compras.
**Validar com jogadores reais antes de ajustar.**

## Princípios
- Nada pago nesta versão. Nenhuma caixa aleatória. Nenhum atributo exclusivo pago.
- Equipamento melhor ajuda, mas a habilidade decide: a bolinha comum vence o Difícil com boa mira.
- Passe da Rua: estrutura `streetPass` com `enabled: false`; bônus jamais são aplicados enquanto desligado (testado).
