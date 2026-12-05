import { type Browser, expect, type Page, test } from "@playwright/test";

const PASSWORD = "senha-e2e-bem-segura-123";

async function signIn(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  // Amounts start hidden (privacy mode); the test reads them.
  await context.addInitScript(() => sessionStorage.setItem("caixa-values-visible", "1"));
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/hoje/);
  return page;
}

test("two partners: each one's caixa stays theirs; the shop's bills are shared", async ({ browser }) => {
  const ana = await signIn(browser, "ana@e2e.test");
  const bruno = await signIn(browser, "bruno@e2e.test");
  const carla = await signIn(browser, "carla@e2e.test");

  // Ana launches a cut: service, payment, Salvar (three taps).
  await ana.getByRole("button", { name: "Lançar atendimento" }).click();
  await ana.getByRole("button", { name: /^Corte, R\$/ }).click();
  await ana.getByRole("button", { name: "Pix" }).click();
  await ana.getByRole("button", { name: "Salvar" }).click();
  await expect(ana.getByText("1 atendimento")).toBeVisible();

  // Bruno, in his own browser, sees none of it — on Hoje, in Relatórios, in Clientes.
  await bruno.reload();
  await expect(bruno.getByText("Nenhum atendimento ainda hoje")).toBeVisible();
  await bruno.goto("/relatorios?periodo=today");
  await expect(bruno.getByText("Nenhum atendimento neste período")).toBeVisible();

  // Ana pays for blades: the expense is the shop's, so Bruno sees it, and owes his half.
  await ana.goto("/contas");
  await ana.getByRole("button", { name: "Lançar despesa" }).first().click();
  await ana.getByLabel("O que foi").fill("Navalhas da Ana");
  await ana.getByRole("textbox", { name: "Valor" }).fill("3200");
  await ana.getByRole("button", { name: "Salvar" }).click();
  await expect(ana.getByText("Te devem R$ 16,00", { exact: true })).toBeVisible();

  await bruno.goto("/contas");
  await expect(bruno.getByText("Você deve R$ 16,00", { exact: true })).toBeVisible();
  await expect(bruno.getByText("Navalhas da Ana").first()).toBeVisible();

  // Carla, of another shop, sees nothing of shop 1.
  await carla.goto("/contas");
  await expect(carla.getByText("Tudo acertado")).toBeVisible();
  await expect(carla.getByText("Navalhas da Ana")).toHaveCount(0);
  await carla.goto("/hoje");
  await expect(carla.getByText("Nenhum atendimento ainda hoje")).toBeVisible();
});
