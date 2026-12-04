/**
 * Creates a user (the first one should be the admin). No credentials live in
 * the repository: they are typed interactively (password hidden) or passed
 * through environment variables for automated setups:
 *
 *   npm run user:create                      # interactive
 *   npm run user:create -- --role=USER       # create a regular user
 *   CAIXA_USER_EMAIL=… CAIXA_USER_NAME=… CAIXA_USER_PASSWORD=… npm run user:create
 */
import readline from "node:readline";
import { z } from "zod";
import { emailSchema, newPasswordSchema } from "../src/forms/shared/schemas.ts";
import UserService from "../src/services/UserService.ts";
import { prisma } from "../src/database/prisma.ts";

function ask(question: string, { hidden = false } = {}): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Print the prompt once, then swallow the echoed characters (readline's own, undocumented hook).
      (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = (text) => {
        if (text.includes(question)) process.stdout.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function main() {
  const roleArg = process.argv.find((a) => a.startsWith("--role="))?.split("=")[1] ?? "ADMIN";
  const role = z.enum(["ADMIN", "USER"]).parse(roleArg);

  const email = process.env.CAIXA_USER_EMAIL ?? (await ask("E-mail: "));
  const name = process.env.CAIXA_USER_NAME ?? (await ask("Nome: "));
  let password = process.env.CAIXA_USER_PASSWORD;
  if (!password) {
    password = await ask("Senha (mín. 10 caracteres): ", { hidden: true });
    const confirmation = await ask("Confirme a senha: ", { hidden: true });
    if (password !== confirmation) throw new Error("As senhas não conferem.");
  }

  const input = z
    .object({ email: emailSchema, name: z.string().trim().min(1).max(80), password: newPasswordSchema })
    .parse({ email, name, password });

  const user = await UserService.create({ ...input, role });
  console.log(`\n✔ Usuário criado: ${user.email} (${user.role}), sem barbearia: o admin da plataforma não precisa de uma.`);
}

main()
  .catch((error) => {
    const message = error instanceof z.ZodError ? error.issues.map((i) => i.message).join("\n") : error instanceof Error ? error.message : String(error);
    console.error(`\n✖ ${message}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
