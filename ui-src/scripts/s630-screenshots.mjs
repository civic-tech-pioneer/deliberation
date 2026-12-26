/** Capture the four S630 page states at phone and desktop widths with the real Map (TECHNICAL 6). */
import { chromium } from 'playwright';
import { build } from 'vite';
import solid from 'vite-plugin-solid';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..', '..');
const out = mkdtempSync(join(root, '.s630-screenshot-build-'));
const images = join(root, 'factory', 'screenshots', 'S630');
mkdirSync(images, { recursive: true });
await build({ configFile: false, root: join(here, 's630-fixture'), base: './', logLevel: 'warn', plugins: [solid()], build: { outDir: out, emptyOutDir: true } });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = join(out, new URL(req.url, 'http://x').pathname.replace(/\/+$/, '/index.html').replace(/\.\./g, ''));
  if (!existsSync(path)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  for (const width of [375, 1280]) {
    for (const scenario of ['stance', 'raise', 'refused', 'draft', 'old-raise', 'older-draft', 'counts-now', 'shared-draft', 'empty-claim', 'retract-stance', 'retract-raise']) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      await page.goto(`http://127.0.0.1:${server.address().port}/?case=${scenario}`);
      await page.locator('.map-node-card').first().waitFor();
      if (['stance', 'draft', 'old-raise', 'older-draft'].includes(scenario)) {
        await page.locator('.map-node-card button').first().click();
        const detail = page.locator('.map-detail');
        await detail.waitFor();
        const marker = { stance: 'Retract', draft: 'agent (research)', 'old-raise': 'Retract raise', 'older-draft': 'Confirming this draft will replace your current stance.' }[scenario];
        await detail.getByText(marker, { exact: scenario !== 'older-draft' }).first().waitFor();
        await detail.screenshot({ path: join(images, `${scenario}-${width}.png`), animations: 'disabled' });
        if (scenario === 'older-draft') {
          await page.locator('.map-draft-warning').screenshot({ path: join(images, `older-draft-worklist-${width}.png`), animations: 'disabled' });
          await page.locator('.kit-worklist button').first().click();
          await page.locator('.map-taken .map-draft-warning').waitFor();
          await page.locator('.map-taken').screenshot({ path: join(images, `older-draft-taken-${width}.png`), animations: 'disabled' });
        }
      } else if (['counts-now', 'shared-draft'].includes(scenario)) {
        await page.locator('#stance-node').selectOption('r');
        await page.locator('.map-participate form').last().getByRole('button', { name: 'State your stance' }).click();
        await page.locator('.map-participate [role="status"]').waitFor();
        await page.locator('.map-participate form').last().screenshot({ path: join(images, `${scenario}-${width}.png`), animations: 'disabled' });
      } else if (scenario === 'empty-claim') {
        await page.getByRole('button', { name: 'Raise claim' }).click();
        await page.getByRole('alert').getByText('Enter a claim before raising it.').waitFor();
        await page.getByRole('alert').screenshot({ path: join(images, `${scenario}-${width}.png`), animations: 'disabled' });
      } else if (['retract-stance', 'retract-raise'].includes(scenario)) {
        await page.locator('.map-node-card button').first().click();
        await page.locator('.map-detail button').filter({ hasText: scenario === 'retract-stance' ? 'Retract' : 'Retract raise' }).first().click();
        await page.getByRole('alert').getByText('Already taken back.').waitFor();
        await page.getByRole('alert').screenshot({ path: join(images, `${scenario}-${width}.png`), animations: 'disabled' });
      } else if (scenario === 'raise') {
        const card = page.locator('.map-node-card').filter({ hasText: 'Shade trees cool the sidewalk' });
        await card.getByText('Raised by you').waitFor();
        await card.screenshot({ path: join(images, `${scenario}-${width}.png`), animations: 'disabled' });
      } else {
        await page.locator('#stance-node').selectOption('r');
        await page.locator('#stance-value').fill('720');
        await page.locator('.map-participate form').last().getByRole('button', { name: 'State your stance' }).click();
        await page.getByRole('alert').getByText("Deliberation can't state as you yet.").waitFor();
        await page.getByRole('alert').screenshot({ path: join(images, `${scenario}-${width}.png`), animations: 'disabled' });
      }
      await page.close();
    }
  }
  console.log('S630 screenshots captured at 375 and 1280 px');
} finally {
  await browser.close();
  server.close();
  rmSync(out, { recursive: true, force: true });
}
