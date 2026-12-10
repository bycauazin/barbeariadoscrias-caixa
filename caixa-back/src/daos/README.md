# DAOs — Contrato da pasta

## 1. Responsabilidade

Camada de acesso a dados (Prisma). **Toda** leitura e escrita no banco passa por um DAO.

## 2. Contrato

- Recebe parâmetros de domínio e `options = { tx }` opcional (transação aberta pelo Service).
- Nunca recebe `req`, `res` ou `next`. Não tem regra de negócio, não decide status HTTP.
- **Isolamento:** dados da barbearia recebem o `scope` da sessão e o colocam no próprio WHERE. Dados só da conta (auditoria) recebem `userId`. Updates e deletes usam a chave composta, então o WHERE garante a posse.

## 3. Convenções

- Arquivo `XyzDao.ts`, exporta instância.
- Dados individuais (atendimentos, clientes) estendem `IndividualDao` e dados da barbearia/compartilhados estendem `ShopDataDao` ([ScopedDao.ts](ScopedDao.ts)): sem escopo completo, lançam `MissingScopeError`. Testes: [scoped-dao.test.ts](../../__tests__/integration/scoped-dao.test.ts).
- `BaseDao` é para tabelas só da conta (auditoria). `UserDao`, `SessionDao` e `LoginAttemptDao` não estendem nenhuma base.

| DAO | Tabela |
| --- | --- |
| `ShopDao` | a barbearia (pelo escopo); criar/excluir só na aprovação, na exclusão do último sócio e na demo |
| [`ClientDao`](ClientDao.ts) | cadastro individual, código automático e busca por nome para chamadas compatíveis com a API anterior |
| `ShopMemberDao` | sócios (vínculo ativo do usuário, lista só com nome) |
| `ShopInviteDao` | convites (claim condicional decide quem usou) |
| `HistoryDao` | Histórico: `listMine`, `listShop` (com filtro do mural), `listMineActive` (desfazer do bot), `findVisible` |
| `ShopExpenseDao`, `ExpenseShareDao` | despesas da barbearia e as partes de cada sócio (`mySharesBetween` sempre com o usuário do escopo) |
| `FixedBillDao`, `FixedBillSkipDao`, `SettlementDao` | contas fixas, meses em que "não houve" a conta e acertos entre sócios |
| `TelegramDao` | vínculo chat ↔ usuário e rascunhos do bot (sempre lidos com o id do dono) |
| `TabEntryDao`, `TabPaymentDao` | Livro da Pimenta: fiado anotado direto e pagamentos recebidos (individuais; somas por cliente, recebidos do dia) |
| `OnboardingDao` | contagens para "Primeiros passos" (existência, nunca conteúdo) |
| `UserDataDao` | exportação LGPD (só dados do próprio usuário) |
| `UserDao`, `SessionDao`, `LoginAttemptDao`, `AuditLogDao`, `AuthTokenDao`, `RecoveryCodeDao`, `RequestCounterDao` | autenticação e auditoria |
