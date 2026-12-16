# Changelog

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
