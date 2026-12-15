# Arquitetura

TypeScript estrito + Vite. Sem framework de UI. Canvas 2D na partida, DOM nas telas.

```
main.ts ── App (roteador hash, telas, sessão de partida, save, áudio)
            │
            ├─ core/            independente de brincadeira
            │   contracts.ts    tipos: PlayerProfile, Equipment, Ruleset, GameDefinition, GameSession, MatchResult, Reward...
            │   storage/        SaveManager (versão, backup, migração, export/import), adaptadores localStorage/memória
            │   equipment/      loja: comprar, equipar, melhorar (funções puras sobre rascunho do perfil)
            │   attributes/     atributos efetivos (base + melhorias + modificadores)
            │   progression/    XP e nível
            │   rewards/        computeReward (pura) e claimReward (idempotente por matchId)
            │   audio/          AudioEngine (WebAudio sintetizado: música, efeitos, ambiente; vibração)
            │
            ├─ games/
            │   registry/       GAMES: lista de GameDefinition (marbles jogável; pula-mula/pião/pipa "em breve")
            │   marbles/
            │     index.ts      GameDefinition da bolinha (catálogo, rulesets, createSession)
            │     physics/      world.ts (corpos, passo fixo, colisões, sub-passos), config.ts
            │     rules/        rulesets.ts (dados), field.ts (campo, triângulo, linha, pedras)
            │     gameplay/     MatchController (estado da partida, vez, pontos, relógio, desempate, snapshot), launch.ts, aimPreview.ts
            │     ai/           bot.ts (Juninho: candidatos, simulação em cópia do mundo, ruído)
            │     render/       Renderer (canvas, câmera/escala), sprites, background
            │     scenes/       MarblesScene (entrada Pointer Events, HUD, cartões, laço de jogo, checkpoint)
            │
            ├─ modes/           ModeDefinition: single (ativo), multiplayer/arena/events (indisponíveis)
            ├─ ui/              telas (home, play, shop/inventário, result, settings), overlay, estilos, arte do bairro
            ├─ platform/        pwa.ts (registro do SW, aviso de atualização), sw-template.js
            └─ debug/           DebugPanel (carregado só com ?debug=1, em chunk separado)
```

## Contratos para novas brincadeiras
Uma brincadeira é um `GameDefinition` com `rulesets`, `equipment` e `createSession(host, config, callbacks, ctx)`.
A sessão devolve um `MatchResult`; o núcleo cuida de recompensa, progressão e salvamento.
Para a **Pula-mula**: criar `games/pula-mula/` com sua física/controle, registrar em `registry.ts`
e trocar `status` para `playable`. Loja, inventário, resultado e economia já são genéricos por `gameId`.

## Laço da partida
`requestAnimationFrame` → acumulador → `world.step(dt=1/120)` N vezes (máx. por quadro) → render.
A lógica não depende da taxa de quadros (teste "resultado independe do tamanho do quadro").

## Fluxo de dados do resultado
`MarblesScene` → `MatchResult` → `App` grava `dvr.lastResult` → `SaveManager.update(claimReward)`.
Recarregar a tela de resultado relê `dvr.lastResult`; `claimReward` recusa `matchId` repetido.

## Salvamento
| Chave | Conteúdo |
|---|---|
| `dvr.save` | `{ saveVersion, profile }` |
| `dvr.save.backup` | última gravação válida anterior |
| `dvr.save.corrupt` | texto bruto de um save ilegível (nunca é apagado automaticamente) |
| `dvr.match.checkpoint` | partida em andamento |
| `dvr.lastResult` | último resultado (para a tela de resultado sobreviver a recarga) |

Se o `localStorage` estiver bloqueado, usa memória e avisa o jogador.

## PWA
`vite.config.ts` gera `sw.js` a partir de `src/platform/sw-template.js` com a lista exata de arquivos do build.
Cache-first para o app; versão do cache = versão + build. Atualização: novo SW espera, o app mostra
"Nova versão disponível", e só troca quando o jogador toca em Atualizar. **O SW nunca toca no localStorage.**
