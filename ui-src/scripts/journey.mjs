/** F-PAG-5 browser journey for an agent draft's Attitudes confirmation handoff in the real Map (design/TECHNICAL.md section 6). */
import { chromium } from 'playwright';
import { build } from 'vite';
import solid from 'vite-plugin-solid';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'deliberation-journey-'));
await build({ configFile: false, root: join(here, 'journey-fixture'), base: './', logLevel: 'warn', plugins: [solid()], build: { outDir: out, emptyOutDir: true } });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = join(out, new URL(req.url, 'http://x').pathname.replace(/\/+$/, '/index.html').replace(/\.\./g, ''));
  if (!existsSync(path)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`http://deliberation.localhost:${server.address().port}/?space=journey`);
  if (process.env.S386_SCREENSHOTS) {
    await page.getByText('Plant shade trees?').first().waitFor();
    mkdirSync(process.env.S386_SCREENSHOTS, { recursive: true });
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.screenshot({ path: join(process.env.S386_SCREENSHOTS, `demo-${width}.png`), fullPage: true, animations: 'disabled' });
    }
  }
  await page.getByRole('button', { name: 'Inspect and govern' }).click();
  if (!page.url().includes('question=q')) throw new Error('selected map missing from URL');
  // F-PAG-5: an agent's pending draft still offers the Attitudes confirmation handoff.
  const link = page.locator('.map-worklist').getByRole('link', { name: 'Confirm pending drafts in Attitudes' });
  await link.waitFor();
  const href = await link.getAttribute('href');
  if (!href?.startsWith(`http://attitudes.localhost:${server.address().port}/?space=journey`) || !href.endsWith('#drafts')) throw new Error(`bad confirmation handoff ${href}`);
  await page.route('http://attitudes.localhost:**/*', route => route.fulfill({ contentType: 'text/html', body: '<button id="confirm" onclick="history.back()">Confirm draft</button>' }));
  await page.evaluate(() => localStorage.setItem('journey-confirmed', 'yes'));
  await link.click();
  await page.locator('#confirm').click();
  await page.waitForURL(/deliberation\.localhost/);
  await page.locator('#transcript-text').waitFor();
  await page.getByRole('region', { name: 'Claims' }).waitFor();
  if (!page.url().includes('question=q')) throw new Error('Back did not restore the map');
  if (await link.count()) throw new Error('confirmed draft still on worklist');
  await page.getByText('70.0%').first().waitFor();
  if (process.env.S380_SCREENSHOTS) {
    mkdirSync(process.env.S380_SCREENSHOTS, { recursive: true });
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.locator('.live-map').screenshot({ path: join(process.env.S380_SCREENSHOTS, `map-after-back-${width}.png`) });
      await page.locator('.map-participate form').last().screenshot({ path: join(process.env.S380_SCREENSHOTS, `stance-panel-${width}.png`) });
    }
  }
  // F-PAG-5: paste a transcript with Alice mapped to herself and find its draft on the map.
  await page.locator('#transcript-text').fill('Alice: Shade cools the street');
  await page.getByLabel('Map Alice').selectOption('self');
  await page.getByRole('button', { name: 'Import transcript' }).click();
  await page.getByText('Transcript t1').waitFor();
  await page.getByRole('button', { name: 'Open Shade cools the street' }).click();
  await page.getByRole('region', { name: 'Node detail' }).getByText('Raised by you (pending confirmation)').waitFor();
  const calls = await page.evaluate(() => window.journey.calls);
  if (!calls.some(call => call.name === 'api.inspect-question' && call.args?.question === 'q' && call.args?.node === 'claim-1')) throw new Error('transcript detail was not inspected under the selected question');
  const imported = calls.find(call => call.name === 'api.import-transcript');
  if (imported?.args?.speakers?.[0]?.target !== 'self') throw new Error('speaker mapping was not passed to C4');
  console.log('F-PAG-5 browser journey passed');
  await page.close();
} finally { await browser.close(); server.close(); rmSync(out, { recursive: true, force: true }); }
