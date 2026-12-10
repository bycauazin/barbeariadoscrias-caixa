# Validação de clientes

[Save.ts](Save.ts) valida o cadastro e a edição (nome, "Como lembrar" obrigatório e WhatsApp opcional, normalizado por [phoneUtils.ts](../../utils/phoneUtils.ts)) e a junção de dois clientes. As regras entre clientes (nomes iguais, WhatsApp repetido) ficam no [ClientService](../../services/ClientService.ts). Testes em [appointments.test.ts](../../../__tests__/integration/appointments.test.ts).
