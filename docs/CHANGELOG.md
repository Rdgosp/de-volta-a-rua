# Changelog

## v0.4.0-alpha.1 — 2026-12-16 (experimental, branch `v0.4`, publicada em `/v04/`)
Mudança de tela e de controle depois do teste no celular. O pedido dizia "9:16"; foi lido como **celular deitado (16:9)**, porque é o formato que comporta dois joysticks.
- **Tela deitada**: o manifesto pede paisagem e o app tenta travar a orientação no primeiro toque. Com o celular em pé aparece "Gire o celular para jogar deitado".
- **Dois joysticks, mesmo padrão nas três brincadeiras** (`core/input/DualSticks.ts`): **esquerdo = DIREÇÃO**, **direito = FORÇA/LINHA**. Os joysticks aparecem onde o polegar encosta. Soltar o direito lança (tiro da bolinha, pulo da pula-mula).
  - Bolinha: esquerdo mira, direito puxa para baixo e solta para atirar. Deslizar no meio da tela continua mudando de lugar.
  - Pipa: esquerdo dirige a pipa, direito para baixo puxa a linha e para cima solta (dá linha).
  - Pula-mula: direito para cima corre (faixa boa perto de ¾) e soltar na marca de giz pula; esquerdo leva para os lados no ar. O botão "Correr no automático" continua.
- **Pipa**
  - As linhas agora são fitas mais visíveis e ficam amarelas quando chegam perto.
  - Um anel amarelo marca onde elas se cruzam, e o aviso diz "Linhas cruzando! PUXE agora".
  - O cruzamento passou a contar pelas linhas, não só pelas pipas encostando.
  - Quando a firmeza acaba, a linha **arrebenta**: a pipa cai rodando, a linha fica frouxa e a câmera acompanha a queda por cerca de 4 s antes do resultado. A partida não recomeça mais do nada.
  - Continua ficcional: é só uma barra de firmeza, nada corta de verdade.
- **Pula-mula**
  - Depois do pulo a câmera sai da primeira pessoa e gira cerca de 90° para a **visão de lado**, na beira da rua. Assim dá para ver o corpo passando por cima da mula, o que prepara as futuras placas em alturas diferentes.
  - A força de corrida agora vem do joystick e muda a distância do pulo. O ritmo automático da v0.3 continua para o Perninha e para o botão automático.
- Painel DEV: "Vencer/Perder agora" no duelo da pipa arrebenta a linha de um dos dois, para ver a queda.
- Testes:
  - 92 unitários (novos: cruzamento das linhas, linha proporcional ao joystick, fluxo do corte, força de corrida);
  - 35 de interface, agora em três telas deitadas: 568×320, 812×375 e 932×430.
- Save **não** mudou (continua v3).
- Publicação: https://rdgosp.github.io/de-volta-a-rua/v04/ tem save (`dvr.x4.save`) e cache (`dvrx4-`) próprios. Na primeira abertura só lê o progresso da v0.3 (senão v0.2, senão a estável). A estável, a `/v02/` e a `/v03/` continuam no ar sem mudança.

## v0.3.0 — 2026-12-16 (experimental, branch `v0.3`, publicada em `/v03/`)
Expansão do universo jogável: três brincadeiras no mesmo núcleo. A estável (`/`) e a `/v02/` não mudam.
- **Tela Brincadeiras**: Bolinha, Pipa e Pula-mula com "Jogar" imediato; Pião como "EM BREVE". Revanche sem voltar ao menu.
- **Pipa**: primeira pessoa na laje, uma mão (arrastar e segurar "Puxar"), física arcade, Duelo Aéreo de 90 s contra o Nando (ficcional, sem linha cortante), Treino Livre sem Tostões, 5 pipas e 3 melhorias.
- **Pula-mula**: corrida automática, toque na marca de giz, arrastar no ar e pouso com nota. 11 desafios em dados com 0–3 estrelas, Duelo contra o Perninha (vez alternada, câmera por cima do ombro) e Modo Distância com recorde. 4 calçados e 4 melhorias.
- **Ajuda de iniciante** (Automática/Sempre/Desligada): facilita, mas nunca joga sozinha (há teste).
- Núcleo comum: sessões com ciclo de vida (iniciar, pausar, retomar, encerrar, descarregar), um renderizador por vez, carregamento sob demanda por brincadeira, resultado padronizado e pagamento só em `claimReward`.
- Biblioteca compartilhada: bairro, céu, humano modular instanciado (até 20 pessoas com poucos draw calls) e qualidade/resolução adaptativa.
- Economia: uma moeda (Tostões); multiplicadores por modo; bônus por estrela nova e por recorde, pagos uma vez; desafio repetido sem estrela nova paga ×0,25; treino paga 0.
- Loja com categorias Bolinhas, Pipas, Calçados e Melhorias.
- Save v3 com migração 2→3 que preserva moedas, nível e inventário. A `/v03/` tem save e cache próprios e só lê o progresso antigo.
- Painel DEV: FPS, fila de 20 pessoas na Pula-mula, liberar desafios, vencer ou perder agora.
- Correção vinda da v0.2: na partida guiada da bolinha, a dica cobria o botão de pausa.
- Testes: 87 unitários; 35 de interface, incluindo 20 ciclos de entrar e sair e o pagamento sem duplicar.
- Documentos: GDD_PIPA, GDD_PULA_MULA, ASSET_MASTER_LIST, SHARED_ANIMATION_SYSTEM, ECONOMY_V03, MOBILE_TESTING_V03.

## v0.2.0-alpha.1 — 2026-12-15 (experimental, branch `v0.2-pov`)
Prova técnica da experiência em primeira pessoa, publicada à parte em `/v02/`. A versão estável não muda.
- Partida em 3D com three.js: câmera agachada, mão e antebraço, bolinhas de vidro procedurais, triângulo riscado na terra, bairro de fim de tarde.
- Controle novo: deslizar muda de lugar (dentro da regra); encostar na mão, lado = direção, puxar = força; câmera de observação depois do tiro.
- Física, regras, bot, economia e recompensas **sem alteração** (a cena 3D só lê o mundo).
- Vista de cima (2D) continua como opção e vira reserva automática se o 3D falhar.
- Configurações: visão, movimento da câmera, sensibilidade, mão de lançar, tom de pele, qualidade (Automática/Econômica/Média/Alta).
- Resolução adaptativa, liberação de recursos ao sair, tratamento de perda de contexto WebGL.
- Loja: prévia 3D da bolinha sob demanda (um renderizador por vez).
- three.js em pedaço separado, baixado só ao abrir a partida 3D.
- Versão de teste com progresso, cache e nome próprios; importa o progresso da estável sem nunca escrever nele.
- Scripts Blender (linha de comando) para gerar GLBs do cenário; fichas de assets.
- 59 testes unitários; 30 testes de interface (3D, 2D, mudança de lugar, prévia da loja) em 3 tamanhos de tela.
- Documentos: POV_DESIGN, 3D_ARCHITECTURE, ASSET_PIPELINE, ASSET_REQUESTS, BLENDER_WORKFLOW, MOBILE_PERFORMANCE, ART_DIRECTION_V2, V01_VS_V02, AUDITORIA_V02.

## v0.1.0 — 2026-12-15
Primeiro protótipo jogável.
- Bolinha de Gude — Triângulo Arcade V1 contra o Juninho (fácil/normal/difícil).
- Variações: Triângulo Rápido, Um tiro por vez; regras da turma via dados.
- Controle de estilingue com Pointer Events, linha de mira, cancelamento, escolha de posição.
- Física própria com passo fixo, massa, restituição, atrito, obstáculos, anti-atravessamento.
- Partida guiada na primeira vez; checkpoint e "Continuar partida".
- 5 bolinhas, loja, inventário, melhorias; Tostões, XP, nível, maestria, recordes.
- Recompensas idempotentes por partida.
- Tela de resultado com Jogar novamente / Melhorar equipamento / Voltar.
- Áudio sintetizado com canais separados e vibração.
- PWA: manifesto, ícones, service worker, offline, atualização sem perda de dados.
- Save versionado com migração, backup, exportação/importação.
- Painel `?debug=1`.
- 42 testes unitários, 21 testes de interface em 3 tamanhos de tela, teste da URL pública (`npm run test:live`).
- Publicado em https://rdgosp.github.io/de-volta-a-rua/
- Testado pelo proprietário em celular (relato; detalhes do aparelho não informados).
- Marcado como versão estável `v0.1.0` no Git antes do início da v0.2.
