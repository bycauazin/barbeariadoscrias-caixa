# Testes do backend

- [unit](unit/README.md) cobre cálculos e interpretação de mensagens.
- [integration](integration/README.md) verifica API e serviços com Supertest e banco de teste dedicado, incluindo cadastro, isolamento e clientes fictícios da demonstração.

Na pasta [caixa-back](../README.md), execute `npm test` para os dois grupos. Os testes são `.ts` e rodam direto
(Vitest); `npm run typecheck` também confere os tipos deles.
