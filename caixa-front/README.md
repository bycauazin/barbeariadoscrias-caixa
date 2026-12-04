# caixa-front

Interface da Barbearia dos Crias: React 19, Vite, React Router 7 e Tailwind 4. [src](src/README.md) mapeia as telas,
os componentes e os temas.

```bash
npm install
npm run dev      # http://localhost:5175 (encaminha /api para o caixa-back na 3335)
npm test         # testes em src (no Windows, rode a partir de C:\… com C maiúsculo)
npm run lint
npm run build
```

## Marca e cores

- Paleta osso, grafite e vermelho do poste; azul só no que é compartilhado entre sócios; `--pos`/`--neg` para
  dinheiro. Tokens em [src/index.css](src/index.css); a tabela de cores e contrastes está em
  [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md#identidade-visual). Nenhum hex solto em componente.
- Fontes: Inter (`@fontsource-variable/inter`) e Barlow Condensed (`@fontsource/barlow-condensed`, 600 e 700) em
  títulos e números grandes.
- Marca: o poste de barbeiro em [Brand.jsx](src/components/layout/Brand.jsx) (`BrandMark`, `BrandWord`, `Brand`,
  `APP_NAME`), com as cores do tema. `public/logo.svg` é o ícone (poste num quadrado grafite) e `public/favicon.svg`
  é uma cópia dele. Ao trocar os SVGs, suba o `?v=` no [index.html](index.html).
- Tela de carregamento: o poste com as listras girando, inline no [index.html](index.html) (aparece antes do
  JavaScript) e em [LoadingScreen.jsx](src/components/layout/LoadingScreen.jsx).

## PWA

- `VitePWA` em [vite.config.js](vite.config.js) (manifesto "Barbearia dos Crias", nome curto "Crias") e registro em
  [src/lib/pwa.js](src/lib/pwa.js). Metas do iPhone no [index.html](index.html).
- Cache: só os arquivos do build. Nada de `/api` é guardado (`NetworkOnly`), porque são os números privados de cada
  barbeiro, ligados ao cookie de sessão.
- Ícones: `npm run icons` gera `pwa-64/192/512`, `maskable-icon-512x512`, `apple-touch-icon` e `favicon.ico` a partir
  de `public/logo.svg` ([pwa-assets.config.js](pwa-assets.config.js)).
- No `npm run dev` não há service worker. Para testar: `npm run build` e `npm run preview` (porta 4175).
