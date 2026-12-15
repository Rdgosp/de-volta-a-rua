# Pipeline de assets

Ordem de preferência para cada objeto:

1. **Procedural no aparelho** (código em `pov/`): bolinhas, mãos, chão, triângulo, pedras, mato, muros, casas, postes. Zero download, ajustável por qualidade.
2. **Script Blender → GLB** (`tools/blender/`): quando a forma pede mais detalhe do que vale escrever em código. Roda só no computador do desenvolvedor. Ver `BLENDER_WORKFLOW.md`.
3. **Modelo feito por pessoa ou gerado por serviço externo** (ex.: Tripo 3D): só para personagens/orgânicos (Juninho), **com autorização do proprietário**, nunca automaticamente. Depois: limpeza, rig, redução de polígonos no Blender.

## Fluxo de status
`Necessário → (Procedural | Em produção | Aguardando proprietário | Aguardando Tripo 3D) → Aguardando rigging → Integrado → Validado`

## Formatos e limites
- GLB, metros, Y para cima, origem no chão; texturas 512/1024 (2048 só para o personagem em qualidade Alta).
- Materiais PBR simples (cor, rugosidade, metal, normal). Sem refração em tempo real.
- Personagem: até ~12 mil triângulos; objetos de cenário: até ~5 mil.

## Texturas procedurais (`pov/textures.ts`)
Terra, tijolo, reboco, asfalto e folhas são pintadas em canvas no aparelho com ruído e semente fixa, para todo mundo ver o mesmo cenário.
