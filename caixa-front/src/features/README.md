# Telas autenticadas

- [today](today/TodayPage.jsx): **Hoje**, a tela principal (lançar atendimento, lista do dia e fechamento chegam na etapa 2).
- [shop](shop/): **Barbearia e sócios** ([ShopSettings.jsx](shop/ShopSettings.jsx): nome, cidade, sócios só com nome, convite), a página pública do convite ([InvitePage.jsx](shop/InvitePage.jsx), `/convite#token=…`) e o aviso de quem ainda não tem barbearia ([NoShop.jsx](shop/NoShop.jsx), resposta `NO_SHOP` da API).
- [settings](settings/README.md): Configurações (Histórico, Perfil, Segurança e dados, Instalar app, Admin da plataforma).

Regra: uma tela nunca soma nem compara números de sócios diferentes; o que é compartilhado usa o azul (`shared`).
As rotas ficam em [App.jsx](../App.jsx). Testes: `npm test` em [caixa-front](../../README.md).
