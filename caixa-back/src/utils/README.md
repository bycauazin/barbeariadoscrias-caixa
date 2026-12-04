# Utils — Contrato da pasta

## 1. Responsabilidade

Funções **puras** e reutilizáveis: mesma entrada → mesma saída, sem I/O, sem Express, sem banco.

| Arquivo | Conteúdo |
| --- | --- |
| `moneyUtils.ts` | centavos: formatar, interpretar texto, dividir parcelas sem perder centavos |
| `dateUtils.ts` | datas civis e meses (`AAAA-MM`), "hoje" em America/Sao_Paulo, somar meses sem "somar 30 dias" |

## 2. Contrato

- Recebe só dados; pode lançar `Error`; não define status HTTP.
- 100% coberto por testes unitários (`__tests__/unit`).
