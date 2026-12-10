# Ajuda e primeiro acesso

[Tour.tsx](Tour.tsx) abre o tour no primeiro acesso à área autenticada de uma barbearia e registra a conclusão ou o fechamento no navegador. O botão **Ajuda** reabre o tour e dá acesso ao [tutorial Como usar](HelpPage.tsx) e à instalação no celular. As instruções para iPhone e Android ficam em [install-steps.tsx](install-steps.tsx).

O tour usa os elementos `data-tour` das telas e mantém o cartão dentro da área visível. Para conferir no navegador, use um perfil novo, passe pelo [fluxo de cadastro](../../../../e2e/tests/signup-link.spec.ts) e avance pelas 12 etapas em retrato e em paisagem. Os comandos do Playwright estão no [README dos testes](../../../../e2e/README.md).
