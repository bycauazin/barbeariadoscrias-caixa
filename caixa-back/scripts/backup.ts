/**
 * Copies a database to a file (pg_dump, custom format) in ../backups/:
 *
 *   npm run db:backup          (the database in .env: development)
 *   npm run db:backup:prod     (the database in .env.production: Neon)
 *
 * Restore (into an EMPTY database; never over the production one without care):
 *   pg_restore --no-owner --no-privileges -d "<DATABASE_URL>" backups/<file>.dump
 *
 * The file has everyone's data (names, e-mails, appointments): keep it out of
 * git (backups/ is ignored), out of shared folders, and delete old ones.
 * Neon also keeps its own restore history (see docs/BACKUPS.md).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function pgDump(): string {
  const local = "C:/Program Files/PostgreSQL";
  if (process.platform === "win32" && existsSync(local)) {
    for (const version of readdirSync(local).sort().reverse()) {
      const exe = join(local, version, "bin", "pg_dump.exe");
      if (existsSync(exe)) return exe;
    }
  }
  return "pg_dump";
}

function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não está definido.");
  const dir = fileURLToPath(new URL("../../backups/", import.meta.url));
  mkdirSync(dir, { recursive: true });
  const host = new URL(url).hostname.replace(/[^a-z0-9.-]/gi, "_");
  const file = join(dir, `caixa-${host}-${new Date().toISOString().replace(/[:.]/g, "-")}.dump`);
  // The URL goes in the environment, not in the arguments (no password in the process list).
  const u = new URL(url);
  const libpq = {
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
    PGSSLMODE: u.searchParams.get("sslmode") ?? (u.hostname === "localhost" ? "prefer" : "require"),
  };
  execFileSync(pgDump(), ["--format=custom", "--no-owner", "--no-privileges", "--file", file], { env: { ...process.env, ...libpq }, stdio: "inherit" });
  console.log(`✔ Cópia salva: ${file} (${Math.round(statSync(file).size / 1024)} KB)`);
}

try {
  main();
} catch (error) {
  console.error(`\n✖ ${(error as Error).message}\n  Precisa do pg_dump (vem com o PostgreSQL) na mesma versão do servidor ou mais nova.`);
  process.exitCode = 1;
}
