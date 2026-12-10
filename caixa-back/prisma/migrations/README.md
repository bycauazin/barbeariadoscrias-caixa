# Migrações

Cada pasta com data contém o SQL de uma mudança. A [migração de cadastro de clientes](20261207220000_client_registration/migration.sql) atribui códigos aos cadastros existentes e passa a permitir nomes repetidos. A [migração client_contact](20261209230000_client_contact/migration.sql) acrescenta "Como lembrar" (`note`) e WhatsApp (`phone`), opcionais. Os testes de integração aplicam as migrações no [banco de teste](../../__tests__/integration/README.md).
