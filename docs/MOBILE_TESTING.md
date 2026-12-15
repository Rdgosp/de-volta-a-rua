# Testes em celular

## O que foi testado (v0.1)
| Tipo | Como | Resultado |
|---|---|---|
| Unidade | Vitest: física, partida, bot, economia, loja, save/migração, regras | 42 testes passando |
| Interface | Playwright (Chromium com toque emulado) em 320×568, 375×812, 430×932 | 21 testes passando |
| Offline | Playwright: SW controla a página, rede desligada, recarrega e navega | passando |
| Manual | Navegador embutido emulando 375×812 e 320×568: partida guiada, tiro, vez do bot, resultado, recarga, loja | ok |

**Aparelho físico:** o proprietário relatou ter jogado a v0.1 publicada no celular (aparelho, sistema e navegador não informados).
Os demais testes acima são emulação de tamanho e toque no Chromium. A IA não testou em aparelho físico.

## Roteiro para aparelho real
1. Abrir a URL pública no Chrome (Android) e no Safari (iOS).
2. Primeira vez: tocar JOGAR → partida guiada abre direto (≤ 3 toques até jogar).
3. Puxar a bolinha, ver a linha de mira, cancelar com segundo dedo, lançar.
4. Conferir que a tela não rola nem dá zoom durante o arraste.
5. Bloquear a tela no meio da partida → voltar → relógio pausado; tela inicial oferece "Continuar partida".
6. Terminar, ver Tostões; recarregar a página de resultado → não paga de novo.
7. Comprar uma bolinha, equipar, melhorar.
8. Ligar/desligar música, efeitos, ambiente, vibração (vibração não existe no iOS Safari).
9. "Adicionar à tela inicial" → abrir instalado → modo avião → abre e joga.
10. Exportar progresso, apagar dados do site, importar → progresso volta.
11. Testar com notch (áreas seguras) e em tela de 320 px de largura.

Registrar aparelho, sistema, navegador e problemas em `KNOWN_ISSUES.md`.

## Testar na rede local
`npm run dev` mostra um endereço "Network" (ex.: `http://192.168.0.10:5173`). O service worker só
funciona em HTTPS ou localhost — para testar offline no celular, use a URL publicada.
