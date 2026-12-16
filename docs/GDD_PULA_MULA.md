# GDD — Pula-mula (v0.3)

## Ideia
Em primeira pessoa numa rua de bairro brasileiro, você corre e pula por cima de uma fila de amigos agachados (a "mula").
O foco é tempo de toque e pouso bonito. Não há tombos realistas: um erro vira "Encostou!" ou "Pulou cedo" e a próxima tentativa começa.

## Estados de uma tentativa
PREPARAÇÃO → CORRIDA → IMPULSÃO → SALTO → CONTROLE AÉREO → POUSO → RESULTADO
(`physics/jump.ts`, passo fixo de 1/120 s, determinístico por seed).

## Controles
- v0.4: celular deitado, mesmo padrão das outras brincadeiras.
- **Joystick direito (FORÇA)**: empurrar para cima corre. A faixa boa fica perto de ¾ (`IDEAL_THROTTLE`); mais forte vai mais longe e é mais difícil de acertar.
- **Soltar a FORÇA na marca de giz** pula (o medidor mostra **SOLTE!**). Quanto mais perto da marca, mais forte e mais reto o pulo.
- **Joystick esquerdo (DIREÇÃO)**: no ar, leva para os lados (setas ou A/D no teclado).
- "Correr no automático" (ou Espaço/Enter) mantém o ritmo automático da v0.3; aí basta tocar na tela para pular.
- Pausa no canto. Esc também pausa.

## Nota do pouso (0–100) e estrelas
A nota combina a qualidade do toque, a distância até o centro do quadrado, o alinhamento e o equilíbrio.
- ★ = pulou e pousou; ★★ = nota acima do 1º limite do desafio; ★★★ = acima do 2º limite **sem encostar em ninguém**.
- Os limites são por desafio, de [55, 80] no primeiro até os mais exigentes no fim (`rules/challenges.ts`).
- Pousar fora do quadrado ou passar da marca sem pular é falha e vale 0 estrela.
- Um desafio dá 3 tentativas e acaba antes se sair ★★★.

## Assistência de iniciante
Dobra no máximo a janela do toque, alarga a área de pouso válida (nunca a ponto de engolir uma valeta) e encolhe um pouco o corpo no ar. Na partida com dicas há câmera lenta no primeiro pulo.
**Não pula por você**: sem toque, você passa da marca e a tentativa falha.

## Modos
| Modo | Regra | Tostões |
|---|---|---|
| **Desafios** | 11 desafios em sequência; cada um libera o próximo; 3 tentativas; vale a melhor nota | ×0,4 + **20 por estrela nova** |
| **Duelo** | 5 rodadas contra **PERNINHA** (filas de 2, 3, 4, 5, 6), cada um pula a mesma fila; soma das notas | ×1 |
| **Distância** | começa com 3 e a fila cresce 1 a cada acerto até errar; recorde de pessoas | ×0,2 + **30 por recorde novo** |

Perninha usa a mesma física e os mesmos limites. Ele erra o tempo com uma variação que depende da dificuldade e nunca recebe a ajuda de iniciante.

## Desafios (dados em `rules/challenges.ts`, sem código duplicado)
1. Primeiro pulo (1 pessoa)
2. Dupla (2)
3. Trio da rua (3)
4. Pouso no quadradinho (3, quadrado pequeno)
5. Cone no caminho (3 + cone)
6. Fila de cinco (5)
7. Vento de lado (4, desvio lateral)
8. Valeta (5 + vão no chão)
9. Banquinho (6 + banco)
10. Dez de uma vez (10)
11. Vinte! A lenda da rua (20)

Os obstáculos são peças procedurais simples (cone, banco, valeta) e nunca personagens novos.

## Atributos e calçados
- Atributos: **Impulso** (corrida), **Impulsão** (altura e distância), **Controle aéreo**, **Equilíbrio**. Sobem pela loja em Melhorias, 5 níveis cada.
- Calçados:

| Calçado | Preço | Nível | Efeito |
|---|---|---|---|
| Tênis de lona | inicial | 1 | base |
| Tênis de corrida | 380 | 2 | +4% velocidade |
| Tênis amortecido | 620 | 4 | +5% impulsão |
| Tênis de skate | 900 | 6 | +15% firmeza no pouso |

As diferenças são pequenas de propósito: o toque certo vale mais que o tênis.

## Câmera
- Vez do jogador: primeira pessoa com leve balanço de corrida.
- No pulo (v0.4) a câmera gira cerca de 90° para a **visão de lado**, na beira da rua, e mostra o corpo passando por cima da mula. A mesma visão vai servir para ver se o corpo passa por placas em alturas diferentes.
- Com "Movimento da câmera: Reduzido/Parado" o balanço some ou fica mínimo.
- Vez do Perninha: câmera por cima do ombro, seguindo atrás dele.

## Pessoas
Todas usam o humano modular instanciado (`assets/shared/characters/human.ts`), com variação de pele, roupa e altura.
