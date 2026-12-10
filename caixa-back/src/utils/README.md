# Utils — Contrato da pasta

## 1. Responsabilidade

Funções **puras** e reutilizáveis: mesma entrada → mesma saída, sem I/O, sem Express, sem banco.

| Arquivo | Conteúdo |
| --- | --- |
| `moneyUtils.ts` | centavos: formatar, interpretar texto, dividir parcelas sem perder centavos |
| `dateUtils.ts` | datas civis e meses (`AAAA-MM`), "hoje" em America/Sao_Paulo, somar meses sem "somar 30 dias" |
| `appointmentUtils.ts` | total de um atendimento, fechamento do dia, data e hora locais da barbearia |
| `splitUtils.ts` | divisão em partes iguais (centavo com quem pagou), saldo entre sócios, simplificação de dívidas |
| `reportUtils.ts` | períodos e comparação, totais, por serviço/forma/dia, grade dia × hora, melhores clientes e sumidos com nome e **Como lembrar** |
| `keepAlive.ts` | mantém viva uma tarefa em segundo plano na função serverless |
| `phoneUtils.ts` | WhatsApp do cliente: só dígitos, com o código do país (número com DDD ganha o 55) |

## 2. Contrato

- Recebe só dados; pode lançar `Error`; não define status HTTP.
- 100% coberto por testes unitários (`__tests__/unit`).
