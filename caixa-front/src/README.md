# Código da interface

[App.tsx](App.tsx) declara as rotas. [features](features/README.md) contém as telas autenticadas, [pages](pages/README.md) reúne as públicas e [components](components/README.md) guarda as peças compartilhadas. [index.css](index.css) define os temas e o raio de 4 px dos painéis e controles retangulares. Use `rounded-sm` ou `.sheet` para seguir o padrão.

`npm test`, na pasta [caixa-front](../README.md), executa os arquivos `*.test.ts` desta árvore.

[auth](auth/README.md) reúne a sessão, as rotas protegidas e a abertura da demonstração.

[types](types/README.md) traz os tipos das respostas da API, lidos do `caixa-back` (só `import type`).

[features/clients](features/clients/README.md) mantém o cadastro e o seletor por nome ou código.
