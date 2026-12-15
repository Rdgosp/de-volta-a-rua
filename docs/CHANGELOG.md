# Changelog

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
