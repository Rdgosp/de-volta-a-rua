# Economia v0.3

Continua valendo tudo de `docs/ECONOMY.md`. Aqui está só o que a v0.3 acrescenta.
Os valores são **provisórios** e todos são dados (`config/economy.ts`, `config/skills.ts` e os catálogos).

## Uma moeda só
- **Tostões** servem para tudo, nas três brincadeiras. Não existe moeda por brincadeira, pagamento real, loot box ou atalho pago.
- Fichas e Passe da Rua continuam desligados.

## Quem paga
- Nenhuma brincadeira mexe em moedas. Cada uma devolve um `MatchResult` padronizado, e **só `claimReward` paga**.
- O pagamento é idempotente por `matchId`: recarregar a tela de resultado ou repetir o envio não paga duas vezes (há teste).

## Recompensa por modo
Base da v0.1: vitória 50, derrota 15, empate 25, mais 2 por ponto de desempenho (no máximo 10 pontos).

| Modo | Tostões | XP | Extra |
|---|---|---|---|
| Bolinha (todos) | ×1 | ×1 | — |
| Pipa: Duelo aéreo | ×1 | ×1 | — |
| Pipa: Treino livre | **×0** | ×0,25 | — |
| Pula-mula: Duelo | ×1 | ×1 | — |
| Pula-mula: Desafio | ×0,4 | ×0,6 | **+20 por estrela nova**; repetir sem estrela nova paga ×0,25 a mais |
| Pula-mula: Distância | ×0,2 | ×0,4 | **+30 por recorde novo** |

Exemplos (antes de arredondar):
- Desafio vencido pela 1ª vez com ★★★ e 10 pontos: 20 + 8 + 60 = **88**.
- O mesmo desafio repetido, de novo com ★★★: 5 + 2 = **7**.
- Duelo da Pula-mula vencido com 10 pontos: **70**. Distância sem recorde, perdendo: 3 + pontos × 0,4, cerca de **3 a 7**.

### Por que assim
- **Sem farm no treino**: treino livre paga 0, por mais que se repita (há teste com 50 repetições).
- **Sem farm de desafio curto**: o desafio 1 leva cerca de 15 s. Sem o ×0,25, repetir pagaria cerca de 28 Tostões a cada 15 s, mais do que qualquer partida completa. Com ele paga cerca de 7.
- As estrelas e os recordes pagam **uma vez só**: a estrela já ganha não paga de novo.

## Loja (categorias)
Bolinhas · Pipas · Calçados · **Melhorias**. A categoria de cada brincadeira só aparece se ela estiver disponível.

| Categoria | Itens | Preços |
|---|---|---|
| Pipas | 5 (a tradicional é inicial) | 350 a 1200; nível 2 a 6 |
| Calçados | 4 (o tênis de lona é inicial) | 380 a 900; nível 2 a 6 |
| Melhorias | Pipa: Controle, Estabilidade, Manejo de linha. Pula-mula: Impulso, Impulsão, Controle aéreo, Equilíbrio | por nível: 80, 150, 240, 360, 500; nível geral mínimo 1, 2, 3, 5 e 7 |

- As Melhorias valem para qualquer pipa ou calçado daquela brincadeira e só mexem nela (há teste).
- A bolinha continua melhorando por bolinha, como na v0.1.

## Dificuldade sem empurrar compra
- Os desafios 1 a 10 são vencidos (pelo menos ★★) com o tênis inicial e o toque perfeito (há teste). Os calçados dão vantagem pequena (de +4% a +15% em um atributo).
- O desafio 11 (20 pessoas, "a lenda da rua") é a meta de longo prazo: precisa de atributos altos, que vêm das Melhorias compradas com Tostões **ganhos jogando**. Não existe outro jeito de comprar.
- Nando e Perninha não ficam mais fortes conforme você compra.

## Save
- `SAVE_VERSION` 3. A migração 2→3 mantém moedas, nível, inventário e melhorias da bolinha, e acrescenta a pipa e o tênis iniciais, `skills`, `records` e `challengeStars` vazios (há teste).
- A /v03/ grava na sua própria chave (`dvr.x3.save`). Na primeira abertura ela **só lê** o progresso da /v02/ ou da versão estável, nunca escreve nelas.
