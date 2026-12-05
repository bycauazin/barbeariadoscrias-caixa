# Backups

Dois níveis, um não substitui o outro:

1. **Histórico do Neon** (automático): o Neon guarda o histórico do banco e deixa restaurar um ponto no tempo
   (Console do Neon → Branches → *Restore*). A janela depende do plano (no gratuito é curta: horas, não semanas).
   Serve para "apaguei algo agora há pouco".
2. **Cópia em arquivo** (manual, sua): `pg_dump` do banco inteiro, guardada fora do Neon. Serve para "perdi a conta
   do Neon", "quero voltar a semana passada" ou "vou mudar de provedor".

## Fazer a cópia

Precisa do PostgreSQL instalado no computador (traz o `pg_dump`, mesma versão do Neon ou mais nova).

```bash
cd caixa-back
npm run db:backup:prod   # banco de produção (.env.production, endereço direto do Neon, sem -pooler)
npm run db:backup        # banco de desenvolvimento (.env)
```

O arquivo vai para `backups/` na raiz do projeto (o Git ignora). Sugestão: uma vez por semana e antes de toda
migração nova; guarde as últimas 4 num lugar só seu (pendrive ou nuvem pessoal com senha) e apague as antigas.

**Cuidado:** a cópia tem os dados de todo mundo (nomes, e-mails, atendimentos, contas). Nunca mande por WhatsApp,
nunca deixe em pasta compartilhada.

## Restaurar

Sempre num banco **vazio** (um branch novo no Neon, ou um banco local), nunca por cima do de produção sem conferir:

```bash
pg_restore --no-owner --no-privileges -d "postgresql://usuario:senha@host/banco?sslmode=require" backups/arquivo.dump
```

Confira os dados nesse banco e só então aponte `DATABASE_URL` (Vercel) para ele, ou copie o que faltou.

O `AUTH_SECRET` precisa ser o mesmo da época da cópia: as senhas e os segredos de 2FA dependem dele. Guarde-o num
gerenciador de senhas, separado da cópia.
