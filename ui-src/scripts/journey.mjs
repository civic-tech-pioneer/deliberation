/** F-PAG-5 browser journey for the real Map with a controlled C4 and Attitudes confirmation handoff (design/TECHNICAL.md section 6). */
import { chromium } from 'playwright';
import { build } from 'vite';
import solid from 'vite-plugin-solid';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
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
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  // F-PAG-5: the page offers the approved Attitudes confirmation handoff.
  const link = page.getByRole('link', { name: 'Confirm pending drafts in Attitudes' }).first();
  await link.waitFor();
  const href = await link.getAttribute('href');
  if (!href?.includes('space=journey') || !href.endsWith('#drafts')) throw new Error(`bad confirmation handoff ${href}`);
  await page.route('**/?space=journey', route => route.fulfill({ contentType: 'text/html', body: '<button id="confirm" onclick="localStorage.setItem(\'journey-confirmed\', \'yes\'); history.back()">Confirm draft</button>' }));
  await link.click();
  await page.locator('#confirm').click();
  await page.locator('#transcript-text').waitFor();
  await page.getByRole('link', { name: 'Confirm pending drafts in Attitudes' }).first().waitFor();
  await page.getByText('70.0%').first().waitFor();
  // F-PAG-5: paste a transcript with Alice mapped to herself and find its draft on the map.
  await page.locator('#transcript-text').fill('Alice: Shade cools the street');
  await page.getByLabel('Map Alice').selectOption('self');
  await page.getByRole('button', { name: 'Import transcript' }).click();
  await page.getByText('Transcript t1').waitFor();
  await page.getByRole('button', { name: 'Open Shade cools the street' }).click();
  await page.getByText('Raised by you (pending confirmation)').last().waitFor();
  const calls = await page.evaluate(() => window.journey.calls);
  const imported = calls.find(call => call.name === 'api.import-transcript');
  if (imported?.args?.speakers?.[0]?.target !== 'self') throw new Error('speaker mapping was not passed to C4');
  console.log('F-PAG-5 browser journey passed');
  await page.close();
} finally { await browser.close(); server.close(); rmSync(out, { recursive: true, force: true }); }
