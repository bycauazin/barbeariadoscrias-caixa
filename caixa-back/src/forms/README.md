# Forms — Contrato da pasta

## 1. Responsabilidade

Validação e normalização da entrada de cada rota.

> Regra prática: controllers consomem `req.validated`, nunca `req.body`.

## 2. Contrato

- Cada arquivo exporta uma classe que estende `BaseForm` e implementa `static get schemas()` com schemas Zod para `{ params?, query?, body? }`.
- A rota encadeia `Form.validate`, que preenche `req.validated`.
- Falha em `query`/`body` → 422 com `fields` (mensagem por campo, em pt-BR). Falha em `params` (id da URL) → 404.
- Não acessa banco, DAOs ou Services.

## 3. Convenções

- `src/forms/{recurso}/{Ação}.js` (`shop/Update.ts`, `auth/Register.ts`).
- `shared/schemas.ts`: campos reutilizados (centavos, data civil, ícone, e-mail, senha, nome da barbearia, token de convite).
- `shared/ById.ts`: rotas que só recebem `:id`.
- `client/Save.ts`: renomear e juntar clientes; `appointment/Save.ts` inclui pagamento dividido (`split`), cortesia, fiado (`owedCents`) e `allowDuplicate`.
- `tab/Save.ts`: Livro da Pimenta: anotar fiado (`clientName`, valor, dia, o quê), corrigir anotação e "Recebi" (`clientId`, valor, forma).
- `index.ts` agrega tudo com imports explícitos (sem auto-import pelo disco).
- Dinheiro chega sempre em **centavos inteiros**; datas como `AAAA-MM-DD`; meses como `AAAA-MM`.
