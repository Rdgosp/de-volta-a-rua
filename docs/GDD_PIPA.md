# GDD — Pipa (v0.3)

## Ideia
Você está numa laje com a linha na mão e solta pipa no céu do bairro. É em primeira pessoa e se joga com uma mão só.
A física é arcade (hipóteses de design, ajustáveis em `games/kite/rules/rulesets.ts`), não aerodinâmica real.

## Controles (v0.4: celular deitado, dois joysticks)
- **Joystick esquerdo (DIREÇÃO)**: vira, sobe e mergulha a pipa.
- **Joystick direito (LINHA)**: para baixo puxa a linha; no centro segura; para cima solta (dá linha). A quantidade é proporcional ao quanto o polegar vai.
- Teclado: setas/WASD dirigem, Espaço puxa e E dá linha.
- **Linhas cruzando**: as linhas ficam amarelas e um anel marca o ponto do cruzamento. Quem puxar na hora certa vence o encontro.
- **Linha arrebentada**: com a firmeza em zero, a pipa cai rodando e a linha fica frouxa. O resultado aparece cerca de 4 s depois. É tudo ficcional, só uma barra de firmeza.
- **Puxada certeira**: puxar dentro da janela curta antes de um encontro.
- Pausa no canto superior esquerdo. Esc também pausa.

## Introdução interativa
Passos curtos de explicação ("Pular explicação" disponível): subir a pipa, virar, recolher e soltar, e por fim o duelo.

## Modos
| Modo | O que é | Tostões |
|---|---|---|
| **Duelo aéreo** | 90 s contra **NANDO — O DONO DO CÉU**, em Fácil, Normal ou Difícil | sim (`kite:duel`) |
| **Treino livre** | sem tempo e sem adversário | **0** (só um pouco de XP, `kite:training`) |

## Duelo (ficcional)
- Cada pipa tem uma barra de **firmeza** (0–100).
- Quando as pipas se aproximam há um **encontro**. Quem puxa na hora certa, está mais alto e mais firme leva o encontro, e o outro perde firmeza.
- Não existe linha cortante nem técnica real de disputa: é um empurrão de vento arcade.
- Pontos vêm de encontros vencidos, de segundos acima do adversário e da firmeza que sobra.
- Cair até o telhado tira firmeza e relança com ajuda. Quem fica sem firmeza perde.
- Nando usa os mesmos limites de controle do jogador. A dificuldade muda tempo de reação e erro, nunca a física.

## Assistência
Opção **Ajuda de iniciante** nas Configurações: Automática, Sempre ou Desligada.
- Suaviza a curva e corrige parte do embicamento.
- **Nunca ganha sozinha**: sem comando, a pipa só se mantém no ar.

## Pipas (catálogo em dados)
| Pipa | Preço | Nível | Perfil |
|---|---|---|---|
| Tradicional | inicial | 1 | equilibrada |
| Reforçada | 350 | 2 | mais firme, menos ágil |
| Leve | 450 | 3 | sobe fácil, sente mais o vento |
| Raia | 650 | 4 | muito ágil |
| Competição | 1200 | 6 | boa em tudo, sem ser imbatível |

## Habilidades (loja → Melhorias)
Controle, Estabilidade e Manejo de linha: 5 níveis cada, 80 → 500 Tostões.

## Áudio
Procedural (sem arquivos): vento, carretilha, encontro, queda e vitória.
