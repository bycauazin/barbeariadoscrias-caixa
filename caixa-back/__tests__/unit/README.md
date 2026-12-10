# Testes unitários

Verificam regras puras do backend: dinheiro, datas, TOTP e a captura do Histórico com escopos ([history-scope.test.ts](history-scope.test.ts): uma ação nunca mistura dado individual com dado da barbearia), atendimentos, a divisão e o saldo entre sócios ([split.test.ts](split.test.ts)), os relatórios ([reports.test.ts](reports.test.ts)), o fiado no pagamento, no fechamento do dia e no saldo do Livro da Pimenta ([pimenta.test.ts](pimenta.test.ts)), as regras do bot ([telegram-parser.test.ts](telegram-parser.test.ts)), o WhatsApp do cliente ([phone.test.ts](phone.test.ts)) e a leitura do arquivo de preços do `shop:services` ([load-services.test.ts](load-services.test.ts)). Execute `npm run test:unit` em [caixa-back](../../README.md) (no Windows, a partir de `C:…` com C maiúsculo).

[reports.test.ts](reports.test.ts) cobre homônimos e cadastros sem **Como lembrar** nos relatórios.
