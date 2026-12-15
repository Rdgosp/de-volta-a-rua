# Auditoria do projeto antes da v0.2

Feita a partir da `v0.1.0` (tag no Git) antes de começar a experiência em primeira pessoa.

| Sistema | Onde | Estado na v0.1 | Lógica separada da apresentação? | O que a v0.2 fez |
|---|---|---|---|---|
| Física | `games/marbles/physics/` | Própria, passo fixo de 1/120 s, determinística por seed, plana (x,y) | Sim | **Nada mudou.** O 3D só desenha o mundo plano |
| Regras | `games/marbles/rules/` (`rulesets.ts`, `field.ts`) | Dados, variações por regra | Sim | Nada |
| Partida | `gameplay/MatchController` | Turnos, eventos, relógio, desempate | Sim | Nada. A câmera nunca altera o ponto de lançamento: posição continua passando por `moveOnLine` (regra) |
| Bot (Juninho) | `ai/bot.ts` | Planeja em cópia do mundo, mesmos limites do jogador | Sim | Nada |
| Economia, recompensas | `core/economy`, `core/rewards`, `config/economy.ts` | Dados; `claimReward` idempotente por `matchId` | Sim | Nada |
| Equipamentos, loja | `games/marbles/equipment/catalog.ts`, `core/equipment` | Dados | Sim | A loja ganhou a prévia 3D opcional |
| Save | `core/storage` | Versionado (v2), backup, migração | Sim | Campos novos opcionais (sem nova versão); a build de teste usa chave própria |
| Renderização | `render/Renderer.ts` (Canvas 2D) | Ligado direto em `MarblesScene` | **Não** (cena e desenho misturados) | Criada a interface `MarblesView`; o Canvas 2D virou `Canvas2DView` e o 3D virou `PovView` |
| Entrada (toque) | dentro da cena | Ligado ao desenho 2D | **Não** | Cada visualização trata os próprios gestos e chama o mesmo `ViewHost` (`place`, `shoot`) |
| Áudio | `core/audio` | Sintetizado, canais | Sim | Nada |
| UI / telas | `ui/screens` | DOM via `h()` | Sim | Configurações da visão 3D; prévia 3D na loja |
| PWA | `platform/`, `vite.config.ts` | SW gerado no build | Sim | Canal "experimental" com cache, save e nome próprios |

## Conclusão
A base já separava regra, física e economia da tela. O único acoplamento real era a cena de partida com o Canvas 2D; foi resolvido com uma interface de visualização (`view/types.ts`). Assim a v0.2 é **outra forma de ver a mesma partida**, e a vista de cima continua disponível (Configurações → Visão da partida) e como reserva automática se o 3D falhar.
