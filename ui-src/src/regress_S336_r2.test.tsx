/** S336 r2 deputy compare regression: each proposal row's result link reads as the end of its own row (design/TECHNICAL.md section 6). @vitest-environment jsdom */
import { render } from 'solid-js/web';
import { afterEach, expect, it } from 'vitest';
import mapCss from './Map.css?raw';
import pageCss from './styles.css?raw';
import Proposals, { type ProposalRecord } from './Proposals';

let dispose = () => {};
afterEach(() => { dispose(); document.body.innerHTML = ''; });

// jsdom lays nothing out, so the cascade is read from the shipped declarations: every rule that matches
// the result link, in source order (page styles, then the map's; each later rule here is also more specific).
const rules = (css: string, media: string | null = null): { media: string | null; selectors: string[]; body: string }[] => {
  const out: { media: string | null; selectors: string[]; body: string }[] = []; const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  while (i < code.length) {
    const open = code.indexOf('{', i); if (open < 0) break;
    const head = code.slice(i, open).trim(); let depth = 1, j = open + 1;
    while (depth > 0 && j < code.length) { if (code[j] === '{') depth++; else if (code[j] === '}') depth--; j++; }
    const body = code.slice(open + 1, j - 1);
    if (head.startsWith('@media')) out.push(...rules(body, head.slice(6).trim()));
    else if (!head.startsWith('@')) out.push({ media, selectors: head.split(',').map(s => s.trim().replace(/\s+/g, ' ')), body });
    i = j;
  }
  return out;
};
const applies = (media: string | null, width: number, scheme: 'light' | 'dark') => media === null
  || ([...media.matchAll(/\((max|min)-width: (\d+)px\)/g)].every(([, side, px]) => side === 'max' ? width <= +px : width >= +px)
    && [...media.matchAll(/prefers-color-scheme: (\w+)/g)].every(([, s]) => s === scheme) && !/reduced|forced|hover/.test(media));
const declared = (width: number, scheme: 'light' | 'dark', selectors: string[]) => {
  const props: Record<string, string> = {};
  for (const rule of rules(pageCss + '\n' + mapCss)) if (applies(rule.media, width, scheme) && rule.selectors.some(s => selectors.includes(s)))
    for (const part of rule.body.split(';')) { const at = part.indexOf(':'); if (at > 0) props[part.slice(0, at).trim()] = part.slice(at + 1).trim(); }
  return props;
};

it('regress_S336_r2_proposal_result_link_ends_its_row (D2.1)', async () => {
  const row: ProposalRecord = { round: 1, proposer: 'proposer-2', text: 'Street trees lower summer temperatures in dense neighbourhoods', polarity: 'attack', outcome: 'add', node: 'n2', note: '' };
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Proposals node="n1" load={async () => [row]} present={() => row.text} onOpen={() => {}} />, host);
  await new Promise(resolve => setTimeout(resolve));
  // The link is in its own row, right after the outcome, and carries the list's class context.
  const link = host.querySelector('.map-proposal-list li > .map-proposal-outcome + button.map-link');
  expect(link).not.toBeNull();
  for (const width of [375, 1280]) for (const scheme of ['light', 'dark'] as const) {
    const d = declared(width, scheme, ['button', '.map-link', '.map-proposal-list .map-link']);
    // Left-aligned with the row's text, in the row's type, and no box of its own: no border, fill, sheen or rounding.
    expect({ width, scheme, align: d['text-align'], font: d.font, border: d.border, background: d.background, shadow: d['box-shadow'], radius: d['border-radius'], padding: d.padding })
      .toEqual({ width, scheme, align: 'start', font: 'inherit', border: '0', background: 'none', shadow: 'none', radius: '0', padding: '0' });
  }
});
