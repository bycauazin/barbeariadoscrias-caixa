# Barbearia dos Crias · caixa

Sistema de caixa para barbearias de sócios: cada barbeiro lança os próprios atendimentos e vê só o próprio caixa,
e as contas da barbearia (aluguel, lâminas, luz) se dividem entre os sócios como no Splitwise.

```
barbeariadoscrias-caixa/
├── caixa-back/    API — Node.js + Express + PostgreSQL (Prisma), em TypeScript
├── caixa-front/   Interface — React + Vite + Tailwind, em TypeScript
├── api/           o Express do caixa-back como função da Vercel
├── docs/          arquitetura e regras de negócio
└── PROMPT.md      escopo completo e etapas
```

- Regras, modelo de acesso e decisões: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Como rodar a API e os testes: [caixa-back/README.md](caixa-back/README.md).
- Como rodar a interface: [caixa-front/README.md](caixa-front/README.md).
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
| `SIGNUP_ENABLED` | `"false"` para fechar o cadastro público |

As tabelas vão para o Neon do seu computador: guarde o endereço **direto** do Neon (sem `-pooler`) em
`caixa-back/.env.production` (o Git ignora), numa linha `DATABASE_URL="..."`, e rode `npm run db:deploy:prod`
dentro de `caixa-back`. Toda migração nova vai primeiro para o Neon e só depois o código.

## Status

| Etapa | Escopo | Situação |
|---|---|---|
| 1 | Fundação: barbearias, sócios, convite, isolamento, login e segurança, identidade visual | em andamento |
| 2 | Serviços, atendimentos e tela Hoje (MVP) | feita: falta só publicar junto com a etapa 1 |
| 3 | Bot do Telegram | |
| 4 | Contas da barbearia | |
| 5 | Relatórios e clientes | |
| 6 | Qualidade e publicação | |
