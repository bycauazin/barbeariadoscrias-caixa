# Relatórios

[ReportsPage.tsx](ReportsPage.tsx) mostra os atendimentos e a parte do barbeiro nas despesas para o período escolhido. Os gráficos em [charts.tsx](charts.tsx) exibem também os números por escrito. O período pode ser escolhido por `?periodo=today|7d|month` ou por `?periodo=custom&de=…&ate=…`.

**Melhores clientes** e **Clientes sumidos** mostram o nome e o **Como lembrar** do cadastro. Os dados vêm de [ReportService.ts](../../../../caixa-back/src/services/ReportService.ts) e respeitam o escopo de cada barbeiro. O [cenário de fiado](../../../../e2e/tests/pimenta.spec.ts) confirma o nome e a descrição no relatório depois de lançar um atendimento.
