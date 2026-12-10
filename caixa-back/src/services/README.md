# Services — Contrato da pasta

## 1. Responsabilidade

Regras de negócio e orquestração dos casos de uso: o "como" e o "quando" do domínio da barbearia.

> Regra prática: se a lógica faz sentido fora do HTTP, ela pertence a Services.

## 2. Contrato

- **Entrada:** dados já validados. Nunca recebe `req`, `res` ou `next`.
- **Saída:** dados puros (DTOs). Não formata resposta HTTP.
- **Erros:** lança erros de domínio de `src/shared/errors.ts` (`NotFoundError`, `ConflictError`, `ValidationError`, `StatusError`).
- **Banco:** só via DAOs. Operações que mexem em mais de uma tabela rodam em `withTransaction` (`src/database/transaction.ts`), passando `{ tx }` a cada DAO.
- **Logs:** apenas `logger.ts`, só metadados (ids, contagens), nunca valores digitados ou senhas.

## 3. Convenções

- Arquivo `XyzService.ts`, classe exportada como instância (`export default new XyzService()`).
- `security/`: senha (Argon2id) e sessões.
- Dados da barbearia sempre com o `scope` da sessão (`{ shopId, userId }`, de `requireShopMember`); nunca um id de barbearia vindo do cliente.

| Service | Domínio |
| --- | --- |
| `AuthService` | login com rate limit, perfil, troca de senha |
| `UserService` | criar usuário, excluir conta (só com saldo zero nas contas da barbearia; histórico individual antes; último sócio leva a barbearia), limpar demonstrações |
| `ShopService` | barbearia e sócios: ver/editar, convite (HMAC, 7 dias, uso único), prévia, entrar com convite, criar a barbearia na aprovação, sair (saldo zero) |
| `HistoryService` | Histórico com escopos INDIVIDUAL/SHOP: gravar (confere barbearia e dono de cada linha), listar, desfazer (só o autor) |
| `ServiceService` | lista de serviços da barbearia (nível barbearia): criar, editar, reordenar, apagar ou desativar (se já usado), aplicar uma tabela de preços (script) |
| `AppointmentService` | atendimentos (individual): dia com fechamento por forma de pagamento (com o fiado recebido no dia), lançar (pago, dividido, cortesia ou com fiado), editar e excluir (itens antes, para o Histórico), mais usados |
| `TabService` | Livro da Pimenta (individual): saldo por cliente, página do cliente, anotar fiado, "Recebi" (até o saldo), apagar; `assertNotOverpaid` impede saldo negativo |
| [`ClientService`](ClientService.ts) | cadastro individual com código único, edição, junção, visitas, gasto e última visita |
| `SharedBillsService` | Contas da barbearia (nível barbearia): despesas divididas em partes iguais (pagador = sessão), contas fixas do mês, acertos, saldo entre sócios, avisos no Telegram |
| `ReportService` | relatórios individuais (período, comparação, por serviço/forma/dia, movimento, clientes com **Como lembrar**, lucro) e os totais rápidos do bot |
| `OnboardingService` | "Primeiros passos" (só fatos sim/não) |
| [`telegram/`](telegram/README.md) | o bot: vínculo, webhook, regras, leitura com IA, rascunhos, consultas, avisos |
| [`demoData.ts`](demoData.ts) | semanas fictícias da demonstração, com serviços, clientes com **Como lembrar** (incluindo dois Caios), atendimentos de cada sócio e as contas da barbearia no mural |
| `AdminService` | admin da plataforma: contas, barbearias (sem valores), aprovar, excluir |
| `AccountSecurityService` | aparelhos, 2FA, exportação LGPD, excluir conta |
| `DemoService` | demonstração: barbearia fictícia com dois sócios fictícios; o visitante entra como um deles. Cada etapa dá dados às telas novas aqui. Teste: [demo.test.ts](../../__tests__/integration/demo.test.ts) |
| `AuditService` | trilha de auditoria |
| `logger` | log estruturado (o único lugar que escreve no console) |
