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

## Publicação (v0.1)
- URL pública verificada em 2026-12-15: https://rdgosp.github.io/de-volta-a-rua/ — home, service worker,
  recarga offline e partida guiada passaram (`npm run test:live`, Chromium com perfil Pixel 7 emulado).
- O painel de navegador embutido do app Claude não registra service workers de sites remotos
  ("unknown error when fetching the script"); em Chromium normal funciona. Não é problema do jogo.
- Publicado pelo GitHub Actions. As actions `@v4` usadas no workflow avisam que o Node 20 está obsoleto (ainda funcionam); atualizar quando houver versões novas.
- Ao gerar o build no Git Bash do Windows, use `MSYS_NO_PATHCONV=1`, senão `BASE_PATH` vira um caminho do Windows.
