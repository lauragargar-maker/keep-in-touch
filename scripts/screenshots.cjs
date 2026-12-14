/**
 * Regenerates the screenshots in docs/screenshots/.
 *
 * Prerequisites (in another terminal), using a throwaway local DB with sample data:
 *   export PGLITE_DIR=.data/screenshots DEV_LOGIN=1 OWNER_EMAIL=demo@example.com \
 *     SESSION_SECRET=demo-secret-demo-secret-demo-secret-1234 \
 *     ENCRYPTION_KEY=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=
 *   rm -rf .data/screenshots && npm run db:seed && npm run dev
 * Then: npm run docs:screenshots  (optionally BASE_URL=http://localhost:3000)
 */
const path = require("node:path");
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.join(__dirname, "..", "docs", "screenshots");
const CSV = path.join(__dirname, "..", "tests", "fixtures", "Connections.csv");
const HIDE_DEV_OVERLAY = "nextjs-portal{display:none!important}";

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  const shot = async (name) => {
    await page.addStyleTag({ content: HIDE_DEV_OVERLAY });
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  };

  await page.goto(`${BASE}/login`);
  await page.click("[data-testid=dev-login]");
  await page.waitForURL(`${BASE}/`);
  await shot("hoy");

  // Open "Idea de mensaje" and "Ya hablé" on the first card
  const card = page.getByTestId("recommendation").first();
  await card.getByText("Idea de mensaje").click();
  await card.locator("textarea").waitFor();
  await card.getByText("Ya hablé").click();
  await shot("hoy-acciones");

  await page.goto(`${BASE}/personas`);
  await shot("personas");

  await page.getByText("Ana García").click();
  await page.waitForURL(/personas\/.+/);
  await page.getByText("📋 Pegar texto de LinkedIn").click();
  await page.getByLabel("Pega aquí un post o notificación").fill("Estoy encantada de compartir que me incorporo a Meta como Director of Product");
  await page.getByRole("button", { name: "Analizar" }).click();
  await page.getByText("Detectado").waitFor();
  await shot("ficha");

  await page.goto(`${BASE}/importar`);
  await page.getByLabel("Archivo Connections.csv").setInputFiles(CSV);
  await page.getByRole("button", { name: "Analizar archivo" }).click();
  await page.getByText(/Contactos nuevos/).waitFor();
  await shot("importar-revision");

  await page.goto(`${BASE}/ajustes`);
  await shot("ajustes");

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  await mobile.addCookies(await ctx.cookies());
  const mp = await mobile.newPage();
  await mp.goto(`${BASE}/`);
  await mp.addStyleTag({ content: HIDE_DEV_OVERLAY });
  await mp.screenshot({ path: `${OUT}/hoy-movil.png`, fullPage: true });

  await browser.close();
  console.log(`Screenshots written to ${OUT}`);
})();
