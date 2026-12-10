# caixa-back

API REST da Barbearia dos Crias — Node.js 24, Express 5, Prisma 7, PostgreSQL. TypeScript (ES Modules).

A estrutura segue o padrão em camadas do Desk-API: **routes → forms → controllers → services → daos**, com `utils`, `shared` e `middlewares` separados. Cada pasta tem um README com o contrato dela.

## TypeScript e execução

Código em TypeScript `strict` com `noUncheckedIndexedAccess` ([tsconfig.json](tsconfig.json)). Os imports entre
arquivos usam a extensão `.ts`.

- **Local, testes e scripts:** o Node 24 roda os `.ts` direto (type stripping), sem build. Por isso só vale sintaxe
  que some ao tirar os tipos (`erasableSyntaxOnly`): nada de `enum`, `namespace` ou propriedade no construtor.
- **Vercel:** `npm run build` (`tsc -p tsconfig.build.json`) gera `dist/` (JS + `.d.ts`, imports trocados para
  `.js`), e a função [`../api/index.ts`](../api/README.md) importa `dist/src/app.js`. O `vercel.json` roda esse build
  antes do do front. `dist/` não vai para o Git.
- **Tipos:** os das tabelas vêm do Prisma (`src/database/types.ts`: `Row`, `Where`, `NewRow`, `Tx`); os das
  entradas vêm dos forms (`Validated<typeof Form>`, `FormInput<typeof Form>`). `req.auth`, `req.scope` e
  `req.validated` entram no Express por declaration merging em [src/types/express.d.ts](src/types/express.d.ts).
  O front lê os tipos das respostas daqui (`import type`, ver [caixa-front/src/types](../caixa-front/src/types/README.md)).
- `any` só com o motivo num comentário; o padrão é `unknown`.

## Fluxo de uma requisição

```
PATCH /api/v1/shop
  │
  ├─ app.ts              noStore → apiRateLimit → csrfProtection → loadSession
  ├─ routes/shopData.ts  requireAuth → requireShopMember (req.scope) → forms.shop.Update.validate → ShopController.update()
  ├─ middlewares/        recordHistory guarda o antes/depois das linhas tocadas (Histórico da barbearia)
  ├─ forms/              valida params/body (Zod) → req.validated
  ├─ controllers/        lê req.validated e req.scope, chama 1 service, responde { meta: { success: true }, data }
  ├─ services/           regra de negócio, transação (withTransaction)
  └─ daos/               Prisma, sempre com o escopo da sessão (ScopedDao: shopId e, no individual, userId)
```

Erros: `{ meta: { success: false }, code, message, fields? }`. `fields` traz a mensagem de cada campo inválido.

## Pastas

| Pasta | Responsabilidade |
| --- | --- |
| `server.ts` | sobe o servidor (entrypoint) |
| `src/app.ts` | monta o Express (usado pelos testes sem `listen`) |
| `src/config/` | variáveis de ambiente validadas e opções do cookie de sessão |
| `src/routes/` | URL → auth → Form → Controller |
| `src/forms/` | validação de entrada (`req.validated`) |
| `src/controllers/` | handlers HTTP finos |
| [`src/services/`](src/services/README.md) | regras de negócio, transações, e-mails, logger |
| [`src/daos/`](src/daos/README.md) | todo acesso ao banco; `ScopedDao.ts` é a base dos dados da barbearia |
| `src/database/` | Prisma Client e `withTransaction` |
| [`src/middlewares/`](src/middlewares/README.md) | sessão, `requireShopMember`, Histórico, limite de requisições, CSRF, cache, erros |
| `src/utils/` | funções puras (dinheiro, datas) |
| `src/types/` | `express.d.ts`: `req.auth`, `req.scope`, `req.validated` |
| `src/shared/` | erros, constantes e captura do Histórico (`history.ts`) |
| `prisma/` | schema e migrations |
| `scripts/` | criar usuário, e-mail de teste, copiar dados, desligar 2FA, bot do Telegram (setup/poll), backup, API dos testes E2E |
| [`__tests__/`](__tests__/README.md) | unitários e de integração (Vitest + Supertest) |

## Módulos

| Prefixo | Recurso |
| --- | --- |
| `/api/v1/auth`, `/api/v1/me` | login (com verificação em duas etapas), logout, sessão, `POST /auth/demo` (demonstração pública com [clientes fictícios](src/services/demoData.ts)), criar conta, confirmar e-mail, esqueci a senha, trocar e-mail, perfil, senha |
| `/api/v1/me/sessions`, `/api/v1/me/two-factor`, `/api/v1/me/export`, `DELETE /api/v1/me` | segurança: aparelhos conectados, verificação em duas etapas e códigos de recuperação, baixar meus dados, excluir conta |
| `/api/v1/admin/users`, `/api/v1/admin/shops` | só o admin da plataforma: contas, liberar (`POST /users/:id/approve`, cria a barbearia pedida), excluir; lista de barbearias (nomes, nunca valores) |
| `/api/v1/invites/preview` | público: nome e cidade da barbearia de um link de convite |
| `/api/v1/shop`, `/api/v1/shop/invite`, `/api/v1/shop/join` | a barbearia do usuário logado (sem id na URL): ver e editar, gerar/cancelar convite; entrar com um convite |
| `/api/v1/services` | lista de serviços da barbearia (todos os sócios): `GET`, `POST`, `PUT /order`, `PATCH /:id`, `DELETE /:id` (desativa se já foi usado) |
| `/api/v1/appointments`, `/api/v1/clients` | atendimentos do próprio barbeiro por dia e edição; clientes individuais com código automático: `GET/POST /clients`, `PATCH /clients/:id` e `POST /clients/:id/merge` |
| `/api/v1/pimenta` | Livro da Pimenta (fiado) do próprio barbeiro: `GET` (quem deve), `GET /clients/:id`, `POST /entries` (anotar fiado), `PATCH/DELETE /entries/:id`, `POST /payments` ("Recebi"), `DELETE /payments/:id` |
| `/api/v1/history` | Histórico: `?scope=me` (individual) ou `?scope=shop`; `POST /:id/undo` e `/:id/undo-from` (só o autor) |

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | servidor com reload (porta 3335), direto dos `.ts` |
| `npm start` | servidor, direto dos `.ts` |
| `npm run typecheck` | `tsc --noEmit`: src, scripts e testes |
| `npm run build` | `dist/` para a Vercel (`tsconfig.build.json`) |
| `npm run typecheck:api` | build + checagem de `../api/index.ts` |
| `npm run db:migrate` | cria/aplica migrations e regenera o Prisma Client |
| `npm run db:deploy` | aplica migrations pendentes (banco do `.env`) |
| `npm run db:deploy:prod` | aplica migrations pendentes no banco de produção, lendo **só** `.env.production` (ignorado pelo Git) |
| `npm run db:status:prod` | só leitura: mostra migração com falha (e o erro) e o que existe no banco de produção |
| `npm run user:create` | cria um usuário já confirmado e sem barbearia, admin por padrão (senha digitada, nunca no repositório) |
| `npm run shop:crias -- a@x.com b@y.com` | cadastra a Barbearia dos Crias, os sócios que faltarem (senha digitada) e a tabela de preços de 01/12/2026; rodar de novo não duplica. `shop:crias:prod` faz o mesmo no Neon (`.env.production` com `DATABASE_URL` direto e o mesmo `AUTH_SECRET` da Vercel) |
| `npm run shop:services -- email@x.com servicos.csv` | lança os serviços e preços **daquela** barbearia (a do dono do e-mail), lidos de um arquivo `Nome;Preço[;ícone]` ([load-services.ts](scripts/load-services.ts), leitura em [price-list.ts](scripts/price-list.ts)); mostra o que muda e pergunta antes (`--sim` pula a pergunta); mesmo nome muda o preço, nada é apagado. `shop:services:prod` faz o mesmo no Neon |
| `npm run mail:test -- email@exemplo.com` | manda um e-mail de teste com a configuração do `.env` |
| `npm run user:disable-2fa -- email@exemplo.com` | emergência: desliga a verificação em duas etapas de uma conta (celular e códigos perdidos) |
| `npm run telegram:poll` | roda o bot no computador, sem endereço público (tira o webhook) |
| `npm run telegram:setup -- https://endereco` | registra o webhook (com o segredo) e o menu de comandos; `telegram:setup:prod` lê `.env.production`; `-- --info` só mostra o estado |
| `npm run db:backup` / `db:backup:prod` | cópia do banco com `pg_dump` em `../backups/` (ver [docs/BACKUPS.md](../docs/BACKUPS.md)) |
| `npm run e2e:server` | API dos testes no navegador: banco de TESTE limpo e semeado, porta 3399 (o Playwright chama sozinho) |
| `npm test` | todos os testes (no Windows, rode a partir de `C:\…` com C maiúsculo) |
| `npm run test:unit` / `test:integration` | só uma parte |

Banco local: os bancos `caixa` e `caixa_test` com o role `finance` (o mesmo do Cacau e do Routine), por exemplo `CREATE DATABASE caixa OWNER finance ENCODING 'UTF8';`. Configuração: copie `.env.example` para `.env` e gere um `AUTH_SECRET` próprio. Regras de negócio e decisões: [`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).
