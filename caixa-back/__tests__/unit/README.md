# Testes unitários

Verificam regras puras do backend: dinheiro, datas, TOTP e a captura do Histórico com escopos ([history-scope.test.ts](history-scope.test.ts): uma ação nunca mistura dado individual com dado da barbearia), atendimentos, a divisão e o saldo entre sócios ([split.test.ts](split.test.ts)), os relatórios ([reports.test.ts](reports.test.ts)) e as regras do bot ([telegram-parser.test.ts](telegram-parser.test.ts)). Execute `npm run test:unit` em [caixa-back](../../README.md) (no Windows, a partir de `C:…` com C maiúsculo).
