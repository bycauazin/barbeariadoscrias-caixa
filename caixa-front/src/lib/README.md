# Utilitários

Funções e hooks sem tela, compartilhados pelas telas.

- [api.js](api.js): cliente da API (`/api/v1`, cookie de sessão, `ApiError`, aviso de 401). Sem rede, gera `NETWORK_ERROR` com `OFFLINE_MESSAGE`.
- [use-api.js](use-api.js): carregamento de dados nas telas.
- [pwa.js](pwa.js): registro do service worker do app instalável e aviso "Atualizado" (ver a seção PWA no [README do frontend](../../README.md#pwa)).
- [theme.js](theme.js), [privacy.js](privacy.js): tema claro/escuro e esconder valores.
- [money.js](money.js) e [dates.js](dates.js): formatar dinheiro (centavos) e datas; os cálculos ficam no caixa-back.
- [history.js](history.js): ações que podem ser desfeitas.

Os testes ficam ao lado de cada arquivo (`*.test.js`) e rodam com `npm test` em [caixa-front](../../README.md).
