# Telas autenticadas

- [today](today/): **Hoje**, a tela principal ([TodayPage.tsx](today/TodayPage.tsx): total do dia, fechamento por forma de pagamento, lista do dia, dias anteriores por `?dia=`) e a folha de lançar/editar atendimento ([AppointmentSheet.tsx](today/AppointmentSheet.tsx): serviços em grade, os mais usados primeiro; pagamento e Salvar fixos no rodapé, 3 toques sem rolar; cliente com sugestão; hora, data e observação opcionais).
- [services](services/): **Configurações → Serviços** ([ServicesSettings.tsx](services/ServicesSettings.tsx): lista da barbearia, editar, reordenar, desativar, lista sugerida quando vazia) e os ícones permitidos ([service-icons.ts](services/service-icons.ts), a mesma lista de `SERVICE_ICONS` do back).
- [shop](shop/): **Barbearia e sócios** ([ShopSettings.tsx](shop/ShopSettings.tsx): nome, cidade, sócios só com nome, convite), a página pública do convite ([InvitePage.tsx](shop/InvitePage.tsx), `/convite#token=…`) e o aviso de quem ainda não tem barbearia ([NoShop.tsx](shop/NoShop.tsx), resposta `NO_SHOP` da API).
- [settings](settings/README.md): Configurações (Histórico, Perfil, Segurança e dados, Instalar app, Admin da plataforma).

Regra: uma tela nunca soma nem compara números de sócios diferentes; o que é compartilhado usa o azul (`shared`).
As rotas ficam em [App.tsx](../App.tsx). Testes: `npm test` em [caixa-front](../../README.md).
