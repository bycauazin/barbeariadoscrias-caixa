# pages/landing

Peças da landing ([../LandingPage.tsx](../LandingPage.tsx)). Tudo gira em torno de uma ideia: uma tesoura cortando
um pontilhado. As animações foram escolhidas pelo cliente na vitrine
[docs/prototipos/animacoes-landing.html](../../../../docs/prototipos/animacoes-landing.html): C2, E2, T3, R3 e B1,
mais a tesoura entre as seções. Como a ideia nasceu e como cada uma foi feita:
[docs/prototipos/como-criei-as-animacoes.md](../../../../docs/prototipos/como-criei-as-animacoes.md).

- [chat.tsx](chat.tsx): o bot do Telegram num celular; abre no meio de uma conversa e novas mensagens vão chegando
  sem fim enquanto o celular aparece: as do barbeiro são digitadas letra a letra no campo e enviadas; o bot responde
  na hora (o Salvar apertado, uma conta da barbearia). Avisa a seção qual passo está na tela (Escreva, Confira,
  Salve) para destacar o item ao lado. Visual de aparelho (estilos `.tg-*` em landing.css): moldura com botões
  laterais, ilha e barra de status, fundo pontilhado, balões arredondados com horário, rascunho "Confere?" com os
  botões abaixo (como o teclado de botões do Telegram), campo em pílula e botão de enviar que fica vermelho ao digitar.
- [reports.tsx](reports.tsx): a tela Relatórios em HTML (blocos, faturamento por dia, horários cheios, clientes
  sumidos); ao aparecer, os números contam, as barras crescem e os horários acendem, uma vez.
- [rail.tsx](rail.tsx): a barra de seções à direita (computador, onde cabe): um ícone por seção, o marcador desliza
  até a atual, o nome aparece ao chegar em cada seção e ao passar o mouse, e a listra embaixo mostra quanto já foi lido.
- [mocks.tsx](mocks.tsx): pedaços do app em HTML (serviços, pagamento, salvar, desfazer), com a tabela de preços real.
- [Pole3D.tsx](Pole3D.tsx): o poste de barbeiro em 3D (three.js), carregado só pela landing (`lazy`). Se o
  WebGL não abrir, entra o poste desenhado. Fica fora do cache do PWA (`globIgnores` no
  [vite.config.ts](../../../vite.config.ts)).
- [motion.tsx](motion.tsx): `IntroCut` (E2, a cada carga do site, inclusive ao recarregar; voltar de outra tela do app não repete; um toque
  pula; abre sempre no topo), `CutRun` (a tesoura cruza a linha
  no topo de uma seção e solta fios de cabelo; da 3ª seção em diante, porque na 2ª passa o poste), `ScissorsCursor` (C2), `CutHeading` (R3) e `SideClipper` (máquina sem fio na margem esquerda).
  A [imagem WebP](barber-clipper.webp) tem fundo transparente e aparece com cerca de 57 px de altura. A lâmina oscila de um lado para o outro conforme a rolagem avança. O corte vermelho termina no pino
  da tesoura, não na ponta (`--back` em landing.css): com as lâminas abertas, a linha entre elas ainda está inteira.
- [cut.ts](cut.ts): geometria da tesoura (`setOpen`, `TIP`), `shouldPlayIntro`/`markIntroPlayed` e `useCutNavigate` (T3: uma cópia
  da página partida ao meio por cima da próxima).
- [scissors.tsx](scissors.tsx): o desenho da tesoura (SVG). [landing.css](landing.css): todos os estilos e
  animações (B1 é a classe `.pole-btn`).

## Celular e computador

| | Computador (mouse) | Celular (toque) |
|---|---|---|
| Cursor | Tesoura: a ponta é o cursor, abre sobre botões, fecha no clique | Uma tesourinha fecha onde o dedo toca (só num toque de verdade, não ao rolar) |
| Botões (B1) | Faixa do poste ao passar o mouse | Faixa do poste ao apertar |
| Poste 3D | Inclina para o mouse; a rolagem acelera as listras | Arrastar o dedo gira (uma mãozinha "gire" avisa até o primeiro toque); a rolagem acelera as listras |
| Poste ao rolar | Voa num arco, inclinado, encolhe e para colado no fim do título do Telegram (`#pole-dock` dá a altura; o fim do texto, medido na hora, dá o lado); `usePoleDock` em LandingPage. O voo tem tempo próprio (0,9 s, como o notebook do bycauazin.com.br): a rolagem só dispara (o meio do poste sobe além de 30% da tela, ainda à vista; volta quando desce de 40%) e ele vai sozinho, suave, seja qual for a velocidade da rolagem. Parado, rola junto com a página | igual |
| Margem esquerda | A máquina sem fio desce acompanhando a rolagem, com a lâmina inclinando para os lados e a linha vermelha marcando o trecho cortado | Não aparece |
| Barra de seções | À direita, onde cabe | Não aparece (a página usa a largura toda) |
| Títulos (R3) | Todos, inclusive os que já estão na tela ao abrir | iguais |
| Entrada, corte de página, tesoura entre seções, conversa do bot | iguais | iguais |

## Peso do 3D

- O three.js vem num pedaço à parte (~136 KB gzip), baixado só na landing e fora do precache do PWA.
- Desenha só quando o poste aparece na tela e a aba está visível; parado, não gasta nada.
- Resolução limitada (1,5 no computador, 1,25 no celular), sem antialias em telas de alta densidade, no máximo 60
  quadros por segundo (também em telas de 120/144 Hz) e ~30 no celular.
- O cursor tesoura só roda quadros enquanto o mouse ou as lâminas se mexem, e o cabeçalho não usa desfoque.
- Sem `preserveDrawingBuffer`: para o corte de página copiar o poste, `useCutNavigate` dispara o evento
  `crias:snapshot` e o poste desenha um quadro na hora.

O fundo tem um grão de papel bem leve (`.grain` e `.grain-light` em landing.css, um ladrilho de ruído em SVG).

Com "reduzir movimento" ligado, nada se mexe: sem entrada, sem cursor, títulos e linhas inteiros, poste parado.

## Testes

Não há teste automático das animações. Para conferir, use `npm run dev` e veja nos dois tamanhos. No Playwright
sem placa de vídeo, o 3D roda em software e atrasa os tempos; para medir a entrada e o corte, use
`--disable-webgl` (entra o poste desenhado). O E2E em [e2e/](../../../../e2e/README.md) espera a entrada terminar
antes de clicar.
