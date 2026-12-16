# Problemas conhecidos e limitações

## Não verificado
- **Nenhum aparelho físico foi testado.** Testes foram feitos em Chromium com emulação de toque e tamanho de tela.
- Safari/iOS e Firefox não foram testados automaticamente (Playwright rodou só Chromium).

## Limitações da v0.1
- Progresso só no aparelho/navegador. Limpar dados do site apaga o progresso (use Exportar).
- No iOS, a vibração não funciona (o Safari não implementa `navigator.vibrate`).
- O áudio só começa após o primeiro toque (regra dos navegadores).
- Offline só depois da primeira visita com internet.
- Em modo anônimo alguns navegadores bloqueiam o storage; o jogo avisa e segue em memória.
- Economia e dificuldade são **provisórias** e ainda não foram balanceadas com jogadores.
- O Triângulo Arcade não representa todas as regras tradicionais.

## A acompanhar
- Sensibilidade do estilingue em telas muito pequenas (320 px): ok na emulação; confirmar com o dedo.
- Desempenho em aparelhos antigos (em tiros fortes a física divide cada passo em até 24 sub-passos para não atravessar bolinhas).

## v0.2 (experimental, /v02/)
- **Não testada em celular físico.** Rodou em Chromium com emulação de toque e GPU de software.
- Juninho é um boneco simples (placeholder) até chegar o modelo definitivo (ver `ASSET_REQUESTS.md`).
- Os modelos GLB do Blender foram gerados, mas o jogo ainda usa as versões em código.
- Celular que já tinha a versão estável instalada antes desta atualização: o service worker antigo pode guardar a página `/v02/` no lugar errado até ele se atualizar (basta abrir a estável uma vez e tocar em "Atualizar" quando aparecer). As versões novas dos dois lados já se ignoram.
- Primeira entrada na partida 3D baixa ~157 kB (gzip) a mais; depois fica guardado para jogar sem internet.
- Progresso da versão de teste é separado: o que se ganha em `/v02/` não aparece na estável.
- Sensibilidade, ângulos de câmera e conforto ainda precisam de ajuste com o dedo de verdade.

## v0.3 (experimental, /v03/)
- **Não testada em celular físico.** O desempenho medido (~60 FPS nas duas cenas) é de emulação num PC; ver `MOBILE_TESTING_V03.md`.
- Pula-mula: nos desafios com 1 pessoa a corrida até a marca leva cerca de 4,3 s, o que pode parecer longo.
- Pula-mula: corpo visto de fora (Perninha) sem ciclo de passos. É uma pose parada que desliza; a mula não reage quando alguém passa.
- Pipa: o controle com um polegar e a força do vento ainda precisam de ajuste com o dedo de verdade.
- Nando e Perninha são bonecos procedurais simples. Os modelos com rosto dependem de decisão do proprietário (`ASSET_MASTER_LIST.md`).
- Sem partículas (poeira, confete) nesta versão.
- O teste de interface "primeira vez: 1 toque em JOGAR…" em 320×568 falhou 1 vez com a máquina sob carga total e passou ao repetir.
- Economia das brincadeiras novas é provisória; o desafio 11 (20 pessoas) exige melhorias altas.

## v0.4 (experimental, ainda não publicada)
- Testado só em navegador de computador emulando celular deitado (568×320, 812×375 e 932×430). **Nenhum aparelho físico foi testado** nesta versão.
- O travamento da orientação (`screen.orientation.lock`) só funciona em alguns navegadores Android, e em geral só com tela cheia ou com o app instalado. No iPhone vale só o aviso "Gire o celular".
- O pedido falava em "9:16". Foi feito em 16:9 deitado; se a intenção era outra, é preciso rever a disposição da tela.
- A visão de lado da pula-mula fica do lado direito da rua. Árvores e postes da calçada podem passar na frente em alguns trechos.
- Ainda não existem placas/obstáculos em alturas diferentes. Só a câmera foi preparada para eles.

## Publicação (v0.1)
- URL pública verificada em 2026-12-15: https://rdgosp.github.io/de-volta-a-rua/ — home, service worker,
  recarga offline e partida guiada passaram (`npm run test:live`, Chromium com perfil Pixel 7 emulado).
- O painel de navegador embutido do app Claude não registra service workers de sites remotos
  ("unknown error when fetching the script"); em Chromium normal funciona. Não é problema do jogo.
- Publicado pelo GitHub Actions. As actions `@v4` usadas no workflow avisam que o Node 20 está obsoleto (ainda funcionam); atualizar quando houver versões novas.
- Ao gerar o build no Git Bash do Windows, use `MSYS_NO_PATHCONV=1`, senão `BASE_PATH` vira um caminho do Windows.
