# Revisão de segurança — etapas 3 a 6 (2026-12-05)

Escopo: o diff das etapas 3 a 6 (bot do Telegram, contas da barbearia, relatórios e clientes, primeiros passos,
demonstração, E2E, scripts de backup). Foco do PROMPT: vazamento entre sócios e entre barbearias.

## Como foi conferido

- **Meta-teste de rotas** (`routes.test.ts`): toda rota nova tem nível de acesso e, se for de barbearia ou
  individual, um caso de isolamento em `isolation-cases.ts` (A e B sócios, C de outra barbearia, D sem barbearia).
  Entraram `/shared/*` (13 rotas), `/reports`, `/onboarding`, `/shop/leave` e `/telegram*`.
- **Testes de integração** do bot (`telegram.test.ts`, 15 casos): webhook sem segredo, chat não ligado, grupo,
  update repetido, link de uso único, rascunho de outro chat, desfazer de outro sócio, consultas só com os próprios
  números, leitura com IA conferida contra a lista.
- **E2E** no navegador: dois sócios e uma barbearia de fora, cada um no seu navegador.
- **Semgrep** (p/security-audit, p/secrets, p/typescript, p/javascript, p/nodejs, p/react) em `caixa-back/src`,
  `caixa-back/scripts`, `caixa-front/src`, `api`, `e2e`: 0 achados no código novo; 6 avisos de `child_process` nos
  scripts locais antigos `copy-data.ts` e `pull-prod.ts` (binário fixo, `execFileSync` sem shell: falso positivo).
- **Dependências**: `npm audit` — back 0 e e2e 0. Corrigido com `npm audit fix` (sem `--force`): `cross-spawn`
  crítico no back e no front (só ferramentas de build/CLI). Restam 4 moderados no front (`glob`/`minimatch` dentro do
  `workbox-build` do `vite-plugin-pwa`, só no build; o conserto automático rebaixaria o plugin de PWA). Novas
  dependências: `@anthropic-ai/sdk` 1.17.0 (oficial, versão fixa) no back e `@playwright/test` 1.65.2 só no `e2e/`.

## Pontos de projeto (o que impede o vazamento)

- Bot: o escopo vem do vínculo chat → usuário → barbearia ativa, nunca do texto; grupos recusados; rascunhos lidos
  com o id do dono; "Salvar" decide pelo `DELETE` do rascunho; desfazer passa pelo `HistoryService` (só o autor).
- Webhook: segredo de 32+ caracteres comparado em tempo constante; sem ele, 404. Corpo limitado a 100 kB.
- Texto do bot em HTML do Telegram: todo nome, descrição e mensagem de erro passa por `esc()`/`escapeHtml`.
- IA: recebe só a mensagem e os nomes dos serviços; a resposta é validada (Zod + lista da barbearia) e só vira
  rascunho. Injeção de prompt no máximo produz um rascunho errado que o barbeiro vê antes de salvar. Limite por
  usuário por hora contra abuso de custo.
- Contas da barbearia: pagador = sessão; sócio do acerto precisa ser ativo; desfazer que deixaria o saldo
  incoerente é recusado; aviso no Telegram só com dados compartilhados.
- Relatórios/clientes/primeiros passos: consultas com loja **e** usuário; "primeiros passos" só conta existência.
- Backup: a URL do banco vai por variáveis do libpq, não pela linha de comando; arquivos em `backups/` (ignorado).

## Pendências conhecidas (não bloqueiam)

- Os 4 avisos moderados de build do front: acompanhar uma versão nova do `vite-plugin-pwa`.
- Recusa do modelo de IA é tratada como "não entendi" (sem modelo reserva); suficiente para um rascunho.
