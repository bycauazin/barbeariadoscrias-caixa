import { expect, test } from "@playwright/test";

const PASSWORD = "senha-e2e-bem-segura-123";

/**
 * Livro da Pimenta: Carla (Barbearia Dois, Corte R$ 40,00) launches a cut the
 * client pays only half of; the other half goes to the book. When the client
 * pays it back, the money enters today's closing and the book is clear.
 */
test("fiado: pagou metade, o resto vai para o Livro da Pimenta; Recebi entra no caixa do dia", async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => sessionStorage.setItem("caixa-values-visible", "1"));
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("carla@e2e.test");
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/hoje/);

  await page.goto("/clientes");
  for (let index = 0; index < 2; index++) {
    await page.getByRole("button", { name: "Novo cliente" }).click();
    await page.getByLabel("Nome ou apelido").fill("Zé da Carla");
    await page.getByRole("button", { name: "Cadastrar cliente" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  const clients = page.getByRole("button", { name: /^Zé da Carla #/ });
  await expect(clients).toHaveCount(2);
  const firstCode = (await clients.first().getAttribute("aria-label"))?.match(/#\d+/)?.[0];
  expect(firstCode).toBeTruthy();
  await page.getByRole("textbox", { name: "Buscar cliente" }).fill(firstCode!);
  await expect(clients).toHaveCount(1);
  await page.goto("/hoje");

  // Corte, Fiado → Metade, Pix, choose the client by code, Salvar.
  await page.getByRole("button", { name: "Lançar atendimento" }).click();
  await page.getByRole("button", { name: /^Corte, R\$/ }).click();
  await page.getByRole("button", { name: "Fiado" }).click();
  await expect(page.getByRole("button", { name: "Salvar" })).toBeDisabled(); // a fiado needs the client's name
  await page.getByRole("button", { name: "Metade" }).click();
  await page.getByRole("button", { name: "Pix" }).click();
  await page.getByLabel("Cliente").fill(firstCode!);
  await page.getByRole("button", { name: `Zé da Carla ${firstCode}` }).click();
  await page.getByRole("button", { name: "Salvar" }).click();

  // Only what was paid is in the caixa; the rest shows as fiado and in the book.
  await expect(page.getByText("Ficou no fiado: R$ 20,00")).toBeVisible();
  await expect(page.getByRole("link", { name: /Livro da Pimenta/ })).toContainText("R$ 20,00");

  await page.getByRole("link", { name: /Livro da Pimenta/ }).click();
  await expect(page).toHaveURL(/\/pimenta/);
  await page.getByRole("button", { name: new RegExp(`Zé da Carla.*${firstCode}`) }).click();
  await page.getByRole("button", { name: "Recebi" }).click();
  await page.getByRole("button", { name: "Tudo" }).click();
  await page.getByRole("button", { name: "Dinheiro" }).click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Não deve nada")).toBeVisible();

  // The money entered today's closing: R$ 20 in Pix (the cut) + R$ 20 in cash (the fiado paid back).
  await page.goto("/hoje");
  await expect(page.getByText("Recebido do fiado: R$ 20,00")).toBeVisible();
  await expect(page.getByText("R$ 40,00").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Livro da Pimenta/ })).toHaveCount(0);

  await page.goto("/resumo");
  await expect(page.getByText("Ninguém te deve.", { exact: false })).toBeVisible();
  await context.close();
});
