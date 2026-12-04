/** Chromium layout checks for nested arguments, crux, transcript, and motion (TECHNICAL 6). */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/Map.css', import.meta.url), 'utf8');
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
    const nested = (depth) => `<article class="map-edge-card"><div class="text">Reason at level ${depth} remains readable</div>${depth < 6 ? `<div class="map-replies"><div class="map-argument-side">${nested(depth + 1)}</div></div>` : ''}</article>`;
    await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;padding:16px;font:16px Arial;--kit-border:#bbb;--kit-accent:#124;--kit-danger:#a22;--kit-paper:#eee;--kit-surface:white}${css}</style><section class="live-map"><div class="map-board"><div class="map-grid"><article class="map-node-card"><div class="map-arguments"><div class="map-argument-side">${nested(1)}</div></div></article></div><div class="map-side"><div class="map-worklist">Worklist</div><section class="map-transcript"><article><ol><li class="map-transcript-selected" tabindex="-1"><span>Transcript line and links</span><button>Show on map</button></li></ol></article></section></div></div><button class="map-crux-link"><span class="map-clamp">${'A long crux claim about policy, costs and the consequences for everybody '.repeat(5)}</span></button></section>`);
    const result = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('.map-edge-card .text')].map(e => e.getBoundingClientRect());
      const clamp = document.querySelector('.map-clamp');
      const transcript = document.querySelector('.map-transcript');
      const line = document.querySelector('.map-transcript-selected');
      const card = document.querySelector('.map-node-card');
      return { widths: boxes.map(b => b.width), clampHeight: clamp.getBoundingClientRect().height, clampLine: parseFloat(getComputedStyle(clamp).lineHeight) || 19, transcriptBottom: transcript.getBoundingClientRect().bottom, lineOutline: getComputedStyle(line).outlineStyle, lineGap: line.getBoundingClientRect().width - line.querySelector('button').getBoundingClientRect().width, animation: getComputedStyle(card).animationName };
    });
    if (result.widths.length !== 6 || result.widths.some(x => x < 200)) throw new Error(`${width}px: nested text widths ${result.widths}`);
    if (result.clampHeight > result.clampLine * 2 + 2) throw new Error(`${width}px: crux exceeds two lines`);
    if (result.transcriptBottom > 800) throw new Error(`${width}px: transcript cut off`);
    if (result.lineOutline !== 'solid' || result.lineGap < 16) throw new Error(`${width}px: selected line frame touches links`);
    if (result.animation !== 'none') throw new Error(`${width}px: reduced motion still animates`);
    console.log(`${width}px layout passed`, result.widths);
    await page.close();
  }
} finally { await browser.close(); }
