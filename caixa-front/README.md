# caixa-front

Interface da Barbearia dos Crias: React 19, Vite, React Router 7 e Tailwind 4, em TypeScript `strict` com
`noUncheckedIndexedAccess` ([tsconfig.json](tsconfig.json)). [src](src/README.md) mapeia as telas,
os componentes e os temas.

O cadastro de clientes e a seleção por nome ou código estão em [src/features/clients](src/features/clients/README.md).

```bash
npm install
npm run dev      # http://localhost:5175 (encaminha /api para o caixa-back na 3335)
npm test         # testes em src (no Windows, rode a partir de C:\… com C maiúsculo)
npm run lint
npm run typecheck # tsc --noEmit (o Vite só tira os tipos, não confere)
npm run build
```

## Marca e cores

- Paleta osso, grafite e vermelho do poste; azul só no que é compartilhado entre sócios; `--pos`/`--neg` para
  dinheiro. Tokens em [src/index.css](src/index.css); a tabela de cores e contrastes está em
  [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md#identidade-visual). Nenhum hex solto em componente.
- Fontes: Inter (`@fontsource-variable/inter`) e Barlow Condensed (`@fontsource/barlow-condensed`, 600 e 700) em
  títulos e números grandes.
- Marca: o poste de barbeiro em [Brand.tsx](src/components/layout/Brand.tsx) (`BrandMark`, `BrandWord`, `Brand`,
  `APP_NAME`), com as cores do tema. `public/logo.svg` é o ícone (poste num quadrado grafite) e `public/favicon.svg`
  é uma cópia dele. Ao trocar os SVGs, suba o `?v=` no [index.html](index.html).
- Tela de carregamento: o poste com as listras girando, inline no [index.html](index.html) (aparece antes do
  JavaScript) e em [LoadingScreen.tsx](src/components/layout/LoadingScreen.tsx).

## Landing

A página pública ([src/pages/LandingPage.tsx](src/pages/LandingPage.tsx)) tem um poste de barbeiro em 3D (`three`,
carregado só nela e fora do cache do PWA) e animações de tesoura. O mapa e o que muda entre celular e computador
estão em [src/pages/landing/README.md](src/pages/landing/README.md).

## PWA

- `VitePWA` em [vite.config.ts](vite.config.ts) (manifesto "Barbearia dos Crias", nome curto "Crias") e registro em
  [src/lib/pwa.ts](src/lib/pwa.ts). Metas do iPhone no [index.html](index.html).
- Cache: só os arquivos do build. Nada de `/api` é guardado (`NetworkOnly`), porque são os números privados de cada
  barbeiro, ligados ao cookie de sessão.
- Ícones: `npm run icons` gera `pwa-64/192/512`, `maskable-icon-512x512`, `apple-touch-icon` e `favicon.ico` a partir
  de `public/logo.svg` ([pwa-assets.config.ts](pwa-assets.config.ts)).
- No `npm run dev` não há service worker. Para testar: `npm run build` e `npm run preview` (porta 4175).
