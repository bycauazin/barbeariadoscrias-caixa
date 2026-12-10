# Routes — Contrato da pasta

## 1. Responsabilidade

Definição das rotas HTTP (Express Router): URL + método → cadeia de middlewares → handler do controller.

> Regra prática: Route só "conecta peças". Não implementa regra de negócio.

## 2. Contrato

- Ordem da cadeia, sempre:
    1. autenticação (`requireAuth`) — nas rotas privadas
    2. barbearia (`requireShopMember`) — nas rotas de sócio; monta `req.scope` a partir da sessão
    3. validação (`forms.<recurso>.<Ação>.validate`)
    4. controller (`XController.metodo()`)
- Caminhos vêm de `XController.routes` (constantes), não de strings soltas.
- Não acessa Service, DAO ou banco. Não processa dados.

## 3. Convenções

- Um arquivo por recurso. Nenhuma rota recebe id de barbearia: ela vem da sessão.
- **Toda rota nova entra em [`route-access.ts`](../../__tests__/integration/route-access.ts)** com seu nível; rota de sócio precisa de caso em `isolation-cases.ts` (o `routes.test.ts` confere).
- `index.ts` monta todos os arquivos; as rotas que alteram dados da barbearia ficam depois de `recordHistory` (Histórico). O `app.ts` aplica, antes deles, `noStore`, `csrfProtection` e `loadSession` em `/api/v1`.

| Arquivo | Recurso |
| --- | --- |
| `auth.ts` | login, logout, sessão, cadastro, links de e-mail, perfil e senha |
| `security.ts` | aparelhos, 2FA, exportação LGPD, excluir conta |
| `admin.ts` | admin da plataforma (`requireAdmin`) |
| `shop.ts` | prévia do convite (pública), entrar com convite, ver a barbearia, gerar/cancelar convite |
| `history.ts` | Histórico e desfazer |
| `shop.ts` (cont.) | `GET /onboarding`, `POST /shop/leave` |
| `telegram.ts` | vínculo do Telegram da própria conta (o webhook fica em `app.ts`, fora de `/api/v1`) |
| `shopData.ts`, `services.ts`, [`appointments.ts`](appointments.ts) | dados da barbearia, serviços, atendimentos, cadastro individual (`POST /clients`) e relatórios (depois de `recordHistory`) |
| `sharedBills.ts` | contas da barbearia `/shared/*` (depois de `recordHistory`: o mural é o Histórico) |
