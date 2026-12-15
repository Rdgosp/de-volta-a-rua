# Fluxo com Blender (opcional, só no computador de quem desenvolve)

O jogo **não depende** do Blender: tudo o que aparece hoje é gerado no próprio aparelho. Os scripts servem para produzir GLBs mais ricos quando for hora de trocar as peças de código por modelos.

## Gerar os modelos
Requer Blender 4.x ou 5.x instalado.

```bash
blender --background --factory-startup --python tools/blender/build_assets.py -- --out public/assets/models
# só alguns:
blender --background --factory-startup --python tools/blender/build_assets.py -- --out public/assets/models --only casa,muro
```

No Windows: `"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"` no lugar de `blender`.

| Modelo | Arquivo | Triângulos (gerado em 15/12/2026) |
|---|---|---|
| bolinha | `bolinha.glb` | 1216 |
| pedras | `pedras.glb` | 480 |
| poste | `poste.glb` | 48 |
| muro (3 m) | `muro.glb` | 56 |
| portão | `portao.glb` | 168 |
| casa térrea | `casa.glb` | 44 |
| terreno | `terreno.glb` | 1152 |

## Arquivos
- `tools/blender/dvr_common.py` — utilitários: cena limpa, material (nó Principled achado por tipo, não por nome), caixas com chanfro, pedras deformadas com semente fixa, dizimar, juntar, contar triângulos, exportar GLB (só a seleção, Y para cima, sem câmeras/luzes).
- `tools/blender/build_assets.py` — um gerador por modelo; mesma entrada → mesmo resultado.

## Integrar um GLB no jogo (passo futuro)
1. Gerar em `public/assets/models/`.
2. Carregar com `GLTFLoader` dentro de `pov/` (nunca nas telas), com o código procedural como reserva se o arquivo falhar.
3. Incluir no precache do service worker só se for pequeno; senão, cache sob demanda.
4. Atualizar o status em `ASSET_REQUESTS.md`.
