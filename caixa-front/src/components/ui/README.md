# Componentes de interface

Peças compartilhadas, sempre com os tokens de [index.css](../../index.css) (nenhum hex solto). Alvos de toque de 48 px ou mais.

[Button.jsx](Button.jsx) (tamanhos `md` 48 px e `lg` 56 px; `sm` só em listas densas no computador) e [Field.jsx](Field.jsx) (campos de 48 px, borda `--field` com 3:1) são a base dos formulários. [Layout.jsx](Layout.jsx) traz `PageHeader`, `Card`, `Badge` e `Stat`. [States.jsx](States.jsx) traz carregando, vazio e erro. [Dialog.jsx](Dialog.jsx), [Menu.jsx](Menu.jsx) e [Toast.jsx](Toast.jsx) cuidam de sobreposições e avisos. [MoneyInput.jsx](MoneyInput.jsx) digita centavos (usado a partir da etapa 2). [DemoButton.jsx](DemoButton.jsx) abre a demonstração. [Help.jsx](Help.jsx) é o botão (?) que esconde explicações. [QrCode.jsx](QrCode.jsx) (preto no branco, exceção às cores) e [Switch.jsx](Switch.jsx).
