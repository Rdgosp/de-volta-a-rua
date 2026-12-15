# De Volta à Rua — v0.1

> *Quando a rua era o nosso mundo.*

Protótipo jogável, mobile-first, de uma plataforma de brincadeiras de rua brasileiras dos anos 80/90.
A v0.1 tem **uma** brincadeira: **Bolinha de Gude — Triângulo Arcade V1**, contra o bot **Juninho**.

- Partida de ~2 min, 9 bolinhas no triângulo, vez alternada, quem tirar mais ganha.
- Controle de estilingue (puxar, mirar, soltar) com linha de mira, cancelamento e física própria.
- 5 bolinhas com Potência / Precisão / Controle, loja com Tostões, melhorias, XP, nível e maestria.
- Funciona offline (PWA), salva no aparelho, sem cobrança, sem anúncios, sem caixa de recompensa.

**Jogar:** https://rdgosp.github.io/de-volta-a-rua/

## Rodar localmente

Requer Node 22 ou mais novo.

```bash
npm install
npm run dev          # servidor de desenvolvimento (abre na rede local com --host)
npm test             # testes unitários (Vitest)
npm run test:e2e     # testes de interface (Playwright, 3 tamanhos de celular)
npm run build        # checagem de tipos + build de produção em dist/
npm run preview      # serve o build
```

Para testar no celular na mesma rede: `npm run dev` e abra o endereço "Network" mostrado no terminal.

**Painel de desenvolvimento:** adicione `?debug=1` à URL (ex.: `http://localhost:5173/?debug=1`).
Ele é ferramenta de teste, **não** mecanismo de segurança — qualquer um pode abri-lo.

## Estrutura

```
src/
  core/          contratos, salvamento, economia, loja, progressão, recompensas, áudio
  games/         brincadeiras (marbles = bolinha de gude) + registro de brincadeiras
  modes/         modos (single; multiplayer/arena/eventos preparados, indisponíveis)
  ui/            telas DOM, estilos, arte do bairro
  platform/      PWA (service worker, atualização)
  debug/         painel ?debug=1
  config/        economia e versão
e2e/             testes Playwright
docs/            GDD, arquitetura, economia, arte, testes, deploy, decisões...
```

Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Publicação em [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Avisos honestos

- O **Triângulo Arcade** é uma adaptação arcade **inspirada** na brincadeira do triângulo. Não representa
  todas as regras tradicionais, que variam de bairro para bairro (ver variações na tela de regras).
- O progresso fica **só neste aparelho/navegador**. Use *Configurações → Exportar progresso* para guardar uma cópia.
- Multiplayer, Arena e Eventos aparecem como **indisponíveis**; não há partida online nesta versão.
- Fichas e Passe da Rua existem apenas como arquitetura (desligados). Nenhuma cobrança real.

Licença do código: todos os direitos reservados ao autor do projeto até definição de licença.
