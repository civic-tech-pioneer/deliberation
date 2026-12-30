/** S331 r2 review regression: nested argument cards keep a readable line beside the worklist (design/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
import mapCss from './Map.css?raw';
import pageCss from './styles.css?raw';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

// jsdom lays nothing out, so the width comes from a box model over the shipped declarations: the board
// at each viewport, the node card, the argument grid, then each reply level down to the sixth.
type Block = { media: string | null; selectors: string[]; body: string };
const blocks = (css: string): Block[] => {
  const out: Block[] = []; const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const walk = (text: string, media: string | null) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i); if (open < 0) break;
      const head = text.slice(i, open).trim(); let depth = 1, j = open + 1;
      while (depth > 0 && j < text.length) { if (text[j] === '{') depth++; else if (text[j] === '}') depth--; j++; }
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith('@media')) walk(body, head.slice(6).trim());
      else if (!head.startsWith('@')) out.push({ media, selectors: head.split(',').map(s => s.trim().replace(/\s+/g, ' ')), body });
      i = j;
    }
  };
  walk(code, null); return out;
};
const all = blocks(pageCss + '\n' + mapCss);
const matches = (media: string | null, width: number) => media === null || [...media.matchAll(/\((max|min)-width: (\d+)px\)/g)].every(([, side, px]) => side === 'max' ? width <= +px : width >= +px) && !/prefers|forced/.test(media);
/** The declarations of these selectors, in source order (later wins), at this viewport. */
const declared = (width: number, ...selectors: string[]) => {
  const props: Record<string, string> = {};
  for (const block of all) if (matches(block.media, width) && block.selectors.some(s => selectors.includes(s)))
    for (const part of block.body.split(';')) { const at = part.indexOf(':'); if (at > 0) props[part.slice(0, at).trim()] = part.slice(at + 1).trim(); }
  return props;
};
const length = (value: string, vw: number): number => {
  const v = value.trim();
  if (v.startsWith('clamp(')) { const [lo, mid, hi] = v.slice(6, -1).split(',').map(x => length(x, vw)); return Math.min(hi, Math.max(lo, mid)); }
  if (v.startsWith('calc(')) return v.slice(5, -1).split(/\s+(?=[+-]\s)/).reduce((sum, term) => { const t = term.trim(); return t.startsWith('- ') ? sum - length(t.slice(2), vw) : sum + length(t.replace(/^\+ /, ''), vw); }, 0);
  if (v.startsWith('-calc(')) return -length(v.slice(1), vw);
  const n = parseFloat(v); if (Number.isNaN(n)) return 0;
  return v.endsWith('rem') ? n * 16 : v.endsWith('vw') ? n * vw / 100 : n;
};
const sides = (value: string | undefined, vw: number) => { const p = (value ?? '0').split(/\s+(?![^(]*\))/); return { left: length(p[3] ?? p[1] ?? p[0], vw), right: length(p[1] ?? p[0], vw) }; };
type Box = { left: number; right: number };
const box = (width: number, ...selectors: string[]) => {
  const d = declared(width, ...selectors); const pad = sides(d.padding, width);
  const border = (d.border ?? '').match(/^([\d.]+px)/)?.[1] ?? '0';
  const margin: Box = { left: length(d['margin-left'] ?? '0', width), right: length(d['margin-right'] ?? '0', width) };
  return {
    margin,
    border: { left: length(d['border-left']?.split(/\s+/)[0] ?? border, width), right: length(d['border-right']?.split(/\s+/)[0] ?? border, width) },
    padding: { left: d['padding-left'] ? length(d['padding-left'], width) : pad.left, right: d['padding-right'] ? length(d['padding-right'], width) : pad.right },
    columns: (d['grid-template-columns'] ?? '1fr').match(/repeat\((\d+)/)?.[1] ? +(d['grid-template-columns'].match(/repeat\((\d+)/)![1]) : 1,
    gap: length(d.gap ?? '0', width),
  };
};
const inner = (outer: number, b: ReturnType<typeof box>) => outer - b.margin.left - b.margin.right - b.border.left - b.border.right - b.padding.left - b.padding.right;
const track = (content: number, b: ReturnType<typeof box>) => (content - b.gap * (b.columns - 1)) / b.columns;

/** The width of the text box (the connector's line) of an argument card at this depth (1 = on a claim). */
const lineAt = (viewport: number, depth: number) => {
  const main = Math.min(1120, viewport) - 2 * 16;
  const board = declared(viewport, '.map-board'); const tracks = board['grid-template-columns'].split(/\s+(?![^(]*\))/);
  const claims = tracks.length > 1 ? main - length(tracks[1], viewport) - length(board.gap, viewport) : main;
  let content = inner(claims, box(viewport, 'article', '.map-grid article'));
  let grid = box(viewport, '.map-arguments');
  for (let level = 1; level <= depth; level++) {
    const nested = level === 1 ? [] : ['.map-replies .map-edge-card'];
    const card = box(viewport, 'article', '.map-grid article', '.map-edge-card', ...nested);
    content = inner(track(inner(content, grid), grid), card);
    grid = box(viewport, '.map-replies', ...(level >= 2 ? ['.map-replies .map-replies'] : []));
  }
  return content;
};

const claim = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const edge = (id: string, polarity: string, source: string, target: string) => ({ id, text: '', kind: 'edge', polarity, source, target, credence: 500, settled: true, raised: true });

it('regress_S331_r2_nested_argument_cards_keep_a_readable_line (D2.1, F-SHW-5)', async () => {
  // The page nests each reply's card inside its target's card, in .map-replies, six levels deep here.
  const nodes = [claim('r', 'Plant shade trees'), ...['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => claim(id, `Level ${i + 1} claim`)),
    edge('e1', 'support', 'a', 'r'), edge('e2', 'attack', 'b', 'e1'), edge('e3', 'attack', 'c', 'e2'), edge('e4', 'support', 'd', 'e3'), edge('e5', 'attack', 'e', 'e4'), edge('e6', 'attack', 'f', 'e5')];
  window.watane = { call: vi.fn(async (name: string) => name === 'api.map' ? { ok: { question: 'q', nodes } } : { ok: [] }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-grid > .map-node-card')[0]?.querySelectorAll('.map-edge-card')).toHaveLength(6));
  const deepest = Array.from(host.querySelectorAll('.map-edge-card')).find(card => card.querySelector('.map-connector span')?.textContent === 'Level 6 claim')!;
  const chain: string[] = []; for (let el: Element | null = deepest; el && !el.classList.contains('map-grid'); el = el.parentElement) if (/map-(edge-card|replies|arguments|node-card)/.test(el.className)) chain.push(el.className.match(/map-(edge-card|replies|arguments|node-card)/)![0]);
  expect(chain.reverse()).toEqual(['map-node-card', 'map-arguments', 'map-edge-card', ...Array(5).fill(['map-replies', 'map-edge-card']).flat()]);
  // The worklist stays beside the claims at 1280 (outcome 1); every depth keeps at least 200 px (about 25 characters).
  expect(declared(1280, '.map-board')['grid-template-columns']).toMatch(/22rem$/);
  for (const viewport of [375, 1280]) for (let depth = 1; depth <= 6; depth++)
    expect({ viewport, depth, line: Math.round(lineAt(viewport, depth)) }).toEqual({ viewport, depth, line: expect.toSatisfy((px: number) => px >= 200) });
});
