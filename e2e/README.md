# e2e — testes no navegador

Playwright num celular emulado (Pixel 7). O Playwright sobe sozinho:

- a API de teste (`npm run e2e:server` em [caixa-back](../caixa-back/README.md)): banco de **teste**
  (`TEST_DATABASE_URL`), esvaziado e semeado com Ana e Bruno (sócios da Barbearia Um) e Carla (Barbearia Dois),
  porta 3399;
- o site (Vite) na porta 4176, com `/api` indo para a 3399.

Seu `npm run dev` (3335/5175) pode ficar aberto. Não rode junto com o `npm test` da API (mesmo banco de teste).

```bash
cd e2e
npm install
npm run install-browser   # uma vez: baixa o Chromium
npm test
```

- [tests/partners.spec.ts](tests/partners.spec.ts): cada sócio no seu navegador. O atendimento da Ana não aparece
  para o Bruno (Hoje, Relatórios); a despesa da Ana aparece para o Bruno com a metade dele; a Carla, de outra
  barbearia, não vê nada.
- [tests/pimenta.spec.ts](tests/pimenta.spec.ts): a Carla cadastra dois clientes com o mesmo nome (o segundo com "Como lembrar" e WhatsApp), acha o certo pela rua e lança um corte pago pela metade. O "Recebi" entra no caixa do dia e o livro fica zerado.
- [tests/demo.spec.ts](tests/demo.spec.ts) verifica relatórios e contas da demonstração, além de buscar e escolher um cliente pelo **Como lembrar**.
- [playwright.config.ts](playwright.config.ts): servidores e aparelho.

Os valores começam escondidos (modo privacidade); os testes ligam "mostrar valores" antes de abrir as telas.
