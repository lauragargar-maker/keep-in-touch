import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

async function login(page: Page) {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByTestId("dev-login").click();
  await expect(page.getByRole("heading", { name: /Hola/ })).toBeVisible();
}

test("without a session it redirects to login and the API responds 401", async ({ page, request }) => {
  await page.goto("/personas");
  await expect(page).toHaveURL(/\/login$/);
  expect((await request.get("/api/export")).status()).toBe(401);
  expect((await request.get("/api/cron/sync")).status()).toBe(401);
});

test("the privacy policy is public", async ({ page }) => {
  await page.goto("/privacidad");
  await expect(page).toHaveURL(/\/privacidad$/);
  await expect(page.getByRole("heading", { name: "Política de privacidad" })).toBeVisible();
});

test("create person → shows up in Today → log contact → disappears", async ({ page }) => {
  await login(page);
  await expect(page.getByText("Aún no tienes a nadie")).toBeVisible();

  await page.goto("/personas/nueva");
  await page.getByLabel("Nombre *").fill("Lucía Fernández");
  await page.locator('input[name="relevance"][value="5"]').check();
  await page.getByLabel("Empresa").fill("Acme");
  await page.getByLabel("Último contacto (aprox.)").fill("2020-01-15");
  await page.getByRole("button", { name: "Crear persona" }).click();
  await expect(page.getByRole("heading", { name: "Lucía Fernández" })).toBeVisible();

  await page.goto("/");
  const card = page.getByTestId("recommendation").filter({ hasText: "Lucía Fernández" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("que no habláis (objetivo: cada 30)");

  await card.getByText("Ya hablé").click();
  await card.getByLabel("Nota (opcional)").fill("Café");
  await card.getByRole("button", { name: "Guardar contacto" }).click();
  await expect(page.getByTestId("recommendation").filter({ hasText: "Lucía Fernández" })).toHaveCount(0);
  await expect(page.getByText("¡Todo al día!")).toBeVisible();
});

test("import LinkedIn CSV choosing new contacts", async ({ page }) => {
  await login(page);
  await page.goto("/importar");
  await page.getByLabel("Archivo Connections.csv").setInputFiles(path.join(import.meta.dirname, "../fixtures/Connections.csv"));
  await page.getByRole("button", { name: "Analizar archivo" }).click();
  await expect(page.getByText(/Contactos nuevos \(\d+\)/)).toBeVisible();
  await page.getByLabel("Filtrar").fill("Telef");
  await page.getByRole("button", { name: "Marcar visibles" }).click();
  await page.getByLabel("Relevancia para las nuevas").selectOption("3");
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  await expect(page.getByText("Importación completada")).toBeVisible();
  await expect(page.getByText("1 personas nuevas")).toBeVisible();

  await page.goto("/personas?q=pedro");
  await expect(page.getByTestId("person-row")).toHaveCount(1);
  await expect(page.getByTestId("person-row")).toContainText("Telefónica");
});

test("pasting LinkedIn text creates an update that shows up in Today", async ({ page }) => {
  await login(page);
  await page.goto("/personas/nueva");
  await page.getByLabel("Nombre *").fill("Raúl Ortega");
  await page.getByRole("button", { name: "Crear persona" }).click();
  await expect(page.getByRole("heading", { name: "Raúl Ortega" })).toBeVisible();

  await page.getByText("📋 Pegar texto de LinkedIn").click();
  await page.getByLabel("Pega aquí un post o notificación").fill("¡Ya ha nacido nuestra hija Alba! Estamos felices");
  await page.getByRole("button", { name: "Analizar" }).click();
  await expect(page.getByText("Detectado (reglas)")).toBeVisible();
  await page.getByRole("button", { name: "Guardar novedad" }).click();
  await expect(page.getByText("✓ Novedad guardada")).toBeVisible();

  await page.goto("/");
  await expect(page.getByTestId("feed-item").filter({ hasText: "Raúl Ortega" })).toContainText("Ha tenido un bebé");
});
