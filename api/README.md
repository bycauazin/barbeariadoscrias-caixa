# api

Função da Vercel que atende `/api/*` com o Express do [caixa-back](../caixa-back/README.md), na mesma origem do
site (o cookie de sessão funciona sem CORS).

- [index.ts](index.ts) importa `../caixa-back/dist/src/app.js`: o JavaScript que o `npm run build` do
  `caixa-back` gera antes (o `buildCommand` do [vercel.json](../vercel.json) roda esse build primeiro). O builder da
  Vercel não reescreve imports `.ts`, por isso a função usa o `dist/` e não os fontes (ver
  [ARCHITECTURE](../docs/ARCHITECTURE.md#linguagem-typescript-decisão-de-2026-12-04)).
- [tsconfig.json](tsconfig.json) só serve para conferir este arquivo: `npm run typecheck:api` no `caixa-back`.
- Variáveis de ambiente: no painel da Vercel (lista no [README da raiz](../README.md#publicar-vercel--neon)).
