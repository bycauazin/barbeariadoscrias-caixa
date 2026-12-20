import { chromium } from "@playwright/test";
const out = process.argv[2];
const browser = await chromium.launch();
for (const [name, size, theme] of [["phone", { width: 390, height: 844 }, "light"], ["desk", { width: 1440, height: 900 }, "dark"]]) {
  const ctx = await browser.newContext({ viewport: size, colorScheme: theme });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.goto("http://localhost:5175/login");
  await page.getByRole("button", { name: "Ver demonstração" }).first().click();
  await page.waitForURL(/\/hoje/, { timeout: 30000 });
  await page.goto("http://localhost:5175/relatorios");
  await page.getByText("Faturamento por dia").waitFor();
  const eye = page.getByRole("button", { name: /mostrar valores/i }).first();
  if (await eye.count()) await eye.click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/rep-${name}.png`, fullPage: true });
  await ctx.close();
}
await browser.close();
