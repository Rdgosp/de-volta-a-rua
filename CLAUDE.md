# CLAUDE.md — De Volta à Rua

Guia rápido para agentes que trabalham neste repositório.

## Comandos
- `npm run dev` · `npm test` (Vitest) · `npm run test:e2e` (Playwright; builda em `dist-e2e/`) · `npm run build` (tsc + vite)
- `BASE_PATH=/de-volta-a-rua/ npm run build` para o GitHub Pages (o workflow já faz isso).
- `npm run icons` regenera os PNGs de `public/icons/` (script sem dependências).

## Regras do projeto
- TypeScript estrito; sem framework de UI (DOM via `h()` em `src/ui/dom.ts`); Canvas 2D para a partida.
- Física própria em passo fixo (1/120 s), determinística por seed. Não trocar por biblioteca sem registrar em `docs/DECISIONS.md`.
- Tudo de regra/economia é **dado**: `games/marbles/rules/rulesets.ts`, `config/economy.ts`, `games/marbles/equipment/catalog.ts`.
- O bot (`games/marbles/ai/bot.ts`) só pode usar o que o jogador vê e os mesmos limites de lançamento. Nunca mexe no mundo real ao planejar (há teste).
- Recompensas são idempotentes por `matchId` (`claimedMatchIds`). Nunca pagar fora de `claimReward`.
- Save versionado (`core/storage/saveSchema.ts`): mudou o formato → suba `SAVE_VERSION` e escreva a migração + teste.
- Sem cobranças, sem loot box, sem pay-to-win. Fichas/Passe ficam desligados.
- `?debug=1` não é segurança.
- Não iniciar a Pula-mula antes da validação do protótipo de bolinha (ver `docs/ROADMAP.md`).
- Textos para o jogador em português do Brasil, linguagem simples.

## Antes de entregar
`npx tsc --noEmit && npx vitest run && npx playwright test && npm run build`. Atualize `docs/CHANGELOG.md`.
