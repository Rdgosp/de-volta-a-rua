# Registro de decisões

| # | Decisão | Motivo | Alternativas |
|---|---|---|---|
| D1 | TypeScript + Vite, **sem framework de UI** | Poucas telas; bundle pequeno; carregamento rápido no celular | React/Preact (mais peso, pouco ganho aqui) |
| D2 | **Física própria** em vez de Matter.js/Planck | Só círculos + obstáculos simples; controle total de determinismo, anti-atravessamento e custo; o bot precisa simular rápido | Matter.js (maior, menos determinístico entre plataformas) |
| D3 | Passo fixo de 1/120 s, determinístico por seed | Resultados iguais em qualquer taxa de quadros; testes reproduzíveis; base para replay/multiplayer | Passo variável |
| D4 | Canvas 2D para a partida, DOM para telas | Acessibilidade e texto nítido no DOM; desempenho no canvas | Tudo canvas / WebGL |
| D5 | Arte e áudio **gerados por código** | Sem risco de direitos autorais, sem download pesado, funciona offline | Assets prontos |
| D6 | Service worker **escrito à mão** (gerado no build) | Controle de atualização e cache; zero dependência | Workbox / vite-plugin-pwa |
| D7 | Atualização só quando o jogador toca em "Atualizar" | Nunca interromper uma partida; nunca apagar progresso | skipWaiting automático |
| D8 | Save em localStorage com versão, backup e cópia de corrompidos | Simples, offline; migração explícita | IndexedDB (desnecessário para ~10 KB) |
| D9 | Recompensa idempotente por `matchId` | Recarregar a página não pode pagar duas vezes | Flag na sessão (não sobrevive a recarga) |
| D10 | Bot planeja em **cópia** do mundo com os mesmos limites | Justiça verificável (teste garante que não altera o mundo real) | Bot com mira perfeita + erro artificial |
| D11 | Regras como dados (`rulesets.ts`) | Variações regionais sem código novo; "regras da turma" | Regras fixas no controlador |
| D12 | `?debug=1` só como ferramenta | O jogo é local; não há o que proteger, e não se trata URL como segurança | — |
| D13 | Hospedagem no GitHub Pages | Gratuito, HTTPS, deploy por Actions | Netlify/Vercel (exigiriam conta adicional) |
| D14 | Pula-mula não iniciada | Instrução do GDD: validar a primeira brincadeira antes | — |
| D15 | **three.js** para a v0.2, carregado por `import()` | Maduro, leve o bastante (~143 kB gzip), roda em qualquer celular com WebGL; nada de servidor | Babylon.js (maior), motor próprio (custo alto) |
| D16 | **Manter a física plana** e só desenhar em 3D | Jogabilidade já validada, determinismo, bot e testes preservados; a bolinha rola no chão | Motor físico 3D (Rapier/Cannon) — sem necessidade demonstrada |
| D17 | Interface `MarblesView` com 2D e 3D | O 3D é outra forma de ver a mesma partida; 2D fica como opção e reserva | Cena 3D separada com lógica própria |
| D18 | Assets procedurais primeiro; Blender por script; serviço externo só com autorização | Sem custo, sem download, sem risco de direitos; reproduzível | Gerar tudo por IA paga |
| D19 | Versão de teste em `/v02/` com save, cache e nome próprios | A estável continua disponível e intocada; o teste começa com o progresso de verdade sem poder estragá-lo | Substituir a estável; save compartilhado |
| D20 | Deploy combinado a partir da `main` (builda as duas branches) | GitHub Pages publica um site só; o ambiente libera apenas a `main` | Dois repositórios |
| D21 | **Celular deitado (16:9) e dois joysticks** num padrão único: esquerdo = DIREÇÃO, direito = FORÇA/LINHA, soltar o direito lança (v0.4) | Pedido do proprietário depois do teste no celular; substitui a regra da v0.2 de não ter dois joysticks. O pedido dizia "9:16" e foi lido como paisagem, porque dois polegares precisam da tela deitada. Física, regras, bot e economia não mudam, e a mira da bolinha só gira em volta do ponto legal (não vira FPS) | Manter o controle de uma mão em pé |
