# Testes de integração

API + banco `caixa_test` (Supertest). [global-setup.js](global-setup.js) aplica as migrações ao banco de `TEST_DATABASE_URL`; [setup.js](setup.js) aponta o app para ele; [helpers.js](helpers.js) limpa o banco e cria usuários logados.

**Isolamento (o mais importante):**
- [helpers.js](helpers.js) → `twoPartnersAndStranger()`: A e B sócios da barbearia 1, C sozinho na barbearia 2, D sem barbearia. Use em todas as etapas.
- [route-access.js](route-access.js): o nível de acesso de cada rota. [routes.test.js](routes.test.js) percorre o roteador e falha se uma rota faltar aqui, tiver os middlewares errados ou, sendo de sócio, não tiver caso em [isolation-cases.js](isolation-cases.js).
- [isolation.test.js](isolation.test.js) roda os casos e as regras do banco; [scoped-dao.test.js](scoped-dao.test.js) prova que os DAOs falham sem escopo.

Por assunto: [shop.test.js](shop.test.js) (barbearia, convite, entrada, limite de sócios), [history.test.js](history.test.js), [signup.test.js](signup.test.js), [auth.test.js](auth.test.js), [security.test.js](security.test.js) (2FA, LGPD, excluir conta), [admin-users.test.js](admin-users.test.js), [demo.test.js](demo.test.js).

Execute `npm run test:integration` em [caixa-back](../../README.md).
