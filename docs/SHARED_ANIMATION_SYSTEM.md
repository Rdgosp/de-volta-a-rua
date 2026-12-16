# Sistema de animação compartilhado (v0.3)

## Princípio
A **física decide** e a animação só **mostra**. Nenhuma animação muda o resultado.
- A posição do corpo, da pipa e do pulo vem do passo fixo (1/120 s).
- A cena 3D só lê um "frame" (`KiteFrame`, `LeapfrogFrame`) e interpola para desenhar.
- Não existe teletransporte nem correção escondida.

## Camadas
1. **Simulação** (`physics/*`): determinística por seed e testada em Vitest.
2. **Partida** (`gameplay/*Match.ts`): turnos, pontos e o resultado padronizado.
3. **Sessão** (`view/*Session.ts`): entrada, HUD, áudio, pausa e ciclo de vida (init, pause, resume, end, unload).
4. **Cena** (`scene/*Scene3D.ts`): recebe o frame e desenha. Pode ser destruída e recriada sem afetar a partida.

## Humano modular (`assets/shared/characters/human.ts`)
- Corpo em partes simples (tronco, cabeça, braços, pernas, cabelo). Cada parte é um `InstancedMesh`, então 20 pessoas custam o mesmo número de draw calls que 1.
- Poses fixas: `stand`, `mula` (agachado, mãos nos joelhos) e `arms-up`. Na v0.3 **não há ciclo de corrida com esqueleto**: o corredor visto de fora (Perninha) é a pose `stand` deslizando na posição que a física dá, e no ar usa `arms-up`.
- Variação por pessoa: escala, altura, rotação e cores de pele, camiseta e cabelo, sorteadas por seed.
- Pendente (registrado em KNOWN_ISSUES): ciclo de passos, respiração e reação da mula quando alguém passa.

## Câmera
- Pula-mula: balanço de corrida em primeira pessoa só com Movimento da câmera = Normal; o "afundar" curto no pouso fica a 35% em Reduzido ou Parado.
- Pipa: a câmera segue a pipa com suavidade (mais lenta em Reduzido/Parado) e treme de leve num encontro forte, só em Normal.
- Na vez do Perninha a câmera fica por cima do ombro, atrás dele.

## Efeitos
- Sem partículas na v0.3. A informação vem do HUD ("Encostou!", nota, estrelas) e do som sintetizado.
- Não há impacto gráfico nem queda realista.

## Para uma brincadeira nova
Reaproveite o bairro, o céu, o humano e a qualidade. Escreva só a física própria e o frame dela. Não crie um personagem 3D novo para cada obstáculo.
