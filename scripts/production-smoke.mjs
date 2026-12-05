import { chromium } from "@playwright/test";
import { productionOptions, runSmoke } from "./production-smoke-runner.mjs";

async function main() {
  const options = productionOptions(process.env);
  const browser = await chromium.launch();
  try {
    const report = await runSmoke(browser, options);
    console.log(JSON.stringify(report, null, 2));
    if (report.status !== "PASS") process.exitCode = 1;
  } finally { await browser.close(); }
}
main().catch(() => { console.error("Production smoke refused or could not start; check explicit opt-in, full SHA and Chromium installation."); process.exitCode = 1; });
