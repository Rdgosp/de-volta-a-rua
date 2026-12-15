# Changelog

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
