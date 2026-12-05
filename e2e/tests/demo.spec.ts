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
  await expect(page.getByText("Caio")).toBeVisible();
});
