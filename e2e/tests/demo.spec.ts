import { expect, test } from "@playwright/test";

test("the demo opens as one fictional partner, with weeks of data and shared bills", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Ver demonstração" }).first().click();
  await expect(page).toHaveURL(/\/hoje/, { timeout: 30_000 });
  await page.goto("/relatorios");
  await expect(page.getByText("Faturamento por dia")).toBeVisible();
  await expect(page.getByText("Movimento")).toBeVisible();
  await page.goto("/contas");
  await expect(page.getByText("Contas fixas do mês")).toBeVisible();
  await expect(page.getByText("Aluguel").first()).toBeVisible();
  await expect(page.getByText(/Você deve R\$/).first()).toBeVisible();
  await page.goto("/clientes");
  await expect(page.getByRole("button", { name: /^Caio .*editar cadastro/ })).toHaveCount(2);
  await page.getByLabel("Buscar cliente").fill("rua 10");
  await page.getByRole("button", { name: /^Caio \(da rua 10\)/ }).click();
  await expect(page.getByLabel("Como lembrar")).toHaveValue("da rua 10");

  await page.goto("/hoje");
  await page.getByRole("button", { name: "Lançar atendimento" }).click();
  await page.getByLabel("Cliente").fill("Caio");
  await expect(page.getByRole("button", { name: /^Caio · da rua 10/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Caio · do mercado da praça/ })).toBeVisible();
  await page.getByRole("button", { name: /^Caio · do mercado da praça/ }).click();
  await expect(page.getByRole("dialog").getByText("do mercado da praça", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Trocar" }).click();
  await page.getByLabel("Cliente").fill("Luan");
  await page.getByRole("button", { name: /Cadastrar novo.*Luan/ }).click();
  await expect(page.getByRole("button", { name: "Cadastrar cliente" })).toBeDisabled();
  await page.getByLabel("Como lembrar").fill("irmão do Ian");
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.getByRole("dialog").getByText("irmão do Ian", { exact: true })).toBeVisible();
});
