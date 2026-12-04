# Revisão de segurança · Etapa 1 (Fundação)

Data: 2026-11-29 · Revisor: Claude (skill differential-review) · Confiança: média-alta no back, baixa no front (só a tela de convite).

## Escopo

O repositório ainda não tem commits, então a revisão cobriu o código da etapa inteiro, comparado com a base de onde veio
(o Cacau). O foco foi o vazamento de dados entre sócios e entre barbearias e a entrada na plataforma.

Lido por completo: `app.ts`, `middlewares/` (auth, shop, history, csrf), todas as rotas, `ScopedDao`, `ShopDao`,
`ShopInviteDao`, `ShopMemberDao`, `HistoryDao`, `UserDataDao`, `SessionDao`, `AuthTokenService`, `secrets.ts`,
`ShopService`, `HistoryService`, `shared/history.ts`, `AdminService`, `AuthService`, `UserService`, `DemoService`,
`AccountSecurityService`, `BaseController`, formulários de cadastro, barbearia e histórico. Front: só `ShopSettings.tsx`.

Não revisado a fundo: `TwoFactorService`/`TotpService`/`PasswordService` (vieram do Cacau sem mudanças de regra e já
passaram pelo semgrep), templates de e-mail, front fora da tela de convite.

## Achados

| # | Severidade | Estado | Resumo |
| --- | --- | --- | --- |
| 1 | **Alta** | corrigido | A demonstração gerava convite real: cadastro sem aprovação do admin e demo fora do ar para todos |
| 2 | Média (latente) | corrigido | Convite já usado podia devolver à barbearia um sócio que saiu (vira real na etapa 4) |
| 3 | Baixa | aceito | Cancelar o convite não desfaz um cadastro que já reservou o link |
| 4 | Info | aceito | "Baixar meus dados" leva o antes/depois completo das ações da barbearia feitas pelo próprio usuário |

### 1. Convite gerado na demonstração (Alta, corrigido)

`POST /shop/invite` não tinha `blockDemo`. Cenário:

1. Qualquer visitante abre "Ver demonstração" e gera um link de convite da barbearia fictícia.
2. Cadastra-se com o link. Cadastro por convite não passa pela aprovação do admin, então ganha uma conta real, já liberada.
   Ou seja, a aprovação de novas barbearias era contornável por qualquer pessoa.
3. Quando a demo expira, `UserService.pruneDemos` tenta apagar a barbearia, `deleteDemoShop` recusa (tem sócio real) e o
   erro sobe. A partir daí todo `POST /auth/demo` responde 500: a demonstração para de abrir para todo mundo.

Correção, em camadas:
- `routes/shop.ts`: `blockDemo` em `POST /shop/invite` (403).
- `ShopService.isOpen`: convite criado por conta de demonstração é inválido no preview, no cadastro e no `join`
  (`ShopInviteDao.findById` passa a trazer `createdBy.demoExpiresAt`).
- `UserService.pruneDemos`: uma barbearia que não pode ser apagada só é registrada no log e não impede as outras nem a nova demo.
- Front: na demonstração, o cartão "Convidar sócio" explica que não dá para convidar em vez de mostrar o botão.

Testes: `demo.test.ts`, "never makes a real invite…" e "a demo shop that cannot be removed…".

### 2. Convite usado que traz de volta quem saiu (Média, latente, corrigido)

`AuthService.verifyEmail` chamava `joinInvitedShop` em toda confirmação de uma conta aprovada, não só na primeira, e
`ShopService.joinClaimed` aceitava qualquer convite que o usuário já usou (inclusive pelo "entrar com convite"), com a
única condição de ele não estar numa barbearia naquele momento. Quando "sair da barbearia" existir (etapa 4), quem saiu e
abrisse um novo link de confirmação voltaria à barbearia antiga sem convite novo.

Hoje não dá para explorar: só existe um link de confirmação válido por vez e o reenvio para depois que o e-mail é
confirmado. Correção:
- `verifyEmail` só faz a entrada na primeira confirmação.
- `joinClaimed` só vale para quem nunca foi sócio de nenhuma barbearia (`ShopMemberDao.hasAny`).

Teste: `shop.test.ts`, "an invite already turned into a membership never brings back a partner who left".

### 3. Cancelar convite depois de um cadastro reservá-lo (Baixa, aceito)

Quando alguém se cadastra com o link, o convite fica reservado (`usedAt`) e some da tela ("nenhum convite aberto"). Se o
link vazou e um estranho se cadastrou, os sócios não conseguem mais cancelar; ele entra ao confirmar o e-mail. A janela é
curta (quem tem o link controla o próprio e-mail), e os sócios recebem o e-mail "fulano entrou". Remover sócio fica fora
de propósito (todos têm os mesmos direitos). Rever junto com "sair da barbearia" na etapa 4.

### 4. Exportação com o antes/depois das ações da barbearia (Info, aceito)

`UserDataDao.exportAll` inclui `changes` das ações de escopo SHOP feitas pelo próprio usuário. Hoje é só nome e cidade da
barbearia. **Etapa 4:** quando as contas da barbearia entrarem no Histórico, conferir que uma linha de conta compartilhada
não carrega números individuais de outro sócio; se carregar, exportar só o `summary` das ações SHOP.

## O que foi conferido e está correto

- **Escopo vem só da sessão:** `requireShopMember` monta `req.scope` congelado a partir da sociedade ativa; nenhuma rota
  recebe id de barbearia; `BaseController.scope` falha se a rota esqueceu o middleware.
- **DAOs falham fechados:** `ScopedDao` lança `MissingScopeError` sem `shopId`/`userId`; o filtro é aplicado por último no
  `where` (o chamador não consegue sobrescrevê-lo); `update`/`delete` usam a chave composta.
- **Histórico:** a gravação confere que cada linha é da barbearia (e do usuário, no individual); listar o individual exige
  `shopId` + `userId`; `findVisible` não mostra ação individual de outro sócio; só o autor desfaz; o conteúdo das mudanças
  não sai na listagem (só a contagem).
- **Convites:** token de 256 bits guardado como HMAC com chave própria; uso único com update condicional; teto de sócios
  sob lock da linha da barbearia; mesma resposta para convite desconhecido, usado ou expirado; limite por IP.
- **Admin:** rotas devolvem 404 para quem não é admin; listagens sem valores e sem demos; não exclui a si mesmo nem outro admin.
- **Sessões:** revogar sessão filtra por `userId`; 2FA com passo TOTP que não se repete; ticket de 2FA consumido uma vez.
- **CSRF:** Origin obrigatório em métodos que mudam dados, só JSON no corpo, cookie SameSite=Lax.
- **Mapa de rotas:** `routes.test.ts` obriga cada rota a declarar o nível de acesso e cada rota de barbearia a ter caso de isolamento.

## Testes

`caixa-back`: 139 passando (136 + 3 novos). `caixa-front`: 5 passando, lint sem avisos novos.
