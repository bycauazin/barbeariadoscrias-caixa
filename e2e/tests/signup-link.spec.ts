import { expect, test } from "@playwright/test";

const PASSWORD = "senha-e2e-bem-segura-123";

test("admin's link de cadastro: someone opens their own shop through it, once", async ({ browser }) => {
  // The admin makes a link for one person.
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await admin.goto("/login");
  await admin.getByLabel("E-mail").fill("admin@e2e.test");
  await admin.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await admin.getByRole("button", { name: "Entrar" }).click();
  await admin.waitForURL((url) => !url.pathname.startsWith("/login"));
  await admin.goto("/configuracoes/admin");
  await admin.getByLabel("Para quem é o link").fill("Marcos");
  await admin.getByRole("button", { name: "Gerar link" }).click();
  const url = await admin.getByLabel("Link de cadastro").inputValue();
  expect(url).toMatch(/\/cadastro#token=/);

  // The person opens it signed out: "Criar conta" for a new shop, no approval.
  const person = await (await browser.newContext()).newPage();
  await person.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  await expect(person).toHaveURL(/\/criar-conta$/);
  await expect(person.getByText("Você recebeu um link de cadastro")).toBeVisible();
  await person.getByLabel("Nome da barbearia").fill("Barbearia do Marcos");
  await person.getByLabel("Cidade").fill("Recife");
  await person.getByLabel("Seu nome").fill("Marcos");
  await person.getByLabel("E-mail").fill("marcos@e2e.test");
  await person.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await person.getByLabel("Confirmar senha").fill(PASSWORD);
  await person.getByRole("button", { name: "Criar conta" }).click();
  await expect(person.getByText("sua barbearia já fica criada")).toBeVisible();

  // The same link does not work twice.
  const again = await (await browser.newContext()).newPage();
  await again.goto(url.replace(/^https?:\/\/[^/]+/, ""));
  await expect(again.getByText(/inválido, já foi usado ou expirou/)).toBeVisible();

  // The admin sees it used, by an account that has not confirmed the e-mail yet (so it can still be undone).
  await admin.reload();
  await expect(admin.getByText("e-mail não confirmado")).toBeVisible();
});
