# Roadmap

## v0.1 — Protótipo jogável (este)
Bolinha de gude Triângulo Arcade contra o Juninho, loja, progressão, PWA, publicação.

## v0.2 — Primeira pessoa (em teste em /v02/)
- **Fase A (feita):** prova técnica 3D publicada como experimental.
- **Fase B:** validar no celular do proprietário (conforto, sensibilidade, desempenho); ajustar.
- **Fase C:** Juninho definitivo (modelo + rig), integrar GLBs do cenário, sons ambientes.
- **Fase D:** depois de validada, trocar a estável pela v0.2 (merge na `main`) mantendo a vista de cima como opção.

## v0.2 — Validação (continua valendo)
- Testes com jogadores reais em aparelhos físicos (Android e iOS); anotar em KNOWN_ISSUES.
- Ajustes de física, sensibilidade do estilingue e dificuldade com base nos dados.
- Balanceamento da economia com sessões reais.
- Telemetria local opcional (sem envio) para medir duração de partida e taxa de acerto.

## v0.3 — Segunda brincadeira (só após validar a v0.1/v0.2)
- **Pula-mula**: arquitetura pronta (registro de brincadeiras, loja e economia genéricas por `gameId`).
  Implementação **não iniciada** por decisão de escopo.

## Depois
- Mais variações regionais da bolinha (búrico/buraquinho, mata-mata).
- Contas e salvamento na nuvem (opcional).
- Multiplayer assíncrono → tempo real → Arena (exige servidor autoritativo e anti-trapaça).
- Eventos sazonais (Festa Junina, férias).
- Passe da Rua e Fichas **somente** se houver modelo justo, sem pay-to-win e sem caixas aleatórias.
