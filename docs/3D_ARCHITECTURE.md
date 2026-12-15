# Arquitetura 3D

```
MatchController (regras, física plana 2D, bot)   ← não sabe que existe 3D
        │ eventos + estado do mundo
MarblesScene (HUD, fluxo, recompensas)
        │ ViewHost: place(), shoot(), previewFor(), canAct(), settings
        ▼
MarblesView (interface: view/types.ts)
   ├── Canvas2DView  (vista de cima, v0.1)       — carregada junto com o jogo
   └── PovView       (primeira pessoa, three.js) — import() dinâmico, só ao abrir a partida
```

## Mapeamento de coordenadas
- Mundo (x, y) → three (x, z); altura → three y. `UNIT_METERS = 0.012`.
- `yawForLaunchAngle(a) = -a - π/2` alinha a mão com o ângulo físico.

## Módulos (`src/games/marbles/pov/`)
| Arquivo | Papel |
|---|---|
| `PovView.ts` | Renderer, câmera, gestos, HUD de força, ciclo de quadro, perda de contexto WebGL, `destroy()` |
| `povMath.ts` | Matemática pura de câmera e gestos (testada) |
| `quality.ts` | Perfis Econômica/Média/Alta, escolha automática, resolução adaptativa (testada) |
| `textures.ts` | Texturas procedurais em canvas (terra, tijolo, reboco, asfalto, folhas) |
| `environment.ts` | Chão, triângulo riscado, meio-fio, rua, muros, casas, postes, vegetação, pedrinhas, luz de fim de tarde, mapa de ambiente |
| `marbles3d.ts` | Bolinhas procedurais (vidro, olho de gato, leitosa, aço) com reflexo, miolo, transparência e desgaste — sem refração cara |
| `hands.ts` | Mão e antebraço procedurais, poses, animador; mão direita/esquerda, tom de pele |
| `opponent.ts` | Juninho placeholder |
| `marblePreview3d.ts` | Prévia 3D da loja (um renderizador pequeno, liberado ao fechar) |
| `skinTones.ts` | Cores de pele, separado para as telas não puxarem three.js |

## Regras de ouro
1. **A física não muda.** O 3D lê `world` e desenha; nada no 3D escreve no mundo.
2. **three.js só por `import()`.** Telas e o núcleo não importam nada de `pov/` que importe three (por isso `skinTones.ts`).
3. **Um renderizador por vez.** A partida 3D e a prévia da loja nunca coexistem; tudo é liberado (`dispose`) ao sair.
4. **Falhou, vira 2D.** Se a criação do WebGL falhar, a cena usa `Canvas2DView` e avisa.
5. Perda de contexto WebGL: pausa o desenho e recria os recursos ao restaurar.

## Por que não um motor 3D de física
A brincadeira acontece no chão: a física plana já é determinística, testada e usada pelo bot. Um motor 3D traria custo, não-determinismo e nada de jogabilidade. Ver `DECISIONS.md`.
