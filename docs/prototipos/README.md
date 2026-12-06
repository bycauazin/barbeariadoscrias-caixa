# docs/prototipos

Arquivos soltos para escolher ideias antes de mexer no código do app. Abrem direto no navegador (duplo clique), sem
build nem servidor.

- [animacoes-landing.html](animacoes-landing.html): vitrine de animações para a landing, cada uma com um código. C são os
  cursores, E as entradas, T as trocas de página, S a rolagem com tesoura e pontilhado, R os títulos e B os botões. As
  cores são as de [caixa-front/src/index.css](../../caixa-front/src/index.css). O usuário escolhe os códigos, e as
  escolhidas vão para [LandingPage.tsx](../../caixa-front/src/pages/LandingPage.tsx) respeitando
  `prefers-reduced-motion`; na vitrine elas rodam sempre.

Escolha do cliente (2026-12-05): C2, E2, T3, R3 e B1, mais a tesoura entre as seções (no estilo da moeda do Cacau) e a
lateral (S1). O 3D do poste foi um pedido à parte. Já estão na landing. Depois o cliente tirou a lateral e o botão de
pausar, e pediu uma landing mais curta com o bot do Telegram em segundo.

- [como-criei-as-animacoes.md](como-criei-as-animacoes.md): como a ideia nasceu e como cada animação foi feita, com
  um texto pronto para colar em outro chat que cria animações de landing.

Nada aqui é importado pelo app nem testado.
