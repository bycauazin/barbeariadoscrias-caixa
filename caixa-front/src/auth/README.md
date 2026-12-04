# Autenticação

[AuthProvider.tsx](AuthProvider.tsx) carrega a sessão pelo cookie HTTP-only, e [RequireAuth.tsx](RequireAuth.tsx) protege a navegação no app. Sem internet ao abrir, a sessão fica `offline` em vez de `anonymous`: o app mostra o aviso de conexão, não manda para o login, e confere de novo quando a conexão volta. [useOpenDemo.ts](useOpenDemo.ts) chama `POST /api/v1/auth/demo` e recarrega o Início com a sessão fictícia.

No navegador, confira o início pela página de apresentação com e sem login, pela página de login e pelo menu de uma conta real. Sair da demonstração volta ao login. Os comandos de teste estão no [README do frontend](../../README.md).
