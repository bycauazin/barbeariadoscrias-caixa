# Tipos da API

[api.ts](api.ts) dá um nome a cada resposta do `caixa-back` que as telas leem (`PublicUser`, `AppointmentDay`,
`ServiceList`, `HistoryItem`…). Os tipos não são escritos à mão: cada um é o retorno do service que produz a
resposta, importado pelo alias `@api/*` (→ `../caixa-back/src/*`, no [tsconfig](../../tsconfig.json)) e passado
por `Json<T>` (o que sobra depois do JSON: `Date` vira `string`).

- Use com `api<T>()` e `useApi<T>()` de [lib](../lib/README.md): `useApi<ServiceList>("/services")`.
- **Só `import type`** daqui e do `@api/*`. Com `verbatimModuleSyntax`, um import de valor fica no bundle e o build
  falha, em vez de levar código do servidor para o navegador.
- Mudou o retorno de um service? `npm run typecheck` no front aponta as telas que leem o campo.
- Respostas `204` não têm tipo: essas chamadas não leem o resultado.
