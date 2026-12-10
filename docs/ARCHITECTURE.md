# Barbearia dos Crias — Arquitetura e regras de negócio

Documento vivo. Registra as decisões que valem para todas as etapas. O escopo completo e as etapas estão em
[`../PROMPT.md`](../PROMPT.md); as decisões, uma por entrada, em [`../.agents/DECISIONS.md`](../.agents/DECISIONS.md).

## Visão geral

```
barbeariadoscrias-caixa/
├── caixa-back/    API REST — Node.js 24, Express 5, Prisma 7, PostgreSQL
├── caixa-front/   Interface — React 19, Vite, React Router 7, Tailwind CSS 4
├── api/           o mesmo Express como função da Vercel (/api/*)
└── docs/          este documento
```

- Nasceu da fundação do Cacau (`../finance-app`): mesma estrutura, segurança, Histórico e convenções. Tudo o que era
  finança pessoal saiu (contas, cartões, faturas, empréstimos, dívidas, livro-razão, desejos, metas). O Telegram
  volta na etapa 3, com um bot próprio.
- Tudo em **TypeScript** (`strict`, ES Modules). **Toda regra e todo cálculo ficam no backend** (`utils/` puros e testados).
  O front formata e envia.
- Desenvolvimento: Vite na porta **5175** encaminha `/api` para o Express na **3335** (o Cacau usa 5173/3333 e o
  Routine 5174/3334, para os três rodarem juntos). Front e API têm a mesma origem: o cookie de sessão funciona sem CORS.
- Produção: projeto próprio na Vercel (site estático + `/api` como função), banco próprio no Neon, `AUTH_SECRET` próprio.

## Linguagem: TypeScript (decisão de 2026-12-04)

Todo o projeto (API, testes, scripts e interface) passa para TypeScript em modo `strict` com
`noUncheckedIndexedAccess`, de uma vez, antes das etapas 3 a 6. Os tipos vêm das fontes: o Prisma gera os das
tabelas e os forms do Zod dão os das entradas (`z.infer`); `req.scope` e `req.validated` entram no Express por
declaration merging; o `ScopedDao` recusa consulta sem escopo também nos tipos. `any` só com o motivo escrito.
Conversão feita em 2026-12-04, sem mudar comportamento.

**Como roda.** Local, testes e scripts: o Node 24 executa os `.ts` direto (type stripping), sem build. Na Vercel: o
`buildCommand` roda `tsc -p tsconfig.build.json` no `caixa-back`, que gera `caixa-back/dist` (JS, imports `.ts`
trocados para `.js`), e `api/index.ts` importa `dist/src/app.js`. Só o type stripping não bastou: o builder da
Vercel (`@vercel/node`) compila cada `.ts` para `.js` mas mantém os imports apontando para `.ts`, e a função
quebra com `ERR_MODULE_NOT_FOUND` (testado com o próprio builder: com `dist/`, `/api/health` responde 200).

**Tipos compartilhados.** O front importa só tipos do back (`import type` pelo alias `@api/*`, em
`caixa-front/src/types/api.ts`): a resposta de cada rota é o retorno do service que a produz (datas viram
string). `verbatimModuleSyntax` faz um import de valor por engano quebrar o build, em vez de levar código do
servidor para o navegador.

## Backend (`caixa-back`)

Camadas no padrão do Desk-API (cada pasta tem um README com o seu contrato):

```
src/
  routes/       URL → requireAuth → requireShopMember → Form.validate → Controller
  forms/        validação (req.validated); falha → 422 com mensagem por campo
  controllers/  handlers finos: { meta: { success: true }, data }
  services/     regras de negócio, transações, e-mails
  daos/         todo acesso ao banco, sempre com o escopo da sessão (ScopedDao)
  middlewares/  sessão, barbearia (requireShopMember), CSRF, no-store, limite, Histórico, erros
  utils/        puros: dinheiro e datas
  shared/       erros, constantes, captura do Histórico
```

Resposta da API: `{ meta: { success: true, ...meta }, data }` em sucesso e `{ meta: { success: false }, code, message, fields? }` em erro.

## Modelo de acesso (o ponto mais importante)

Um sócio ver o dinheiro do outro é o pior bug possível deste produto. Tudo abaixo existe para isso não acontecer,
em três camadas: o banco recusa, o código filtra e os testes provam.

### Barbearias e sócios

| Tabela | Para quê | Pontos importantes |
|---|---|---|
| `shops` | a barbearia, o "inquilino" | nome e cidade (2 a 80 caracteres, CHECK), fuso (padrão `America/Sao_Paulo`). Sem dono. |
| `shop_members` | os sócios | `joined_at`, `left_at`. **Índice único parcial `(user_id) WHERE left_at IS NULL`**: um usuário tem no máximo uma barbearia ativa (decisão do usuário). Quem sai pode entrar em outra. |
| `shop_invites` | "convidar sócio" | `id` = HMAC do token (chave própria, `inviteDigest`); 7 dias; uso único; um convite aberto por barbearia (gerar outro cancela o anterior). |
| `users` | contas | `role` `ADMIN` = admin da plataforma; `pending_shop_name/city` guardam a barbearia pedida no cadastro até a aprovação. |

- Todos os sócios têm **os mesmos direitos**. Ninguém remove o outro. Sair da barbearia (etapa 4) exige o saldo
  entre sócios zerado. No máximo **5 sócios** por barbearia (`SHOP_MAX_MEMBERS`); as entradas são contadas com a
  linha da barbearia travada (`SELECT … FOR UPDATE`), uma de cada vez.
- O **admin da plataforma** aprova barbearias novas e vê barbearias e usuários (nomes, e-mails, cidades), **nunca valores**.

### Como alguém entra

- **Barbearia nova**: o cadastro pede nome e cidade da barbearia. Depois de confirmar o e-mail, a conta espera o
  admin (que recebe o nome da barbearia no e-mail). **Aprovar cria a barbearia** com a pessoa como primeiro sócio.
- **Convite**: o link `/convite#token=…` (token depois do `#`, fora de logs e do Referer) mostra o nome da barbearia.
  - Sem conta: o cadastro leva o token (no estado do roteador, nunca no endereço), **não passa por aprovação** e
    **reserva** o convite. A pessoa vira sócia **quando confirma o e-mail** (um endereço que ninguém confirma nunca
    aparece como sócio). Os outros sócios recebem um e-mail.
  - Com conta e sem barbearia: "Entrar na barbearia" (`POST /shop/join`).
  - Quem já tem barbearia: recusado (409), e o convite não é gasto.
- **Link de cadastro** (do admin da plataforma, Configurações → Admin): `/cadastro#token=…`, uma pessoa, uma vez,
  7 dias (`signup_invites`, só o HMAC no banco; o link aparece uma vez). Abre o cadastro de barbearia nova **sem
  aprovação** e reserva o link; a barbearia é criada **quando o e-mail é confirmado** e começa vazia. O admin pode
  cancelar um link aberto. Os preços de cada barbearia são só dela: o admin não vê nem muda preço pela tela, e nenhuma
  tabela é copiada de uma barbearia para outra. Para já entregar os serviços prontos, o operador roda no computador dele
  `npm run shop:services:prod -- email@da.pessoa servicos.csv` (`scripts/load-services.ts`): acha a barbearia atual
  daquela pessoa, mostra o que muda e pergunta antes de gravar.
- Com `SIGNUP_ENABLED=false`, só o convite de sócio e o link de cadastro funcionam; o cadastro aberto responde 403.
- Convite desconhecido, usado ou vencido: a mesma resposta (`INVALID_INVITE`). Abrir convites tem limite por IP.
- `npm run user:create` cria contas já liberadas e **sem barbearia** (o admin da plataforma não precisa de uma).

### Três níveis de dado

| Nível | O que é | Quem vê | Quem altera | No banco |
|---|---|---|---|---|
| **Individual** | atendimentos, clientes, totais, relatórios, lucro | só o próprio barbeiro | só ele | `shop_id` **e** `user_id`, único `(id, shop_id, user_id)`, filhas com FK `(pai_id, shop_id, user_id)` |
| **Barbearia** | lista de serviços e preços, dados da barbearia | os sócios | qualquer sócio (histórico da barbearia) | `shop_id`, único `(id, shop_id)`, filhas com FK `(pai_id, shop_id)` |
| **Compartilhado** | despesas, contas fixas, acertos, saldo entre sócios | os sócios | só quem lançou | igual ao nível barbearia + autor |

### Como o código garante

1. **A barbearia vem só da sessão.** `requireShopMember` (`middlewares/shop.ts`) busca o vínculo ativo do usuário
   logado e monta `req.scope = { userId, shopId, timezone }`. Como cada usuário tem uma barbearia só, **nenhuma rota
   recebe id de barbearia** (`/shop`, `/shop/invite`, nunca `/shops/:id`). O `user_id` também nunca vem do corpo, da
   URL ou do bot.
2. **DAOs fechados por padrão** (`daos/ScopedDao.ts`): `IndividualDao` exige `{ shopId, userId }` e `ShopDataDao`
   exige `shopId`, e os dois colocam o escopo no próprio WHERE (por cima do que o chamador mandar). Escopo faltando
   lança `MissingScopeError` em vez de consultar sem filtro. `BaseController.scope(req)` lança se a rota esqueceu o
   middleware.
3. **Registro de outro sócio ou de outra barbearia = 404.** Usuário sem barbearia recebe `403 NO_SHOP` nas rotas de
   sócio (o app mostra "peça o link de convite").
4. **Nada soma ou compara números de sócios diferentes**: nenhum endpoint, relatório, exportação, resposta do bot,
   demo ou mensagem de erro. Nada de ranking nem "a barbearia faturou X". As rotas de sócios devolvem só nome e data
   de entrada.
5. **Testes que vigiam isso** (`caixa-back/__tests__/integration/`):
   - `route-access.ts` dá um nível a cada rota (`public`, `auth`, `admin`, `shop`, `individual`); `routes.test.ts`
     percorre o roteador de verdade e falha se uma rota não tiver nível, se faltar o middleware do nível, ou se uma
     rota `shop`/`individual` não tiver caso em `isolation-cases.ts`.
   - `isolation.test.ts` roda cada caso na fixture `twoPartnersAndStranger()` (A e B sócios da barbearia 1, C sozinho
     na barbearia 2, D sem barbearia) e testa as regras do banco (segunda barbearia ativa é recusada).
   - Histórico, exportação LGPD e demonstração têm testes próprios de isolamento. O bot ganha os dele na etapa 3.

## Histórico e desfazer

- Mesmo mecanismo do Cacau: durante uma requisição que altera dados, cada escrita feita por um DAO guarda a linha
  antes e depois (`shared/history.ts`, `AsyncLocalStorage`); no fim, vira um `history_action` com um resumo em
  português. Desfazer reverte a ação inteira numa transação.
- **Dois escopos, nunca misturados numa ação** (`TRACKED_MODELS` mapeia cada tabela ao seu escopo; misturar lança
  `MixedHistoryScopeError` antes de gravar e a requisição falha):
  - `INDIVIDUAL`: atendimentos e clientes. Só o dono vê (`GET /history?scope=me`) e desfaz; outro sócio recebe 404.
  - `SHOP`: dados da barbearia, serviços, despesas, contas fixas, acertos. Os sócios veem (`?scope=shop`, com o nome do
    autor); **só o autor desfaz** (403 para o outro). "Desfazer tudo a partir daqui" só desfaz ações do próprio autor.
- Ao gravar, cada linha precisa ser da barbearia da sessão (e, se individual, do próprio usuário); senão a gravação falha.
- Uma ação posterior, ainda valendo, que mexeu nas mesmas linhas bloqueia o desfazer, mesmo sendo do outro sócio, e
  a mensagem diz quem foi.
- `history_actions.user_id` vira nulo quando a conta do autor é excluída (o mural da barbearia guarda `author_name`).
  Uma ação individual sem dono é recusada pelo banco (CHECK): excluir a conta apaga o histórico individual antes.
- Login, senha, sessões, convites e 2FA nunca entram no Histórico; vão para `audit_logs` (com `shop_id` quando é
  evento da barbearia).

## Dinheiro e datas

- Valores em **centavos inteiros** (`*_cents`). Nunca `float`.
- **Datas civis** são `date` no banco e `"YYYY-MM-DD"` na API; **instantes** são `timestamptz`; "hoje" é calculado no
  fuso da barbearia (`shops.timezone`, padrão `America/Sao_Paulo`).

## Autenticação e segurança

Herdadas do Cacau sem mudança de regra:

- **Sessões no banco** (token aleatório de 256 bits no cookie, banco guarda só o HMAC-SHA256). Cookie `HttpOnly`,
  `SameSite=Lax`, `Secure` + prefixo `__Host-` em produção (`__Host-caixa_session`). 30 dias sem uso, no máximo 90
  dias desde o login. Aparelhos conectados com "encerrar".
- Senhas com **Argon2id** (19 MiB, t=2, p=1) e *pepper* derivado do `AUTH_SECRET`. As chaves derivadas usam rótulos
  `caixa:*`, então nada do Cacau ou do Routine serve aqui.
- **2FA (TOTP)** opcional, chave cifrada com AES-256-GCM, 10 códigos de recuperação (só HMAC), ticket de 10 minutos.
- **Rate limits** de login, de e-mails, de cadastro, de convites e geral (120/min por IP), contados no banco.
- **CSRF** por `Origin` = `APP_ORIGIN` e corpo JSON. Helmet, `Cache-Control: no-store`, corpo até 100 kB, logs sem
  corpo de requisição.
- Respostas de cadastro e "esqueci a senha" iguais exista o e-mail ou não; e-mails saem em segundo plano.
- **LGPD**: "Baixar meus dados" exporta só o que é do usuário (conta, vínculos com o nome da barbearia, as próprias
  ações do Histórico, auditoria), nunca dados de outro sócio. "Excluir conta" apaga o histórico individual e a
  conta; se era o último sócio, a barbearia vai junto. (Etapa 4: recusar com saldo entre sócios diferente de zero.)
- **Demonstração**: `POST /auth/demo` cria, para cada visitante, uma barbearia fictícia ("Barbearia do Bairro") com
  dois sócios fictícios (Rafael Lima e Diego Souza); o visitante entra como Rafael e só vê o que Rafael veria. Some ao
  sair ou em 24 horas; no máximo 30 ao mesmo tempo e 6 por IP por hora. Apagar uma demo nunca toca uma barbearia
  com sócio real (`deleteDemoShop` recusa, e a limpeza segue com as outras). A demo não gera convite (`blockDemo`) e um
  convite criado por conta de demo é inválido: cadastro por convite não passa pela aprovação do admin.
- **Convite vira sociedade uma vez só**: na primeira confirmação de e-mail, e só para quem nunca foi sócio de nenhuma
  barbearia. Quem sai não volta com um convite antigo.

## Identidade visual

Tokens em `caixa-front/src/index.css`, expostos ao Tailwind 4 por `@theme inline`. Nenhum hex solto em componente
(exceção: QR code, preto no branco). Página de comparação mostrada ao usuário antes de aplicar.

| Papel | Claro | Escuro | Uso |
|---|---|---|---|
| Base (60%) | osso `#F6F2EA` | grafite `#161514` (superfície `#201F1D`) | fundos |
| Estrutura (30%) | grafite `#1C1B19` | osso `#F6F2EA` | texto, linhas, ícones |
| Destaque (10%) | vermelho poste `#B3261E` | `#D0423A` | botão principal, estado ativo; texto branco nos dois temas |
| Vermelho como texto | `#B3261E` | `#F06A62` | links, aba ativa |
| Compartilhado | azul poste `#1F4E79` | fundo `#1F4E79`, texto `#8DB8E3` | só contas da barbearia e mural |
| Dinheiro | `--pos` `#1E6B3A`, `--neg` `#8A5A00` | `#5BC98A`, `#F2B84B` | te devem/quitado e você deve; nunca o vermelho |

- Ajustes de contraste (AA) em relação ao PROMPT: o botão escuro `#E5534B` com texto branco dava 3,7:1 e virou
  `#D0423A` (4,6:1); o azul `#1F4E79` como texto no grafite dava 2,1:1 e virou `#8DB8E3`; bordas de campo com 3:1
  (`--field`).
- Vermelho e verde têm a mesma luminosidade: dívida e quitado sempre vêm escritos, nunca só pela cor.
- Fontes: **Inter** no corpo; **Barlow Condensed** em títulos e números grandes (`.display`, `.brand-word`).
- Marca: o poste de barbeiro (`Brand.tsx`, `public/logo.svg`), também na tela de carregamento, com as listras girando.
- Alvos de toque de 48 px ou mais (campos `h-12`, botões `md` = 48 px, `lg` = 56 px), foco visível em tudo,
  `prefers-reduced-motion` respeitado.

## Serviços e atendimentos (etapa 2)

- **Serviços** (`services`, nível barbearia): nome único por barbearia sem diferenciar maiúsculas, preço > 0, ícone de
  uma lista fixa (`SERVICE_ICONS`), ativo, ordem. Mudanças vão para o Histórico da barbearia com o autor ("Mudou o
  preço do “Platinado” de R$ 120,00 para R$ 140,00"). Serviço já usado não se apaga: `DELETE` o desativa.
- **Atendimentos** (`appointments` + `appointment_items`, individuais, FKs compostas com `shop_id` e `user_id`): data
  civil e hora `HH:MM` no fuso da barbearia (padrão: agora), forma de pagamento (Pix, dinheiro, débito, crédito),
  cliente e observação opcionais. Cada item guarda o nome e o preço cobrado, então mudar a lista não muda o passado.
  O total é a soma dos itens, calculado no back (`utils/appointmentUtils.ts`). Data no futuro é recusada.
- Editar troca os itens (apaga e recria) e excluir apaga os itens antes do atendimento: o Histórico guarda cada
  linha e o "Desfazer" devolve o atendimento inteiro. No app, o cliente é selecionado pelo ID do cadastro.
- **Fechamento do dia**: total, contagem e cada forma de pagamento (todas listadas, zero quando não usada).
- "Mais usados primeiro" conta só os itens do próprio barbeiro nos últimos 90 dias.
- A demonstração ganha uma lista fictícia de serviços (`DEMO_SERVICES`) e três semanas de atendimentos para cada sócio fictício (`demoData.ts`).
- A tabela de preços real da Barbearia dos Crias (vigente desde 01/12/2026) fica em `shared/servicePresets.ts` e
  entra pelo script `npm run shop:crias`.

### Corrigir o que foi lançado errado (2026-12-05)

- **Pagamento dividido**: até duas formas. `payment_method` é a forma principal e `split_method` + `split_cents` a
  segunda parte (menor que o total, outra forma; CHECKs no banco). O fechamento do dia e os relatórios somam cada parte
  na sua forma (`paymentParts` em `utils/appointmentUtils.ts`).
- **Cortesia**: `courtesy: true` zera os preços; o atendimento fica com total 0 e sem forma de pagamento (CHECK
  `total = 0 ⇔ payment_method nulo`). Conta como atendimento (`courtesyCount`), fica fora do ticket médio.
- **Parece repetido**: lançar de novo, em até 3 minutos, o mesmo atendimento (serviços, preços, pagamento, cliente e
  hora iguais, mesmo dia) responde 409 `DUPLICATE`; a tela pergunta e reenvia com `allowDuplicate`. O bot já pede
  "Salvar" e manda `allowDuplicate`.
- O atendimento traz `createdAt`, `updatedAt` e `edited`; a tela mostra "editado" e avisa quando a edição muda o dia.
- **Clientes**: cadastrar (`POST /clients`) pela tela Clientes ou pelo seletor de atendimentos e fiados. Nome completo
  ou apelido pode se repetir. O PostgreSQL gera um número único, inclusive para os cadastros existentes na migração.
  Renomear (`PATCH /clients/:id`) mantém o código. Juntar (`POST /clients/:id/merge`) transfere atendimentos e fiados para
  o cadastro escolhido, numa ação do Histórico. Chamadas antigas com `clientName` continuam aceitas quando o nome é inequívoco.
- **Distinguir clientes** (migração `client_contact`): cada cliente tem **Como lembrar** (`note`, obrigatório no
  cadastro e na edição, até 80 letras: "da rua 10", "irmão do Ian", "o gordo"; os cadastrados antes podem estar sem) e **WhatsApp** (`phone`, só dígitos com o código do país, `utils/phoneUtils.ts`; número
  com DDD ganha o 55, opcional). Regras no `ClientService`: dois clientes com o mesmo nome precisam de "Como lembrar"
  diferentes, e um WhatsApp é de um cliente só (do mesmo barbeiro). O app mostra "Nome · como lembrar" em
  toda parte, busca por nome, como lembrar, código ou final do WhatsApp, e o botão do WhatsApp abre `wa.me`. Juntar
  clientes leva o WhatsApp e o "Como lembrar" quando o que fica não tem.

### Livro da Pimenta: fiado (2026-12-07)

O caderninho do barbeiro com quem ficou devendo (o nome vem do caderno com uma pimenta na capa). **Individual**: só
o barbeiro que anotou vê o seu livro (escopo `shop_id` + `user_id`, como os atendimentos).

- **Atendimento pago em parte ou não pago**: `appointments.owed_cents` é a parte que ficou devendo (0 = pagou tudo).
  Pago na hora = total − fiado; a forma de pagamento (e a divisão, `split_cents` < pago) vale só para o pago. Nada pago
  (cortesia ou fiado inteiro) = sem forma. Cortesia agora é "total 0" (`isCourtesy`), não "sem forma". Fiado exige
  cliente. CHECKs: `0 ≤ owed ≤ total`, `owed > 0 ⇒ client_id`, `(total − owed = 0) ⇔ payment_method nulo`.
- **Anotar fiado** (`tab_entries`): dívida escrita direto no livro, sem atendimento (fiado antigo, produto, empréstimo).
- **Recebi** (`tab_payments`): o cliente pagou (parte d)o que deve, com forma, dia e hora. **O dinheiro entra no
  fechamento do dia em que foi pago**, não no dia do corte (decisão do usuário): o fechamento do dia
  (`dayClosing`) soma o pago na hora + o recebido do livro; `servicesCents` é o valor dos serviços, `owedCents` o que
  ficou no fiado e `receivedCents` o que entrou do livro. Relatórios: o faturamento (`revenueCents`) continua sendo o
  valor dos serviços; "por forma de pagamento" é o dinheiro que entrou (com o recebido); `fiado` traz os dois números.
- **Saldo por cliente** = fiados dos atendimentos + anotações − recebidos (`utils/tabUtils.ts`), **nunca negativo**:
  "Recebi" não passa do que ele deve, e editar/apagar um fiado de quem já pagou responde 409 (apague antes o
  pagamento). Juntar clientes leva o livro junto. Tudo vai para o Histórico individual (Desfazer funciona).
- Rotas `/pimenta` (quem deve), `/pimenta/clients/:id` (página do cliente), `/pimenta/entries[/:id]`,
  `/pimenta/payments[/:id]`. Telas: `/pimenta` e o bloco no **Resumo** (`/resumo`: o dia, o mês, o livro e a posição
  do barbeiro nas contas da barbearia). No menu de baixo, Resumo entrou e Configurações ficou no menu da conta.
- Bot: mostra o fiado nas consultas e no fechamento; lançar fiado pelo bot ainda não existe.

## Bot do Telegram (etapa 3)

- Cada usuário liga o próprio chat em Configurações → Telegram com um link de uso único (`AuthToken`
  `TELEGRAM_LINK`, 15 minutos, só o HMAC no banco). Um chat é de um usuário (`telegram_links`, `chat_id` único);
  ligar de novo substitui o vínculo anterior. Grupos são recusados: o caixa de alguém não aparece numa conversa
  com outras pessoas. Conta sem aprovação, sem e-mail confirmado ou demo vencida não usa o bot.
- O webhook (`POST /api/telegram/webhook`, fora de `/api/v1`) só aceita quem manda o cabeçalho secreto
  `X-Telegram-Bot-Api-Secret-Token` (comparação em tempo constante); os outros recebem 404. A atualização é
  processada antes da resposta (na Vercel a função para depois de responder) e sempre respondida 200, e uma
  atualização repetida (mesmo `update_id`) é ignorada.
- O escopo vem do vínculo do chat → `ShopMemberDao.findActiveByUser`, igual ao `requireShopMember`; nada da
  mensagem escolhe barbearia ou usuário. Rascunhos (`telegram_drafts`, 30 min) são lidos sempre com o id do dono:
  um botão de rascunho tocado em outro chat é "expirado". "Salvar" apaga o rascunho antes de gravar (quem apagar
  primeiro salva). Cada gravação passa por `runWithHistory` e vira uma ação do Histórico, com botão "Desfazer".
- Entendimento: primeiro as regras (`services/telegram/parser.ts`: serviços da lista com apelidos e erros de
  digitação, valor, forma, cliente, consultas, "paguei…"). Só o que as regras não entendem vai para a leitura com
  IA (`ai.ts`, opcional, `ANTHROPIC_API_KEY`): o Claude recebe a mensagem e os **nomes** dos serviços (nenhum
  valor, nenhum dado de outra pessoa), responde num formato fixo (structured output) e a resposta é conferida
  (serviço fora da lista é descartado). Limite de 20 leituras por usuário por hora. Recusa do modelo ou falha =
  "não entendi". Nada é salvo sem "Salvar". Padrão do modelo: `claude-opus-5-5` com esforço baixo, trocável em
  `ANTHROPIC_MODEL`.
- **Cliente no bot**: o nome digitado ("corte 30 pix luan") nunca escolhe sozinho. O bot lista os clientes do
  barbeiro cujo nome ou "Como lembrar" tem as palavras digitadas ("Luan · o gordo", "Luan · da rua 15"; "luan gordo"
  já filtra), com "➕ Outro Luan (novo)" e "Sem cliente"; "Salvar" só aparece depois da escolha. Nenhum com esse nome:
  ele pede o "Como lembrar" do cliente novo (mostrando os que já existem e recusando um igual). O cliente novo é
  cadastrado no "Salvar", numa ação do Histórico própria (como "Cadastrar cliente" no app), e o atendimento vai pelo id.
  Se algo quebrar ao tratar uma mensagem, o chat recebe "Algo deu errado do meu lado" (como no bot do Cacau).
- Consultas mostram só os números do próprio barbeiro (hoje, semana, mês, fechamento, últimos) e, das contas da
  barbearia, só o saldo que envolve ele. Relatórios e clientes: o bot manda o link da tela.
- Desenvolvimento: `npm run telegram:poll` (sem endereço público). Produção: `npm run telegram:setup:prod -- https://…`
  registra o webhook com o segredo e o menu de comandos. Nos testes nada sai da máquina (`setTelegramTransport`).

## Contas da barbearia (etapa 4)

- Tabelas de nível barbearia: `shop_expenses` + `expense_shares`, `fixed_bills`, `settlements` (FKs compostas com
  `shop_id`, CHECKs de valor > 0, de mês `YYYY-MM`, de acerto entre duas pessoas e um índice único parcial "uma
  quitação por conta fixa por mês").
- Despesa: **quem pagou é sempre quem está logado** (ninguém lança no nome do outro). Divisão em partes iguais entre
  os sócios ativos na data; o centavo que sobra fica com quem pagou (`utils/splitUtils.ts`, testado). Data no futuro
  ou antes de o pagador entrar é recusada. Só o autor edita ou exclui.
- Saldo: `netBalances` (pagou − própria parte ± acertos) e `simplifyDebts` (maior devedor → maior credor, como o
  Splitwise). Acerto: qualquer um dos dois registra ("eu paguei" / "eu recebi"); só o autor desfaz.
- Coerência: depois que um acerto foi registrado, valor e data das despesas anteriores congelam e desfazer ou excluir
  essas despesas é recusado ("já entrou num acerto"); a descrição ainda pode ser corrigida.
- Conta fixa: aparece todo mês como "a pagar"; "Eu paguei" cria a despesa daquele mês (uma por mês). Mudar o valor
  vale daqui pra frente (o mês pago guarda o dele). Só quem cadastrou muda; se essa pessoa saiu, qualquer sócio.
  Conta já paga alguma vez é encerrada, não apagada.
- **Não houve este mês** (`fixed_bill_skips`, uma por conta e mês, guarda o nome da conta): qualquer sócio marca um mês
  que já chegou e não foi pago; ele sai de "a pagar". Mês marcado não se paga (desmarque antes); mês pago não se marca.
  Só quem marcou desmarca (`POST …/unskip`), ou qualquer um se essa pessoa saiu. Vai para o mural.
- **Encerrar a partir de um mês** (`fixed_bills.end_month`, o último mês em que aparece): os meses anteriores não pagos
  continuam "a pagar"; não pode terminar antes do primeiro mês nem antes de um mês já pago; `endMonth: null` reabre.
  `DELETE` de conta já paga encerra no último mês pago (antes: `active = false`, que ainda vale para contas antigas).
- Mural = Histórico da barbearia filtrado (`history_actions.shared_bills`, `?scope=bills`). Os sócios ligados no
  Telegram recebem um aviso quando outro lança despesa, paga conta fixa ou registra acerto (em segundo plano; um
  erro do Telegram não desfaz o lançamento).
- Sair da barbearia e excluir a conta só com saldo zero. O último sócio a sair apaga a barbearia.

## Relatórios e clientes (etapa 5)

- `GET /reports` (individual): Hoje / 7 dias / Mês / datas livres (até 400 dias), comparação com o período de mesmo
  tamanho logo antes, faturamento, atendimentos, ticket médio, por serviço, por forma, por dia, movimento dia da
  semana × hora, melhores clientes, clientes sumidos (> 30 dias) e **lucro = faturamento − a própria parte nas
  despesas da barbearia**. Tudo filtrado por loja e usuário; as funções puras ficam em `utils/reportUtils.ts`.
- Gráficos em SVG/CSS próprios (`caixa-front/src/features/reports/charts.tsx`), uma cor só (grafite/osso, escala
  sequencial) porque todos medem quantidade; cada um tem leitura ao tocar e os números também por escrito (lista ou
  tabela). Sem biblioteca de gráficos.
- Clientes: os do próprio barbeiro, com visitas, gasto, última visita, filtro "sumidos" e busca.

## Qualidade e publicação (etapa 6)

- **Primeiros passos** (`GET /onboarding`): serviços, convite, Telegram, primeiro atendimento, primeira conta fixa;
  só fatos sim/não. Some quando tudo está feito ou o usuário fecha (`PATCH /me { onboardingCompleted: true }`).
- **Demonstração**: além dos atendimentos, contas fixas, despesas dos dois sócios fictícios e um acerto, gravados
  pelo Histórico (o mural tem conteúdo e o desfazer funciona como no app).
- **PWA**: instalável (manifest, ícones, service worker que só guarda o build; `/api` sempre vai à rede).
- **E2E** (`e2e/`, Playwright): dois sócios e uma barbearia de fora em navegadores separados (isolamento do caixa e
  despesa compartilhada) e a demonstração. Sobe a própria API no banco de teste (`npm run e2e:server`).
- **Backups**: [BACKUPS.md](BACKUPS.md). **Segurança**: [SECURITY-REVIEW-ETAPAS3-6.md](SECURITY-REVIEW-ETAPAS3-6.md).

## Etapas

| Etapa | Escopo | Situação |
|---|---|---|
| 1 | Fundação: cópia do Cacau sem finanças, barbearias, sócios, convite, `requireShopMember` e testes de isolamento, login, cadastro com aprovação, 2FA, identidade visual | feita; falta publicar |
| 2 | Serviços, atendimentos e Hoje (MVP), clientes, Histórico individual, script da Barbearia dos Crias | feita (2026-12-04) |
| 3 | Bot do Telegram | feita (2026-12-05); falta criar o bot no BotFather |
| 4 | Contas da barbearia (Splitwise), mural, sair da barbearia | feita (2026-12-05) |
| 5 | Relatórios e clientes | feita (2026-12-05) |
| 6 | PWA, demonstração completa, primeiros passos, E2E, backups, revisão de segurança | feita (2026-12-05); falta o deploy (contas do usuário) |
