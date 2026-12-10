# Cadastro de clientes

[migration.sql](migration.sql) atribui um número gerado pelo PostgreSQL a cada cadastro e remove a unicidade do nome. As relações com atendimentos e fiados continuam usando o ID existente.
