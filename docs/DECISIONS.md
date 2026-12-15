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
