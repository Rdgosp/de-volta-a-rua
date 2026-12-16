# Publicação

Hospedagem: **GitHub Pages** via GitHub Actions (gratuito, HTTPS).

## Fluxo
`.github/workflows/deploy.yml` roda em cada push na `main`:
1. `npm ci`
2. `npx tsc --noEmit` e `npx vitest run`
3. `BASE_PATH=/<nome-do-repo>/ npm run build`
4. `actions/upload-pages-artifact` com `dist/` → `actions/deploy-pages`

O `BASE_PATH` vem do nome do repositório, então o mesmo workflow funciona num fork.

## Primeira configuração (uma vez)
1. Criar o repositório e enviar o código.
2. Em *Settings → Pages*, *Source* = **GitHub Actions** (ou `gh api -X POST repos/<dono>/<repo>/pages -f build_type=workflow`).
3. Acompanhar em *Actions*. A URL aparece no resumo do job `deploy`.

## Atualizações sem perder dados
- O progresso vive no `localStorage` do domínio. Publicar uma nova versão **não** o apaga.
- O novo service worker instala em segundo plano; o jogador vê "Nova versão disponível" e escolhe quando atualizar.
- Mudou o formato do save? Suba `SAVE_VERSION` e escreva a migração. Saves de versão futura não são apagados.
- A versão fica visível em *Configurações* (`v0.1.0 (build AAAAMMDDhhmm)`).

## Outro host
Qualquer host estático com HTTPS serve: `npm run build` e publique `dist/`. Para subpasta, defina `BASE_PATH`.

## Estado atual (v0.1)
Publicado pelo **GitHub Actions** (Settings → Pages → Source = GitHub Actions). Primeiro deploy pelo Actions
em 2026-12-15 com os jobs `build`, `e2e` e `deploy` passando.

A branch `gh-pages` ficou do primeiro envio manual e serve de reserva: para voltar a ela, troque *Source* para
*Deploy from a branch* (`gh-pages`, raiz). Para gerar esse build no Git Bash do Windows:
`MSYS_NO_PATHCONV=1 BASE_PATH=/de-volta-a-rua/ npm run build` (sem `MSYS_NO_PATHCONV`, `BASE_PATH` vira caminho do Windows).

Conferir a URL publicada: `npm run test:live`.

## Várias versões no mesmo site (desde a v0.2)
| Endereço | Branch | Build |
|---|---|---|
| `/de-volta-a-rua/` | `main` | `BASE_PATH=/de-volta-a-rua/` |
| `/de-volta-a-rua/v02/` | `v0.2-pov` | `BASE_PATH=/de-volta-a-rua/v02/ DVR_CHANNEL=experimental` |
| `/de-volta-a-rua/v03/` | `v0.3` | `BASE_PATH=/de-volta-a-rua/v03/ DVR_CHANNEL=experimental` |
| `/de-volta-a-rua/v04/` | `v0.4` | `BASE_PATH=/de-volta-a-rua/v04/ DVR_CHANNEL=experimental` (save `dvr.x4.save`, cache `dvrx4-`) |

- O workflow (`deploy.yml`, **igual na `main` e na branch em teste**) roda o deploy sempre pela `main`: faz checkout das quatro, testa, builda e copia as experimentais para `dist/v02/`, `dist/v03/` e `dist/v04/`.
- Push na `v0.2-pov` ou na `v0.3` roda os testes da branch e dispara o deploy da `main`.
- Na branch `v0.3`, `DVR_CHANNEL=experimental` usa o save `dvr.x3.save` e o prefixo de cache `dvrx3-` (não colide com `dvrx-` da v0.2 nem com `dvr-` da estável). Na primeira abertura ela só **lê** o save da v0.2 ou da estável.
- `DVR_CHANNEL=experimental` muda: chave do save (`dvr.x.save`), prefixo de cache (`dvrx-`), nome do app instalado.
- O service worker estável ignora tudo em `/v02/`; cada um só apaga os próprios caches.
- Testar a build experimental localmente:
  ```bash
  MSYS_NO_PATHCONV=1 DVR_CHANNEL=experimental BASE_PATH=/de-volta-a-rua/v02/ npx vite build --outDir dist-x
  ```
