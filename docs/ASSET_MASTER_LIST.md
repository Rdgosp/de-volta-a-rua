# Lista mestre de assets (v0.3)

Regra: tudo o que é geometricamente simples é **procedural** (código, sem arquivo e sem serviço externo).
O Tripo 3D fica **só na lista** e nunca é usado automaticamente: o proprietário decide se e quando gastar créditos.

## Biblioteca compartilhada (`src/assets/shared/`)
| Asset | Arquivo | Tipo | Usado em |
|---|---|---|---|
| Bairro (casas, muros, lajes, postes, fios) | `buildings/neighborhood.ts` | procedural, com nível de detalhe por qualidade | Pipa, Pula-mula |
| Céu com gradiente, sol e nuvens | `sky/sky.ts` | procedural | Pipa, Pula-mula |
| Humano modular instanciado (pele, roupa e altura variam; poses de pé, mula e braços para cima) | `characters/human.ts` | procedural, 1 draw call por parte | Pula-mula (fila, Perninha), plateia |
| Texturas de chão, giz, tijolo e reboco | `textures/textures.ts` | CanvasTexture procedural | todos |
| Perfis de qualidade e resolução adaptativa | `render/quality.ts` | código | todos |

Pastas reservadas e ainda vazias, de propósito: `animations/`, `audio/` (o som é sintetizado em tempo real), `hands/`, `materials/`, `props/`, `terrain/` e `vegetation/`.

## Pipa
| Asset | Onde | Tipo |
|---|---|---|
| Pipa (5 modelos e cores) com papel desenhado em canvas, varetas e rabiola | `games/kite/scene/kiteMesh.ts` | procedural |
| Linha com curva de catenária | `kiteMesh.ts` (`createKiteLine`) | procedural |
| Pipa do Nando | mesmo mesh, outra paleta | procedural |
| Laje do jogador e cenário | `KiteScene3D.ts` + bairro compartilhado | procedural |

## Pula-mula
| Asset | Onde | Tipo |
|---|---|---|
| Rua, calçada, meio-fio, marca e quadrado de giz | `LeapfrogScene3D.ts` | procedural |
| Fila de "mulas" (1 a 20 pessoas) | humano compartilhado, pose `mula` | procedural instanciado |
| Perninha | humano compartilhado com roupa própria | procedural |
| Obstáculos: cone, banquinho, valeta | `LeapfrogScene3D.ts` | procedural (caixas e cilindros) |
| Plateia e vizinhos | humano compartilhado | procedural instanciado |

## Bolinha de Gude (sem mudança na v0.3)
Ver `docs/ASSET_REQUESTS.md`. O Juninho continua como placeholder procedural, aguardando a decisão do proprietário sobre o Tripo.

## Candidatos a modelo externo (só se o proprietário autorizar)
| Item | Por que talvez valha | Status |
|---|---|---|
| Juninho (adversário da bolinha) | orgânico e com rosto | Aguardando proprietário |
| Nando e Perninha com rosto e roupa detalhados | personagens com identidade | Aguardando proprietário |
| Mãos em primeira pessoa com dedos articulados | aparecem muito na tela | Aguardando proprietário |

Não estão na lista: cone, banco, pipa, rua ou casa. São simples demais para gastar crédito.

## Carregamento
O three.js e cada brincadeira são carregados com `import()` dinâmico só ao entrar no modo, nunca na abertura do app.
