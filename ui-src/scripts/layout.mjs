/** Chromium layout checks with hand-written map markup and production CSS (TECHNICAL 6). */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/Map.css', import.meta.url), 'utf8');
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
    const nested = depth => `<article class="map-edge-card"><div class="map-connector"><span>Reason at level ${depth} remains readable</span></div>${depth < 6 ? `<div class="map-replies"><div class="map-argument-side">${nested(depth + 1)}</div></div>` : ''}</article>`;
    const markup = `<section class="live-map"><div class="map-board"><div class="map-side"><div class="map-worklist">Worklist</div><section class="map-transcript"><article><ol><li class="map-transcript-selected" tabindex="-1"><strong>Speaker, turn 1</strong><span> A source line from the transcript</span><button>Open claim</button><button>Show on map</button></li></ol></article></section></div><div class="map-grid"><article class="map-node-card"><div class="map-arguments"><div class="map-argument-side">${nested(1)}</div></div></article></div></div><button class="map-crux-link"><span class="map-clamp">${'A long crux claim about policy, costs and the consequences for everybody '.repeat(5)}</span></button></section>`;
    const measure = async mutation => {
      await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;padding:16px;font:16px Arial;--kit-border:#bbb;--kit-accent:#124;--kit-danger:#a22;--kit-paper:#eee;--kit-surface:white}${css}${mutation}</style>${markup}`);
      return page.evaluate(() => {
        const widths = [...document.querySelectorAll('.map-edge-card .map-connector')].map(e => e.getBoundingClientRect().width);
        const clamp = document.querySelector('.map-clamp');
        const transcript = document.querySelector('.map-transcript');
        const line = document.querySelector('.map-transcript-selected');
        const r = line.getBoundingClientRect();
        const off = parseFloat(getComputedStyle(line).outlineOffset);
        const frameGap = Math.min(...[...line.querySelectorAll('button,a')].map(button => {
          const q = button.getBoundingClientRect();
          return Math.min(q.left - (r.left - off), (r.right + off) - q.right, q.top - (r.top - off), (r.bottom + off) - q.bottom);
        }));
        return {
          widths, clampHeight: clamp.getBoundingClientRect().height,
          clampLine: parseFloat(getComputedStyle(clamp).lineHeight) || 19,
          clipped: transcript.scrollHeight > transcript.clientHeight + 1 || transcript.getBoundingClientRect().bottom > innerHeight,
          frameGap, outlineOffset: off, lineOutline: getComputedStyle(line).outlineStyle,
          animation: getComputedStyle(document.querySelector('.map-node-card')).animationName,
        };
      });
    };
    const result = await measure('');
    if (result.widths.length !== 6 || result.widths.some(x => x < 200)) throw new Error(`${width}px: nested text widths ${result.widths}`);
    if (result.clampHeight > result.clampLine * 2 + 2) throw new Error(`${width}px: crux exceeds two lines`);
    if (result.clipped) throw new Error(`${width}px: transcript cut off`);
    if (result.lineOutline !== 'solid' || result.outlineOffset < 0 || result.frameGap < 4) throw new Error(`${width}px: selected line frame touches links (${result.frameGap}px)`);
    if (result.animation !== 'none') throw new Error(`${width}px: reduced motion still animates`);
    const badFrame = await measure('.map-transcript-selected{outline-offset:-2px}');
    if (badFrame.outlineOffset >= 0 && badFrame.frameGap >= 4) throw new Error(`${width}px: frame check missed the review mutation`);
    const badBottom = await measure('.map-transcript{max-height:40px;overflow:hidden}');
    if (!badBottom.clipped) throw new Error(`${width}px: bottom check missed the review mutation`);
    const reviewMutation = await measure('.map-transcript-selected{outline-offset:-2px} .map-transcript{max-height:40px;overflow:hidden}');
    if (reviewMutation.outlineOffset >= 0 || !reviewMutation.clipped) throw new Error(`${width}px: combined review mutation escaped`);
    console.log(`${width}px layout and mutation checks passed`, result.widths);
    await page.close();
  }
} finally { await browser.close(); }
