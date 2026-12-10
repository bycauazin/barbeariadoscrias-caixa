# Livro da Pimenta

O caderninho de fiado do barbeiro (o nome vem do caderno com uma pimenta na capa). Individual: a API só devolve o
livro de quem está logado. Regras e tabelas: [docs/ARCHITECTURE.md](../../../../docs/ARCHITECTURE.md#livro-da-pimenta-fiado-2026-12-07).

- [PimentaPage.tsx](PimentaPage.tsx): `/pimenta`. Total que te devem, "Anotar fiado" e quem deve (quem deve mais
  primeiro). `?cliente=<id>` abre a página do cliente (links de Hoje e do Resumo usam isso).
- [PimentaSheets.tsx](PimentaSheets.tsx): `ClientSheet` (saldo, fiados e pagamentos, apagar anotação ou pagamento),
  `ReceiveSheet` ("Recebi": Tudo, Metade ou o valor, e a forma; entra no caixa de hoje) e `EntrySheet` (anotar fiado
  sem atendimento, com o [seletor de clientes](../clients/ClientPicker.tsx) por nome ou código).
- [PepperIcon.tsx](PepperIcon.tsx): desenhados no grid do Lucide (`createLucideIcon`). `PepperBookIcon` (caderno com
  a pimenta na capa) é o Livro: título, Resumo, Hoje, Relatórios, tela vazia. `PepperIcon` (só a pimenta) é a ação de
  fiar: botão "Fiado" da folha de lançar, anotações dentro do livro e a Ajuda.

Onde o fiado nasce: a folha de lançar ([../today/AppointmentSheet.tsx](../today/AppointmentSheet.tsx), botão "Fiado").
Valores de dívida usam `text-neg`; a pimenta usa `text-accent` (é marca, não sinal de dívida). Teste no navegador:
[e2e/tests/pimenta.spec.ts](../../../../e2e/tests/pimenta.spec.ts).
