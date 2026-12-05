/** Chromium layout checks: the real Map with production CSS (S369-6), and hand-written transcript markup for the frame and bottom checks (design/TECHNICAL.md section 6). */
import { chromium } from 'playwright';
import { build } from 'vite';
import solid from 'vite-plugin-solid';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const css = readFileSync(new URL('../src/Map.css', import.meta.url), 'utf8');
const here = fileURLToPath(new URL('.', import.meta.url));
// The fixture page is built to a temporary folder, never into ui/.
const out = mkdtempSync(join(tmpdir(), 'deliberation-layout-'));
await build({ configFile: false, root: join(here, 'layout-fixture'), base: './', logLevel: 'warn', plugins: [solid()], build: { outDir: out, emptyOutDir: true } });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
const server = createServer((req, res) => {
  const path = join(out, new URL(req.url, 'http://x').pathname.replace(/\/+$/, '/index.html').replace(/\.\./g, ''));
  if (!existsSync(path)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined });

/** Opens the real page at a width and motion preference, adds the mutation CSS, and measures it. */
const real = async (width, reducedMotion, mutation = '') => {
  const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion });
  try {
    await page.goto(url);
    await page.waitForFunction(() => document.querySelectorAll('.map-edge-card').length >= 6 && document.querySelector('.map-crux-link .map-clamp'));
    if (mutation) await page.addStyleTag({ content: `*{transition:none !important}${mutation}` });
    return await page.evaluate(() => {
      const clamp = document.querySelector('.map-crux-link .map-clamp');
      const claimCards = [...document.querySelectorAll('.map-node-card')];
      const claimWithEdges = claimCards.find(card => card.querySelectorAll('.map-edge-card').length === 6);
      return {
        cards: claimWithEdges ? claimWithEdges.querySelectorAll('.map-edge-card').length : 0,
        widths: claimWithEdges ? [...claimWithEdges.querySelectorAll('.map-edge-card')].map(card => card.querySelector(':scope > .map-connector').getBoundingClientRect().width) : [],
        clampHeight: clamp.getBoundingClientRect().height,
        clampLine: parseFloat(getComputedStyle(clamp).lineHeight) || 19,
        animations: [...document.querySelectorAll('.map-node-card, .map-edge-card')].map(card => getComputedStyle(card).animationName),
      };
    });
  } finally { await page.close(); }
};

try {
  for (const width of [375, 1280]) {
    // S369-6 AC1 D2.1 F-SHW-5: six nested edge cards in one claim card, each text box at least 200 px wide.
    const r = await real(width, 'reduce');
    if (r.cards !== 6 || r.widths.length !== 6 || r.widths.some(x => x < 200)) throw new Error(`${width}px: S369-6 AC1 nested text widths ${r.widths} (${r.cards} cards)`);
    // S369-6 AC2 #91 P1.1: the long crux clamps to two lines and is longer than one.
    if (r.clampHeight > r.clampLine * 2 + 2) throw new Error(`${width}px: S369-6 AC2 crux exceeds two lines (${r.clampHeight}px)`);
    if (r.clampHeight <= r.clampLine * 1.5) throw new Error(`${width}px: S369-6 AC2 crux is not more than one line (${r.clampHeight}px), so the clamp is not measured`);
    // S369-6 AC3 #91 reduced motion, F-SHW-D1: no animation when reduced; an animation otherwise, on every card.
    if (!r.animations.length || r.animations.some(name => name !== 'none')) throw new Error(`${width}px: S369-6 AC3 reduced motion still animates ${r.animations}`);
    const moving = await real(width, 'no-preference');
    if (!moving.animations.length || moving.animations.some(name => name === 'none')) throw new Error(`${width}px: S369-6 AC3 no-preference does not animate ${moving.animations}`);
    // S369-6 AC4: each measurement is sensitive to a mutation of the production CSS.
    const narrow = await real(width, 'reduce', '.map-replies{padding-left:5rem !important}');
    if (!narrow.widths.some(x => x < 200)) throw new Error(`${width}px: S369-6 AC4 width check missed the narrowing mutation`);
    const unclamped = await real(width, 'reduce', '.map-clamp{display:block !important;overflow:visible !important}');
    if (unclamped.clampHeight <= unclamped.clampLine * 2 + 2) throw new Error(`${width}px: S369-6 AC4 clamp check missed the unclamp mutation`);
    const stillMoving = await real(width, 'reduce', '.map-node-card,.map-edge-card{animation:map-arrive 1s !important}');
    if (stillMoving.animations.every(name => name === 'none')) throw new Error(`${width}px: S369-6 AC4 reduced-motion check missed the animation mutation`);
    const stillStatic = await real(width, 'no-preference', '.map-node-card,.map-edge-card{animation:none !important}');
    if (stillStatic.animations.some(name => name !== 'none')) throw new Error(`${width}px: S369-6 AC4 motion check missed the removal mutation`);

    // S369-6 AC5 #117 (b), (c), S365-4: the transcript frame and bottom checks, on hand-written markup.
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
    const markup = '<section class="live-map"><div class="map-board"><div class="map-side"><div class="map-worklist">Worklist</div><section class="map-transcript"><article><ol><li class="map-transcript-selected" tabindex="-1"><strong>Speaker, turn 1</strong><span> A source line from the transcript</span><button>Open claim</button><button>Show on map</button></li></ol></article></section></div></div></section>';
    const measure = async mutation => {
      await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;padding:16px;font:16px Arial;--kit-border:#bbb;--kit-accent:#124;--kit-danger:#a22;--kit-paper:#eee;--kit-surface:white}${css}${mutation}</style>${markup}`);
      return page.evaluate(() => {
        const transcript = document.querySelector('.map-transcript');
        const line = document.querySelector('.map-transcript-selected');
        const r = line.getBoundingClientRect();
        const off = parseFloat(getComputedStyle(line).outlineOffset);
        const frameGap = Math.min(...[...line.querySelectorAll('button,a')].map(button => {
          const q = button.getBoundingClientRect();
          return Math.min(q.left - (r.left - off), (r.right + off) - q.right, q.top - (r.top - off), (r.bottom + off) - q.bottom);
        }));
        return {
          clipped: transcript.scrollHeight > transcript.clientHeight + 1 || transcript.getBoundingClientRect().bottom > innerHeight,
          frameGap, outlineOffset: off, lineOutline: getComputedStyle(line).outlineStyle,
        };
      });
    };
    const result = await measure('');
    if (result.clipped) throw new Error(`${width}px: transcript cut off`);
    if (result.lineOutline !== 'solid' || result.outlineOffset < 0 || result.frameGap < 4) throw new Error(`${width}px: selected line frame touches links (${result.frameGap}px)`);
    const badFrame = await measure('.map-transcript-selected{outline-offset:-2px}');
    if (badFrame.outlineOffset >= 0 && badFrame.frameGap >= 4) throw new Error(`${width}px: frame check missed the review mutation`);
    const badBottom = await measure('.map-transcript{max-height:40px !important;overflow:hidden !important}');
    if (!badBottom.clipped) throw new Error(`${width}px: bottom check missed the review mutation`);
    const reviewMutation = await measure('.map-transcript-selected{outline-offset:-2px} .map-transcript{max-height:40px !important;overflow:hidden !important}');
    if (reviewMutation.outlineOffset >= 0 || !reviewMutation.clipped) throw new Error(`${width}px: combined review mutation escaped`);
    if (width === 1280) {
      // #117(a): the Worklist stays visible while the transcript scrolls in the side panel.
      const longTranscript = '<p>Meeting transcript line with enough content to scroll.</p>'.repeat(80);
      await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;padding:16px;font:16px Arial;--kit-border:#bbb;--kit-accent:#124;--kit-paper:#eee;--kit-surface:white}${css}</style><section class="live-map"><div class="map-board"><div class="map-side"><div class="map-worklist">Worklist</div><section class="map-transcript">${longTranscript}</section></div></div></section>`);
      const sticky = await page.evaluate(() => {
        const side = document.querySelector('.map-side');
        const list = document.querySelector('.map-worklist');
        const transcript = document.querySelector('.map-transcript');
        transcript.scrollTop = 500;
        return { scrolled: transcript.scrollTop, top: list.getBoundingClientRect().top - side.getBoundingClientRect().top, bottom: transcript.getBoundingClientRect().bottom };
      });
      if (sticky.scrolled < 400 || sticky.top < -1 || sticky.top > 17 || sticky.bottom > 800) throw new Error(`1280px: Worklist or transcript out of view ${JSON.stringify(sticky)}`);
      await page.addStyleTag({ content: '.map-side > .map-transcript{max-height:none !important;overflow:visible !important}' });
      const mutantBottom = await page.evaluate(() => document.querySelector('.map-transcript').getBoundingClientRect().bottom);
      if (mutantBottom <= 800) throw new Error('1280px: transcript containment check missed the no-height mutation');
    }
    await page.close();
    console.log(`${width}px real-page layout and mutation checks passed`, r.widths.map(Math.round), `clamp ${r.clampHeight}px`);
  }
} finally { await browser.close(); server.close(); rmSync(out, { recursive: true, force: true }); }
