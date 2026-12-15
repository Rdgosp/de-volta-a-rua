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

## Estado atual (v0.1): publicação pela branch `gh-pages`
O token usado na primeira publicação não tinha a permissão `workflow`, então o GitHub recusou o arquivo
`.github/workflows/deploy.yml`. A v0.1 foi publicada pelo modo **Deploy from a branch** (`gh-pages`, raiz),
com o build gerado localmente:

```bash
MSYS_NO_PATHCONV=1 BASE_PATH=/de-volta-a-rua/ npm run build   # no Git Bash do Windows
# copiar dist/ + arquivo vazio .nojekyll para a branch gh-pages e enviar
```

Para passar a usar o Actions (build e testes automáticos a cada push):
1. `gh auth refresh -h github.com -s workflow`
2. `git add .github/workflows/deploy.yml && git commit -m "CI: deploy" && git push`
3. Em *Settings → Pages*, trocar *Source* para **GitHub Actions**.
