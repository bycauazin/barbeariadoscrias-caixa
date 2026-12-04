# Database — Contrato da pasta

## 1. Responsabilidade

Conexão com o PostgreSQL via Prisma.

| Arquivo | Conteúdo |
| --- | --- |
| `prisma.ts` | Prisma Client (driver adapter `pg`) |
| `transaction.ts` | `withTransaction(fn)`: tudo dentro de `fn(tx)` grava junto ou nada grava |

O schema e as migrations ficam em `prisma/` na raiz do caixa-back (convenção do Prisma).

## 2. Migrations

- `npm run db:migrate` — cria/aplica migrations em desenvolvimento e regenera o client.
- `npm run db:deploy` — aplica migrations pendentes (produção/CI).
- Regras que o schema do Prisma não expressa (CHECK, índice parcial "uma conta principal por usuário") ficam em migrations SQL manuais (`*_integrity_checks`).
- Nunca editar uma migration já aplicada: criar uma nova.
