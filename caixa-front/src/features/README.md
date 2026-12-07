# Telas autenticadas

- [today](today/): **Hoje**, a tela principal ([TodayPage.tsx](today/TodayPage.tsx): total do dia, fechamento por forma de pagamento, lista do dia, dias anteriores por `?dia=`) e a folha de lançar/editar atendimento ([AppointmentSheet.tsx](today/AppointmentSheet.tsx): serviços em grade, os mais usados primeiro; pagamento e Salvar fixos no rodapé, 3 toques sem rolar; cliente com sugestão; hora, data e observação opcionais).
- [services](services/): **Configurações → Serviços** ([ServicesSettings.tsx](services/ServicesSettings.tsx): lista da barbearia, editar, reordenar, desativar; sem lista pronta: cada barbearia cadastra a sua) e os ícones permitidos ([service-icons.ts](services/service-icons.ts), a mesma lista de `SERVICE_ICONS` do back).
- [shop](shop/): **Barbearia e sócios** ([ShopSettings.tsx](shop/ShopSettings.tsx): nome, cidade, sócios só com nome, convite), a página pública do convite ([InvitePage.tsx](shop/InvitePage.tsx), `/convite#token=…`) e o aviso de quem ainda não tem barbearia ([NoShop.tsx](shop/NoShop.tsx), resposta `NO_SHOP` da API).
- [bills](bills/): **Contas da barbearia** ([BillsPage.tsx](bills/BillsPage.tsx): saldo entre sócios, contas fixas do mês com "Eu paguei", despesas, acertos e mural; `?mes=`), as folhas de despesa, pagar conta e acerto ([BillSheets.tsx](bills/BillSheets.tsx)) e **Configurações → Contas fixas** ([FixedBillsSettings.tsx](bills/FixedBillsSettings.tsx)).
- [reports](reports/): **Relatórios** individuais ([ReportsPage.tsx](reports/ReportsPage.tsx), `?periodo=today|7d|custom&de=&ate=`) e os gráficos em SVG/CSS sem biblioteca ([charts.tsx](reports/charts.tsx): uma cor, leitura ao tocar, números também por escrito).
- [clients](clients/): **Clientes** do barbeiro ([ClientsPage.tsx](clients/ClientsPage.tsx): busca, ordem, filtro `?filtro=sumidos`).
- [today/Onboarding.tsx](today/Onboarding.tsx): "Primeiros passos" na tela Hoje até tudo feito ou fechado.
- [settings](settings/README.md): Configurações (Telegram, Histórico com a aba Mural, Perfil, Segurança e dados, Instalar app, Admin da plataforma).

Regra: uma tela nunca soma nem compara números de sócios diferentes; o que é compartilhado usa o azul (`shared`).
As rotas ficam em [App.tsx](../App.tsx). Testes: `npm test` em [caixa-front](../../README.md).
