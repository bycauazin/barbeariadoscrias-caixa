# Como criei as animações da landing (e como pedir isso a outro chat)

Este texto explica de onde veio a ideia das animações da landing dos Crias e como cada uma foi feita. No fim há um
texto pronto para colar em outro chat que esteja criando animações fracas para outra landing.

## 1. A ideia: um gesto do ofício, repetido em tudo

As animações fracas costumam ser genéricas: fade-in, slide-up, partículas e brilho. Servem para qualquer site e
por isso não dizem nada. Aqui o caminho foi outro.

1. **Achar o objeto e o gesto do negócio.** Barbearia tem tesoura, e a tesoura corta. Ela também tem o poste
   listrado girando na porta, que todo mundo reconhece de longe. Do outro lado, o produto é um caixa, e caixa
   lembra recibo, picotado e "recorte aqui". Juntando os dois: **uma tesoura cortando um pontilhado**.
2. **Usar esse gesto em todos os pontos de movimento**, em vez de uma animação diferente em cada lugar:

| Momento | Animação | O que ela faz |
|---|---|---|
| Entrada (E2) | A tela é cortada ao meio | A tesoura atravessa a tela pelo pontilhado e as duas metades se abrem mostrando o site |
| Cursor (C2) | O cursor é a tesoura | A ponta da lâmina é o ponteiro; ela abre sobre botões e fecha no clique |
| Rolagem | Corte entre seções | Ao chegar numa seção, a tesoura cruza a linha do topo e solta fiapos de cabelo |
| Troca de página (T3) | A página é cortada | A página atual parte ao meio e as metades se afastam, revelando a próxima |
| Títulos (R3) | Corte e emenda | O título entra em duas metades (cima e baixo) que se encontram |
| Bot do Telegram | Celular com a conversa chegando | Abre no meio de uma conversa; a mensagem do barbeiro é digitada letra a letra no campo (ritmo irregular, como gente) e enviada, e o bot responde na hora, com o botão Salvar apertado; o passo da lista ao lado acende junto |
| Rolagem do topo | O poste vem junto | Ao rolar, o poste 3D desce com a tela, encolhe e para ao lado do título da segunda seção |
| Margem esquerda | Máquina descendo | No computador, um pontilhado na margem esquerda; uma máquina de cortar cabelo fica na altura de quanto já foi lido e vibra enquanto a página rola (tesoura demais cansava: varie o objeto, mantenha o tema) |
| Navegação | Barra de seções à direita | Um ícone por seção; o marcador desliza até a atual e o nome dela aparece por um instante ao chegar (só no computador) |
| Relatórios | O painel se monta | Os números contam, as barras crescem e os horários cheios acendem quando o painel aparece |
| Botões (B1) | Listra do poste | As listras do poste correm dentro do botão ao passar o mouse ou apertar |
| Topo | Poste 3D | O poste de barbeiro de verdade, em 3D, girando |

3. **Tudo animado desde a primeira tela.** Cada título entra com o mesmo efeito, inclusive os que já estão na tela
   quando a página abre. Se só a terceira seção em diante se mexe, o topo parece morto.
4. **Um protagonista, o resto quieto.** Só o 3D e a entrada são chamativos. O resto é pequeno, rápido (menos de
   1 s) e acontece uma vez. Sem loop infinito chamando atenção, sem botão de pausar.
5. **Escolher vendo.** Antes de mexer no site, fiz uma vitrine em HTML puro
   ([animacoes-landing.html](animacoes-landing.html)) com 3 ou 4 variações de cada tipo, cada uma com um código
   (C1, C2, E1…). O cliente escolheu pelos códigos. É muito mais rápido que descrever em texto.

## 2. Celular e computador

No celular não existe mouse parado em cima de nada, então cada efeito de "hover" precisa de um equivalente de toque:

- Cursor tesoura → uma tesourinha que fecha onde o dedo toca.
- Botão com listra ao passar o mouse → listra ao apertar.
- Poste que inclina seguindo o mouse → poste que gira arrastando o dedo, com uma mãozinha "gire" indo de um lado
  para o outro até o primeiro toque (sem dica, ninguém descobre que dá para girar).
- Entrada, corte de página, títulos e corte entre seções funcionam iguais nos dois.

Em todos: `prefers-reduced-motion` desliga tudo (títulos inteiros, poste parado, sem entrada).

## 3. As técnicas

### O poste 3D (three.js)

- **Peças:** um cilindro com a textura das listras (o miolo), um cilindro de vidro quase transparente por fora
  (`opacity` 0.16) e tampas cromadas (esfera, cilindro, toro com `metalness` 1).
- **Listras a 45° sem emenda:** a textura é um canvas 2D com faixas diagonais que se repetem perfeitamente.
  Para manter 45° no cilindro, o número de repetições na altura depende da volta:
  `repeat = (voltas, voltas * altura / (2π * raio))`. A animação é só `texture.offset.y -= dt * velocidade`: as
  listras "sobem" como no poste real, sem girar a geometria.
- **Brilho de estúdio sem luz nenhuma:** `RoomEnvironment` + `PMREMGenerator` viram o `scene.environment`. O cromo e o
  vidro refletem um "estúdio" falso. `NeutralToneMapping` deixa o vermelho e o azul fiéis às cores da marca (com
  ACES o vermelho desbota).
- **Interação:** o mouse inclina o poste; o dedo arrastando gira; rolar a página acelera as listras (`scrollBoost`,
  que decai sozinho); depois da entrada, o poste desce até o lugar.
- **Leveza (para não pesar):**
  - three.js num arquivo à parte, carregado com `lazy()` só na landing e fora do cache do PWA;
  - enquanto carrega, ou se o WebGL falhar, aparece um poste desenhado em SVG;
  - `IntersectionObserver` + `visibilitychange`: só desenha quando o poste está na tela e a aba está aberta;
  - `devicePixelRatio` limitado (1,75 no computador, 1,25 no celular) e sem antialias em telas de alta densidade;
  - no celular, no máximo cerca de 30 quadros por segundo;
  - geometria modesta (48 segmentos) e `MeshStandardMaterial` em vez de `MeshPhysicalMaterial`.

### A tesoura (SVG)

- Duas peças iguais espelhadas (lâmina + argola), girando em torno do mesmo pino.
- O truque para girar em volta do pino: `transform-box: view-box; transform-origin: 0 0;` e
  `transform: translate(60px,30px) rotate(Xdeg) translate(-60px,-30px)` (60,30 é o pino). Abrir e fechar é só
  mudar o ângulo das duas peças em sentidos opostos.
- A ponta da lâmina tem coordenada conhecida (`TIP`), então dá para colocar a ponta exatamente no cursor.
- O corte (linha vermelha) termina no pino, não na ponta: quando as lâminas abrem, a linha entre elas ainda está
  inteira, como numa tesoura de verdade. A linha é uma faixa da largura toda, parada fora da tela à esquerda e
  deslizada junto com a tesoura, menos a distância da ponta ao pino.

### O corte entre seções

- Uma linha pontilhada no topo da seção. Ao entrar na tela (`IntersectionObserver`), a tesoura anda da esquerda para a
  direita com animação CSS; atrás dela, a linha vira corte (o pontilhado cresce com a mesma duração).
- Os fiapos de cabelo são 20 tracinhos com posição, giro e queda "aleatórios", mas **determinísticos**
  (um hash com seno: `rnd(i, n)`), o que evita diferenças entre renders. Cada fiapo começa no momento em que a
  tesoura passa por ele: `animation-delay: calc(var(--x) * var(--roll))`. É tudo CSS com variáveis, sem
  JavaScript por quadro.

### O corte de página (T3)

- Ao clicar num link: clona o conteúdo da página duas vezes; cada cópia mostra uma metade com
  `clip-path: inset(0 0 50% 0)` e `inset(50% 0 0 0)`. As cópias ficam por cima, fixas.
- Já navega para a próxima página por baixo. A tesoura corta a linha do meio e as metades se afastam (uma sobe e outra
  desce) e somem.
- Detalhes que importam: canvas não é clonado com o desenho, então o poste vira imagem (`toDataURL`) antes. As animações
  dentro da cópia são desligadas, para não tocarem de novo.

### Os títulos (R3)

- O título é desenhado duas vezes, empilhado no mesmo lugar (`grid-area: 1 / 1`): uma cópia mostra a metade de cima e
  a outra a de baixo (`clip-path`). Elas entram vindas de lados opostos e se encontram numa linha vermelha (a
  "costura"), como um papel cortado e emendado. Um atributo `data-state` (rest, armed, in) troca o estado quando o
  título aparece; o resto é CSS.

### Os botões (B1)

- Uma faixa fina (5 px) no pé do botão, feita com `repeating-linear-gradient` diagonal nas cores do poste e escondida
  abaixo da borda. No `:hover` (só em `@media (hover: hover)`) ou no `:active` (celular), ela sobe e corre
  animando `background-position`.

## 4. Texto para colar no outro chat

> Quero animações para a landing de **[NOME DO NEGÓCIO]**, que faz **[O QUE FAZ]** para **[QUEM]**. Hoje as
> animações estão genéricas (fade, slide, partículas). Siga este método:
>
> 1. Antes de animar, liste 5 objetos e gestos físicos do ofício desse negócio (o que se pega na mão, o que se
>    ouve, o que se vê na porta) e 3 do produto em si. Escolha **um gesto central** que una os dois e me explique por
>    quê. Exemplo de referência: numa barbearia com app de caixa, o gesto foi "tesoura cortando um pontilhado",
>    mais o poste listrado em 3D.
> 2. Use esse mesmo gesto em todos os momentos: entrada da página, cursor (computador), toque (celular), divisória
>    entre seções ao rolar, troca de página, entrada dos títulos e botões. Nada de animação que serviria para
>    qualquer site.
> 3. Antes de mexer no site, faça um arquivo HTML único (vitrine) com 3 ou 4 variações de cada um desses momentos,
>    cada uma com um código (C1, C2, E1…) e rodando em loop para eu escolher.
> 4. Regras: um protagonista (no máximo uma peça grande, 3D ou ilustração), o resto curto (menos de 1 s) e uma vez
>    só; sem botão de pausar; mobile first, com equivalente de toque para cada efeito de mouse; respeitar
>    `prefers-reduced-motion`; animar só `transform`, `opacity` e `clip-path`; nada rodando fora da tela.
> 5. Se usar 3D: carregamento preguiçoso, fallback desenhado, pausar fora da tela, resolução limitada no celular,
>    no máximo 30 quadros por segundo no celular, sem sombras em tempo real e materiais simples.
> 6. Depois que eu escolher, implemente e confira no navegador em 390 px e 1440 px, tema claro e escuro.
