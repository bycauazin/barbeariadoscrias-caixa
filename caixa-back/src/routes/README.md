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
- **Toda rota nova entra em [`route-access.js`](../../__tests__/integration/route-access.js)** com seu nível; rota de sócio precisa de caso em `isolation-cases.js` (o `routes.test.js` confere).
- `index.js` monta todos os arquivos; as rotas que alteram dados da barbearia ficam depois de `recordHistory` (Histórico). O `app.js` aplica, antes deles, `noStore`, `csrfProtection` e `loadSession` em `/api/v1`.

| Arquivo | Recurso |
| --- | --- |
| `auth.js` | login, logout, sessão, cadastro, links de e-mail, perfil e senha |
| `security.js` | aparelhos, 2FA, exportação LGPD, excluir conta |
| `admin.js` | admin da plataforma (`requireAdmin`) |
| `shop.js` | prévia do convite (pública), entrar com convite, ver a barbearia, gerar/cancelar convite |
| `history.js` | Histórico e desfazer |
| `shopData.js` | o que altera dados da barbearia (vai para o Histórico); cada etapa acrescenta seus routers aqui |
