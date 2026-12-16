# Testes em celular — v0.3

## Aparelho físico
**Nenhum aparelho físico foi testado pela IA na v0.3.** Todos os números abaixo são de **emulação** num PC de mesa.
Eles não substituem o teste num celular real (roteiro no fim deste documento).

## Testes automatizados (16/12/2026)
| Tipo | Como | Resultado |
|---|---|---|
| Unidade | Vitest: física da pipa e do pulo, Nando, Perninha, partidas, economia, loja, habilidades, save 2→3 | 87 passando |
| Interface | Playwright (Chromium, toque emulado) em 320×568, 375×812 e 430×932 | 35 passando, 4 pulados de propósito (só rodam num tamanho) |
| Entrar e sair 20 vezes | `e2e/v03.spec.ts`: Pula-mula → Pipa → Bolinha em ciclo, pausando e saindo | sem sobra de canvas ou de sessão; Tostões não mudam |
| Desafio da Pula-mula | `e2e/v03.spec.ts`: joga o tutorial até o resultado e recarrega | paga uma vez só; recarregar não paga de novo |

Instabilidade conhecida: o teste "primeira vez: 1 toque em JOGAR…" no tamanho 320×568 falhou 1 vez com a máquina sob carga total. Passou sozinho e na rodada seguinte completa. O CI tem 1 nova tentativa.

## Desempenho medido (emulação, não é celular)
Navegador embutido do app Claude (Chromium) emulando 375×812, DPR 2 e identidade de Android, rodando num PC com GPU de mesa. Qualidade Automática.

| Cena | FPS médio (4 s) | Canvas na tela |
|---|---|---|
| Pipa, duelo | ~60 | 1 |
| Pula-mula, desafio | ~60 | 1 |

- 60 é o teto do monitor, então isso só mostra que **não há gargalo grosso**. Não diz como roda num celular de entrada.
- Nos testes automatizados (GPU por software) o modo Automático escolhe **Econômico**, e as cenas abrem e respondem dentro do tempo dos testes.
- O three.js e cada brincadeira carregam sob demanda: a tela inicial não baixa nada de 3D.
- Tamanhos do build (gzip): app inicial cerca de 53 kB de JS; three.js com texturas cerca de 150 kB (só ao abrir a primeira cena 3D); Pipa cerca de 16 kB; Pula-mula cerca de 11 kB; humano compartilhado cerca de 4 kB.

## Controles de desempenho
- **Configurações → Qualidade gráfica**: Automática, Econômico, Médio ou Alto.
  - Econômico: DPR 1, sem antialias, sem sombras, bairro só em silhueta.
  - Médio: DPR até 1,5.
  - Alto: DPR até 2, sombras e bairro detalhado.
- **Resolução adaptativa**: se o quadro passa do tempo, a resolução interna baixa sozinha para manter cerca de 60 (ou 30 estáveis).
- **Efeitos reduzidos** e **Movimento da câmera** (Normal, Reduzido ou Parado).
- No painel DEV (`?debug=1`) aparece o FPS da cena atual.

## Roteiro para aparelho real — https://rdgosp.github.io/de-volta-a-rua/v03/
Anote aparelho, sistema e navegador em `KNOWN_ISSUES.md`.
1. Abre? O progresso da versão anterior aparece (moedas e bolinhas)?
2. Tela **Brincadeiras**: Bolinha, Pipa e Pula-mula com "Jogar"; Pião aparece como "EM BREVE".
3. **Pipa**:
   - a cena aparece em até cerca de 5 s;
   - arrastar vira a pipa;
   - segurar "Puxar" recolhe a linha;
   - dá para jogar com um polegar;
   - o duelo de 90 s termina com resultado.
4. **Pipa, treino livre**: no fim, 0 Tostões.
5. **Pula-mula, desafio 1**:
   - tocar para correr;
   - tocar no "PULE!";
   - arrastar no ar;
   - ver a nota e as estrelas.
6. **Pula-mula, duelo**: a vez do Perninha aparece por cima do ombro e dá para ver o pulo dele.
7. Pausar no meio (botão ou bloquear a tela) e voltar: tudo continua parado até tocar "Continuar".
8. "REVANCHE" ou "JOGAR NOVAMENTE" no resultado começa outra partida sem voltar ao menu.
9. Entrar e sair das três brincadeiras umas 10 vezes: esquenta? fica lento? (Se ficar, anote.)
10. Trocar a qualidade para Econômico e para Alto: muda? Fica liso?
11. Comprar um calçado ou uma melhoria: a Bolinha e a Pipa continuam iguais.
