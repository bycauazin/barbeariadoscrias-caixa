# Backend

[app.ts](app.ts) monta a API. [routes](routes/README.md) define os pontos de entrada, e [services](services/README.md) reúne as regras de negócio. O modelo de acesso (barbearia pela sessão, DAOs com escopo) está em [daos](daos/README.md) e [middlewares](middlewares/README.md). Os testes ficam em [__tests__](../__tests__/README.md).

[ClientService.ts](services/ClientService.ts) mantém o cadastro individual usado por atendimentos e fiados.
[demoData.ts](services/demoData.ts) cria cadastros fictícios com **Como lembrar** para cada barbeiro da demonstração.
