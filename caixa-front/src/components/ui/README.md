# Componentes de interface

Peças compartilhadas, sempre com os tokens de [index.css](../../index.css) (nenhum hex solto). Alvos de toque de 48 px ou mais.

[Button.tsx](Button.tsx) (tamanhos `md` 48 px e `lg` 56 px; `sm` só em listas densas no computador) e [Field.tsx](Field.tsx) (campos de 48 px, borda `--field` com 3:1) são a base dos formulários. [Layout.tsx](Layout.tsx) traz `PageHeader`, `Card`, `Badge` e `Stat`. [States.tsx](States.tsx) traz carregando, vazio e erro. [Dialog.tsx](Dialog.tsx), [Menu.tsx](Menu.tsx) e [Toast.tsx](Toast.tsx) cuidam de sobreposições e avisos. [MoneyInput.tsx](MoneyInput.tsx) digita centavos (usado a partir da etapa 2). [DemoButton.tsx](DemoButton.tsx) abre a demonstração. [Help.tsx](Help.tsx) é o botão (?) que esconde explicações. [QrCode.tsx](QrCode.tsx) (preto no branco, exceção às cores) e [Switch.tsx](Switch.tsx).
