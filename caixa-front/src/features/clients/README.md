# Clientes

[ClientsPage.tsx](ClientsPage.tsx) cadastra, consulta, edita e junta clientes do barbeiro: nome ou apelido, **Como lembrar** ("da rua 10", "irmão do Ian") e **WhatsApp**, com o botão que abre a conversa. Cada um recebe um código gerado pelo banco. [ClientPicker.tsx](ClientPicker.tsx) seleciona ou cadastra o cliente ali mesmo, em atendimentos e no Livro da Pimenta; o "Como lembrar" é obrigatório e, com nome repetido, mostra os que já existem para ele escrever outro. [client-identity.ts](client-identity.ts) formata nome, código e WhatsApp e faz a busca (nome, como lembrar, código ou final do WhatsApp), testada em [client-identity.test.ts](client-identity.test.ts).

Teste no navegador em [pimenta.spec.ts](../../../../e2e/tests/pimenta.spec.ts).
