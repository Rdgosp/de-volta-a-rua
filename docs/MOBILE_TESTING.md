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

## Roteiro v0.2 (primeira pessoa) — abrir https://rdgosp.github.io/de-volta-a-rua/v02/
1. Abre? Aparece o aviso de que o progresso foi copiado da versão normal?
2. JOGAR: a cena 3D aparece em até ~5 s? A mão aparece do lado certo?
3. Deslizar fora da bolinha muda de lugar na linha? Fica confortável?
4. Encostar na mão e puxar: a direção e a força respondem bem? A barra de força é legível?
5. Depois do tiro a câmera recua de forma agradável, sem enjoar? (Se enjoar: Configurações → Movimento da câmera → Reduzido/Parado.)
6. Vez do Juninho: dá para ver o tiro dele?
7. Partida inteira sem travar ou esquentar demais? Recompensa paga no fim?
8. Loja: botão "3D" mostra a bolinha girando?
9. Abrir a versão normal (`/de-volta-a-rua/`): o progresso dela continua igual?
Anotar aparelho, navegador e qualidade escolhida (Configurações) em `KNOWN_ISSUES.md`.
