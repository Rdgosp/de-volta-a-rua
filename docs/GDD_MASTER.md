# GDD Master — De Volta à Rua

**Tagline:** Quando a rua era o nosso mundo.
**Versão do documento:** 0.1 (corresponde ao build v0.1.0)

## Visão
Uma plataforma de brincadeiras de rua brasileiras (anos 80/90) jogada no celular, em partidas curtas,
com tom afetivo e acolhedor. Cada brincadeira é um jogo próprio, com regras configuráveis, ligado a uma
progressão comum (nível, Tostões, coleção de equipamentos).

## Pilares
1. **Uma tarde na rua** — arte de bairro, fim de tarde dourado, sons de vizinhança.
2. **Fácil de pegar, difícil de dominar** — controle de um dedo, física honesta.
3. **Justo** — bot com os mesmos limites; equipamento muda estilo, não compra vitória.
4. **Respeito ao jogador** — sem anúncios, sem pressão de compra, sem caixas de recompensa.

## Escopo da v0.1 (entregue)
- Bolinha de Gude — Triângulo Arcade V1, contra o Juninho (fácil / normal / difícil).
- Partida guiada na primeira vez (tutorial embutido em cartões).
- 5 bolinhas, loja, inventário, melhorias, XP, nível, maestria, recordes.
- Resultado com Jogar novamente / Melhorar equipamento / Voltar.
- PWA offline, salvamento local versionado com exportação/importação.
- Painel de desenvolvimento via `?debug=1`.

## Fora do escopo da v0.1
Multiplayer, Arena, Eventos, Fichas obtíveis, Passe da Rua ativo, contas na nuvem, outras brincadeiras.
Esses itens aparecem na interface como **indisponíveis**, com texto honesto.

## Brincadeiras
| Brincadeira | Estado |
|---|---|
| Bolinha de gude | **Jogável (v0.1)** — ver [GDD_BOLINHA_DE_GUDE.md](GDD_BOLINHA_DE_GUDE.md) |
| Pula-mula | Arquitetura preparada (registro em `games/registry`). Não iniciada por decisão de escopo. |
| Pião, Pipa | Listadas como "em breve" |

## Público e plataforma
Adultos nostálgicos (30–50) e crianças/jovens que nunca jogaram na rua. Celular em retrato,
320×568 até 430×932. Navegador moderno; instalável como app.

## Progressão comum
Nível de jogador (XP), Tostões (moeda única obtida jogando), maestria por brincadeira,
recordes. Detalhes em [ECONOMY.md](ECONOMY.md).
