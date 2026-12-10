# Migrações

Cada pasta com data contém o SQL de uma mudança. A [migração de cadastro de clientes](20261207220000_client_registration/migration.sql) atribui códigos aos cadastros existentes e passa a permitir nomes repetidos. Os testes de integração aplicam as migrações no [banco de teste](../../__tests__/integration/README.md).
