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
