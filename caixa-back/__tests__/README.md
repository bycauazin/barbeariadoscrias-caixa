# Testes do backend

- [unit](unit/README.md) cobre cálculos e interpretação de mensagens.
- [integration](integration/README.md) verifica API e serviços com Supertest e banco de teste dedicado, incluindo o cadastro e o isolamento de clientes.

Na pasta [caixa-back](../README.md), execute `npm test` para os dois grupos. Os testes são `.ts` e rodam direto
(Vitest); `npm run typecheck` também confere os tipos deles.
