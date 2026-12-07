# Livro da Pimenta

O caderninho de fiado do barbeiro (o nome vem do caderno com uma pimenta na capa). Individual: a API só devolve o
livro de quem está logado. Regras e tabelas: [docs/ARCHITECTURE.md](../../../../docs/ARCHITECTURE.md#livro-da-pimenta-fiado-2026-12-07).

- [PimentaPage.tsx](PimentaPage.tsx): `/pimenta`. Total que te devem, "Anotar fiado" e quem deve (quem deve mais
  primeiro). `?cliente=<id>` abre a página do cliente (links de Hoje e do Resumo usam isso).
- [PimentaSheets.tsx](PimentaSheets.tsx): `ClientSheet` (saldo, fiados e pagamentos, apagar anotação ou pagamento),
  `ReceiveSheet` ("Recebi": Tudo, Metade ou o valor, e a forma; entra no caixa de hoje) e `EntrySheet` (anotar fiado
  sem atendimento).
- [PepperIcon.tsx](PepperIcon.tsx): a pimenta desenhada no grid do Lucide (`createLucideIcon`), usada também em Hoje,
  na folha de lançar, no Resumo, nos Relatórios e na Ajuda.

Onde o fiado nasce: a folha de lançar ([../today/AppointmentSheet.tsx](../today/AppointmentSheet.tsx), botão "Fiado").
Valores de dívida usam `text-neg`; a pimenta usa `text-accent` (é marca, não sinal de dívida). Teste no navegador:
[e2e/tests/pimenta.spec.ts](../../../../e2e/tests/pimenta.spec.ts).
