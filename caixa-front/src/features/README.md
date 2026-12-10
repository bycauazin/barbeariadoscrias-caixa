# Telas autenticadas

- [today](today/README.md): **Hoje**, a tela principal ([TodayPage.tsx](today/TodayPage.tsx): fechamento do dia, fiado, recebimentos e dias anteriores por `?dia=`) e o lançamento de atendimento ([AppointmentSheet.tsx](today/AppointmentSheet.tsx): serviços, pagamento, seleção de cliente por nome ou código e dados opcionais). Fiado exige um cliente selecionado.
- [services](services/): **Configurações → Serviços** ([ServicesSettings.tsx](services/ServicesSettings.tsx): lista da barbearia, editar, reordenar, desativar; sem lista pronta: cada barbearia cadastra a sua) e os ícones permitidos ([service-icons.ts](services/service-icons.ts), a mesma lista de `SERVICE_ICONS` do back).
- [shop](shop/): **Barbearia e sócios** ([ShopSettings.tsx](shop/ShopSettings.tsx): nome, cidade, sócios só com nome, convite), a página pública do convite ([InvitePage.tsx](shop/InvitePage.tsx), `/convite#token=…`) e o aviso de quem ainda não tem barbearia ([NoShop.tsx](shop/NoShop.tsx), resposta `NO_SHOP` da API).
- [bills](bills/): **Contas da barbearia** ([BillsPage.tsx](bills/BillsPage.tsx): saldo entre sócios, contas fixas do mês com "Eu paguei", despesas, acertos e mural; `?mes=`), as folhas de despesa, pagar conta e acerto ([BillSheets.tsx](bills/BillSheets.tsx)) e **Configurações → Contas fixas** ([FixedBillsSettings.tsx](bills/FixedBillsSettings.tsx)).
- [reports](reports/README.md) reúne os **Relatórios** individuais, os gráficos do período e os clientes identificados por nome e **Como lembrar**.
- [clients](clients/README.md): **Clientes** do barbeiro, cadastro com código único e seleção por nome ou código nos lançamentos.
- [summary](summary/README.md): **Resumo** ([SummaryPage.tsx](summary/SummaryPage.tsx)): o dia e o mês do barbeiro, o Livro da Pimenta e a posição dele nas contas da barbearia (azul), cada bloco levando à sua tela.
- [pimenta](pimenta/README.md): **Livro da Pimenta**, o fiado do barbeiro ([PimentaPage.tsx](pimenta/PimentaPage.tsx): quem deve, `?cliente=<id>` abre a página do cliente; [PimentaSheets.tsx](pimenta/PimentaSheets.tsx): página do cliente, "Recebi" e "Anotar fiado"; [PepperIcon.tsx](pimenta/PepperIcon.tsx): o ícone da pimenta, no traço do Lucide).
- [today/Onboarding.tsx](today/Onboarding.tsx): "Primeiros passos" na tela Hoje até tudo feito ou fechado.
- [help](help/README.md) reúne o tour do primeiro acesso, o tutorial **Como usar** e as instruções de instalação no celular.
- [settings](settings/README.md): Configurações (Telegram, Histórico com a aba Mural, Perfil, Segurança e dados, Instalar app, Admin da plataforma).

Regra: uma tela nunca soma nem compara números de sócios diferentes; o que é compartilhado usa o azul (`shared`).
As rotas ficam em [App.tsx](../App.tsx). Testes: `npm test` em [caixa-front](../../README.md).
