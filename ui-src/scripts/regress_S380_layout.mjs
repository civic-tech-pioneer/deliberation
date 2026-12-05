/** Long Worklist and transcript clickability at 1280 px, using production CSS (design/TECHNICAL.md section 6). */
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/Map.css', import.meta.url), 'utf8');
const items = Array.from({ length: 8 }, (_, n) => `<li><strong>Claim ${n} that wraps onto a second line here</strong> · Needs a stance<p>No current stance</p><p>Priority 0 <button>Take item</button></p></li>`).join('');
const html = `<style>body{margin:0;font:15px/1.5 sans-serif;--kit-surface:white;--kit-border:#bbb}${css}</style>
<section class="map-board"><div class="map-grid" style="height:3000px">map</div>
<aside class="map-side"><div class="map-worklist"><h3>Worklist</h3><ol class="kit-worklist">${items}</ol><a href="#">Confirm pending drafts in Attitudes</a></div>
<section class="map-transcript"><h3>Transcript</h3><textarea id="transcript-text"></textarea><button type="submit" id="import">Import transcript</button><article><ol><li class="map-transcript-selected" id="selected" tabindex="-1"><button id="open-line">Open claim</button> Selected source line</li></ol></article></section></aside></section>`;
const executablePath = process.env.CHROMIUM_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(path => existsSync(path));
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.setContent(html);
  for (const selector of ['#import', '#open-line']) {
    const control = page.locator(selector);
    await control.scrollIntoViewIfNeeded();
    const covered = await control.evaluate(element => {
      const box = element.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return top?.closest('.map-worklist') ? 'covered by the worklist' : null;
    });
    if (covered) throw new Error(`regress_S380_transcript_not_under_worklist FAILED: ${selector} is ${covered}`);
    await control.click({ timeout: 1500 });
  }
  const side = page.locator('.map-side');
  await side.evaluate(element => { element.scrollTop = element.scrollHeight; });
  const atEnd = await side.evaluate(element => element.scrollTop > 0);
  if (!atEnd) throw new Error('regress_S380_layout FAILED: the side panel never scrolled');
  const workItem = page.locator('.map-worklist button').first();
  await workItem.scrollIntoViewIfNeeded();
  await workItem.click({ timeout: 1500 });
  console.log('regress_S380_transcript_not_under_worklist ok');
} finally { await browser.close(); }
