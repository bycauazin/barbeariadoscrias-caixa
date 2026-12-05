# Utilitários

Funções e hooks sem tela, compartilhados pelas telas.

- [api.ts](api.ts): cliente da API (`/api/v1`, cookie de sessão, `ApiError`, aviso de 401). Sem rede, gera `NETWORK_ERROR` com `OFFLINE_MESSAGE`. `api<T>(path)` tipa o `data` da resposta com um tipo de [types](../types/README.md).
- [use-api.ts](use-api.ts): carregamento de dados nas telas (`useApi<T>(path)`, mesmo `T`).
- [pwa.ts](pwa.ts): registro do service worker do app instalável e aviso "Atualizado" (ver a seção PWA no [README do frontend](../../README.md#pwa)).
- [theme.ts](theme.ts), [privacy.ts](privacy.ts): tema claro/escuro e esconder valores.
- [money.ts](money.ts) e [dates.ts](dates.ts): formatar dinheiro (centavos) e datas; os cálculos ficam no caixa-back.
- [history.ts](history.ts): ações que podem ser desfeitas.
- [payments.ts](payments.ts) e [expenses.ts](expenses.ts): formas de pagamento; categorias de despesa, nome do mês e navegação entre meses.

Os testes ficam ao lado de cada arquivo (`*.test.ts`) e rodam com `npm test` em [caixa-front](../../README.md).
