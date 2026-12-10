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

  // Two clients with the same name: "Como lembrar" is required and must differ; the WhatsApp opens the conversation.
  await page.goto("/clientes");
  await page.getByRole("button", { name: "Novo cliente" }).click();
  await page.getByLabel("Nome ou apelido").fill("Zé da Carla");
  await expect(page.getByRole("button", { name: "Cadastrar cliente" })).toBeDisabled();
  await page.getByLabel("Como lembrar").fill("o alto");
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Novo cliente" }).click();
  await page.getByLabel("Nome ou apelido").fill("Zé da Carla");
  await expect(page.getByText("Você já tem: Zé da Carla (o alto).", { exact: false })).toBeVisible();
  await page.getByLabel("Como lembrar").fill("O Alto");
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.getByText(/Escreva outro jeito de lembrar deste/)).toBeVisible();
  await page.getByLabel("Como lembrar").fill("da rua 10");
  await page.getByRole("textbox", { name: "WhatsApp" }).fill("(21) 99999-8888");
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const clients = page.getByRole("button", { name: /^Zé da Carla/ });
  await expect(clients).toHaveCount(2);
  await expect(page.getByRole("link", { name: /Abrir o WhatsApp de Zé da Carla/ })).toHaveAttribute("href", "https://wa.me/5521999998888");
  await page.getByRole("textbox", { name: "Buscar cliente" }).fill("rua 10");
  await expect(clients).toHaveCount(1);
  await page.goto("/hoje");

  // Corte, Fiado → Metade, Pix, find the client by "rua 10", Salvar.
  await page.getByRole("button", { name: "Lançar atendimento" }).click();
  await page.getByRole("button", { name: /^Corte, R\$/ }).click();
  await page.getByRole("button", { name: "Fiado" }).click();
  await expect(page.getByRole("button", { name: "Salvar" })).toBeDisabled(); // a fiado needs the client's name
  await page.getByRole("button", { name: "Metade" }).click();
  await page.getByRole("button", { name: "Pix" }).click();
  await page.getByLabel("Cliente").fill("rua 10");
  await page.getByRole("button", { name: /^Zé da Carla · da rua 10/ }).click();
  await page.getByRole("button", { name: "Salvar" }).click();

  // Only what was paid is in the caixa; the rest shows as fiado and in the book.
  await expect(page.getByText("Ficou no fiado: R$ 20,00")).toBeVisible();
  await expect(page.getByRole("link", { name: /Livro da Pimenta/ })).toContainText("R$ 20,00");

  await page.getByRole("link", { name: /Livro da Pimenta/ }).click();
  await expect(page).toHaveURL(/\/pimenta/);
  await page.getByRole("button", { name: /Zé da Carla · da rua 10/ }).click();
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
  await page.goto("/relatorios?periodo=today");
  await expect(page.getByText("Zé da Carla · da rua 10", { exact: true })).toBeVisible();
  await context.close();
});
