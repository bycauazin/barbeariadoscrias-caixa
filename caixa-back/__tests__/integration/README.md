# Testes de integração

API + banco `caixa_test` (Supertest). [global-setup.ts](global-setup.ts) aplica as migrações ao banco de `TEST_DATABASE_URL`; [setup.ts](setup.ts) aponta o app para ele; [helpers.ts](helpers.ts) limpa o banco e cria usuários logados.

**Isolamento (o mais importante):**
- [helpers.ts](helpers.ts) → `twoPartnersAndStranger()`: A e B sócios da barbearia 1, C sozinho na barbearia 2, D sem barbearia. Use em todas as etapas.
- [route-access.ts](route-access.ts): o nível de acesso de cada rota. [routes.test.ts](routes.test.ts) percorre o roteador e falha se uma rota faltar aqui, tiver os middlewares errados ou, sendo de sócio, não tiver caso em [isolation-cases.ts](isolation-cases.ts).
- [isolation.test.ts](isolation.test.ts) roda os casos e as regras do banco; [scoped-dao.test.ts](scoped-dao.test.ts) prova que os DAOs falham sem escopo: na execução e nos tipos (linhas com `@ts-expect-error`, conferidas pelo `npm run typecheck`).

Por assunto: [shop.test.ts](shop.test.ts) (barbearia, convite, entrada, limite de sócios), [history.test.ts](history.test.ts), [signup.test.ts](signup.test.ts), [auth.test.ts](auth.test.ts), [security.test.ts](security.test.ts) (2FA, LGPD, excluir conta), [admin-users.test.ts](admin-users.test.ts), [demo.test.ts](demo.test.ts) (inclui as contas e o mural da demo), [appointments.test.ts](appointments.test.ts), [pimenta.test.ts](pimenta.test.ts) (fiado: pago em parte, recebido no dia em que pagou, saldo nunca negativo, Histórico, juntar clientes, relatório), [shared-bills.test.ts](shared-bills.test.ts) (divisão, contas fixas, acertos, mural, sair com saldo zero, aviso no Telegram), [telegram.test.ts](telegram.test.ts) (webhook, vínculo, rascunhos, consultas, desfazer, leitura com IA falsa via `setAiReader`; nada sai da máquina: `setTelegramTransport`).

Execute `npm run test:integration` em [caixa-back](../../README.md).

[appointments.test.ts](appointments.test.ts) cobre nomes repetidos, códigos distintos, vínculo por ID em atendimentos e fiados e o **Como lembrar** nos relatórios individuais.
[demo.test.ts](demo.test.ts) verifica os clientes fictícios com homônimos, códigos distintos e **Como lembrar**.
