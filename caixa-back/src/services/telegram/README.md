# Bot do Telegram

Regras e motivos em [docs/ARCHITECTURE.md](../../../../docs/ARCHITECTURE.md#bot-do-telegram-etapa-3).

| Arquivo | O que faz |
| --- | --- |
| [TelegramService.ts](TelegramService.ts) | o bot: status/link/desligar (app), `handleUpdate` (webhook e polling), escopo a partir do chat, rascunhos com botões, escolha do cliente ("Qual Luan?" com o Como lembrar de cada um, ou cliente novo com Como lembrar), salvar pelo Histórico, consultas, desfazer, "paguei…" |
| [parser.ts](parser.ts) | regras puras: serviços da lista (apelidos, erros de digitação), valor, forma, cliente, consultas, comandos, despesas e contas fixas |
| [ai.ts](ai.ts) | leitura com Claude para o que as regras não entendem (opcional; só mensagem + nomes dos serviços; resposta conferida; limite por hora). `setAiReader` nos testes |
| [messages.ts](messages.ts) | textos do bot (HTML do Telegram, tudo escapado) |
| [telegramApi.ts](telegramApi.ts) | chamadas à API do Telegram; `setTelegramTransport` nos testes (nada sai da máquina) |
| [notify.ts](notify.ts) | aviso aos outros sócios sobre contas da barbearia, em segundo plano |

Rotas: [TelegramController](../../controllers/TelegramController.ts). Scripts: `telegram:setup`, `telegram:poll`.
Testes: [telegram.test.ts](../../../__tests__/integration/telegram.test.ts) e
[telegram-parser.test.ts](../../../__tests__/unit/telegram-parser.test.ts).
