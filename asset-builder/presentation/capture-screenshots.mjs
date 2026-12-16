import { chromium } from "playwright";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "screenshots");
const BASE = process.env.AB_BASE_URL || "http://localhost:3001";

async function hideDevOverlay(page) {
  await page.addStyleTag({
    content: `
      nextjs-portal, [data-nextjs-toast], [data-nextjs-dialog-overlay] {
        display: none !important;
      }
    `,
  }).catch(() => {});
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1.5,
  });

  // Use template flow for a filled canvas
  await page.goto(`${BASE}/templates`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1000);
  await hideDevOverlay(page);
  await page.screenshot({ path: path.join(outDir, "01-templates.png") });

  const useTpl = page.getByRole("button", { name: /Use template/i }).first();
  await useTpl.click();
  await page.waitForTimeout(2500);
  await hideDevOverlay(page);
  await page.screenshot({ path: path.join(outDir, "03-builder.png") });

  const exportBtn = page.getByRole("button", { name: /^Export/i }).first();
  if (await exportBtn.isVisible().catch(() => false)) {
    await exportBtn.click();
    await page.waitForTimeout(600);
    await hideDevOverlay(page);
    await page.screenshot({ path: path.join(outDir, "04-export.png") });
  }

  // Email seed for richer creative if template was empty
  await page.goto(`${BASE}/builder/seed-final-lenovo-email`, {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await page.waitForTimeout(3000);
  await hideDevOverlay(page);
  await page.screenshot({ path: path.join(outDir, "03b-builder-email.png") });

  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1000);
  await hideDevOverlay(page);
  await page.screenshot({ path: path.join(outDir, "05-dashboard.png") });

  await page.goto(`${BASE}/assets`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1000);
  await hideDevOverlay(page);
  await page.screenshot({ path: path.join(outDir, "02-assets.png") });

  await browser.close();
  console.log("done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
