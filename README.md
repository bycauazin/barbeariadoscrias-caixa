# Barbearia dos Crias · caixa

Sistema de caixa para barbearias de sócios: cada barbeiro lança os próprios atendimentos e vê só o próprio caixa,
e as contas da barbearia (aluguel, lâminas, luz) se dividem entre os sócios como no Splitwise.

```
barbeariadoscrias-caixa/
├── caixa-back/    API — Node.js + Express + PostgreSQL (Prisma), em TypeScript
├── caixa-front/   Interface — React + Vite + Tailwind, em TypeScript
├── api/           o Express do caixa-back como função da Vercel
├── e2e/           testes no navegador (Playwright)
├── docs/          arquitetura, regras de negócio, segurança e backups
└── PROMPT.md      escopo completo e etapas
```

- Regras, modelo de acesso e decisões: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Como rodar a API e os testes: [caixa-back/README.md](caixa-back/README.md).
- Como rodar a interface: [caixa-front/README.md](caixa-front/README.md).
- O [guia do primeiro acesso](caixa-front/src/features/help/README.md) mapeia o tour, o tutorial e a instalação no celular.
- Cadastro individual de clientes, com código automático e seleção em atendimentos e fiados: [tela Clientes](caixa-front/src/features/clients/README.md).
- Os [relatórios individuais](caixa-front/src/features/reports/README.md) mostram nome e **Como lembrar** nos melhores clientes e nos clientes sumidos.
- A demonstração inclui clientes fictícios com **Como lembrar**, inclusive homônimos. Veja os [dados da demonstração](caixa-back/src/services/README.md).
- Memória compartilhada entre agentes: [.agents/](.agents/CONTEXT.md) (ver [AGENTS.md](AGENTS.md)).

## Publicar (Vercel + Neon)

Site e API ficam num projeto próprio da Vercel, no mesmo endereço (`vercel.json`): o `caixa-front` é o site e
`api/index.ts` roda o `caixa-back` como função em `/api/*`, na região `gru1` (São Paulo). O banco é um PostgreSQL
próprio no Neon. As variáveis ficam no painel da Vercel, nunca em arquivo:

| Variável | Valor |
|---|---|
| `DATABASE_URL` | endereço **pooled** do Neon (host com `-pooler`) |
| `AUTH_SECRET` | um segredo **novo**, diferente do de desenvolvimento e dos outros apps |
| `APP_ORIGIN` | o endereço do site |
| `MAIL_PROVIDER`, `GMAIL_USER`, `GMAIL_APP_PASSWORD` (ou `RESEND_API_KEY`) | envio de e-mails |
| `TRUST_PROXY` | `"true"` (a Vercel fica na frente; sem isso o limite de tentativas vale para todos juntos) |
| `SIGNUP_ENABLED` | `"false"` para fechar o cadastro público (convite de sócio e link de cadastro do admin continuam funcionando) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | bot próprio criado no @BotFather (opcional) |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | leitura inteligente do bot (opcional) |

As tabelas vão para o Neon do seu computador: guarde o endereço **direto** do Neon (sem `-pooler`) em
`caixa-back/.env.production` (o Git ignora), numa linha `DATABASE_URL="..."`, e rode `npm run db:deploy:prod`
dentro de `caixa-back`. Toda migração nova vai primeiro para o Neon e só depois o código.

Depois do primeiro deploy: `npm run shop:crias:prod` (a Barbearia dos Crias e os sócios), `npm run
telegram:setup:prod -- https://seu-endereco` (liga o bot ao webhook) e `npm run db:backup:prod` de vez em quando
([docs/BACKUPS.md](docs/BACKUPS.md)).

## Status

| Etapa | Escopo | Situação |
|---|---|---|
| 1 | Fundação: barbearias, sócios, convite, isolamento, login e segurança, identidade visual | feita |
| 2 | Serviços, atendimentos e tela Hoje (MVP) | feita |
| 3 | Bot do Telegram | feita (falta criar o bot no @BotFather) |
| 4 | Contas da barbearia | feita |
| 5 | Relatórios e clientes | feita |
| 6 | Qualidade e publicação | feita; falta publicar (Vercel + Neon, contas do dono) |

Testes: `npm test` em `caixa-back` (unidade + integração, inclui isolamento por rota), `npm test` em `caixa-front`
e `npm test` em `e2e` (navegador; antes, uma vez, `npm run install-browser`).
