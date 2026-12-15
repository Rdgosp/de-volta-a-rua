# Fichas de assets (v0.2)

Status possíveis: **Necessário · Procedural · Em produção · Aguardando proprietário · Aguardando Tripo 3D · Aguardando rigging · Integrado · Validado**.
"Validado" só quando o proprietário aprovar no celular.

| # | Asset | Origem | Status | Orçamento | Observações |
|---|---|---|---|---|---|
| 1 | Bolinhas (vidro, olho de gato, leitosa, aço) | Procedural no jogo (`marbles3d.ts`) | Procedural · Integrado | 18–36 segmentos | Cores/desgaste vêm do catálogo (`look`). Não precisa de serviço externo |
| 2 | Mão e antebraço da criança | Procedural no jogo (`hands.ts`) | Procedural · Integrado | < 2 mil triângulos | Direita/esquerda, 5 tons de pele. Pode ganhar modelo com rig depois (item 9) |
| 3 | Chão de terra + triângulo riscado | Procedural (`environment.ts`, `textures.ts`) | Procedural · Integrado | 1 plano + textura 512–1024 | Risco feito com linhas irregulares, não reto de régua |
| 4 | Pedrinhas, tufos de mato, folhas | Procedural (instâncias) | Procedural · Integrado | 50–220 instâncias | Quantidade varia com a qualidade |
| 5 | Muros, casas térreas, portão, poste, meio-fio, rua | Procedural no jogo + script Blender (`tools/blender/build_assets.py`) | Procedural · Integrado (versão do jogo); GLB do Blender gerado, **não integrado** | casa < 2 mil, muro < 500 | O jogo ainda usa a versão em código; os GLBs são o caminho para enriquecer |
| 6 | Juninho (adversário) | Placeholder procedural (`opponent.ts`) | Aguardando Tripo 3D · Aguardando rigging | 8–12 mil triângulos, textura 1024 | Precisa: criança brasileira de ~10 anos, bermuda e camiseta lisas (sem marcas), chinelo; poses agachado, mirando, comemorando, lamentando. Rig humanoide simples |
| 7 | Pião | — | Necessário | — | Só para brincadeiras futuras. Não começar antes da validação (ROADMAP) |
| 8 | Taco / casinha de bets | — | Necessário | — | Idem |
| 9 | Mãos com rig (versão final) | Aguardando proprietário | Aguardando proprietário | 3–5 mil triângulos | Opcional; a procedural já atende o protótipo |
| 10 | Sons ambientes (pássaros, rua ao longe) | — | Necessário | < 200 kB | Hoje o áudio é sintetizado |

## Regras para qualquer asset novo
- Sem marcas, logos, placas comerciais ou personagens protegidos.
- Cenário brasileiro de bairro dos anos 80/90: reboco, tijolo, portão de ferro, poste de concreto, fios, terra batida.
- Formato GLB, Y para cima, metros, origem no chão. Texturas em potência de 2.
- Nunca usar serviço pago automaticamente; geração externa (ex.: Tripo 3D) só com autorização do proprietário e para o que não dá para fazer proceduralmente.
