/** S328 acceptance: a node you can read, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
import mapCss from './Map.css?raw';
import tokensCss from './kit/tokens.css?raw';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
type Row = { id: string; text: string; kind: string; polarity: string | null; source: string | null; target: string | null; credence: number; settled: boolean; raised: boolean };
const claim = (id: string, text: string, credence = 500): Row => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence, settled: true, raised: true });
const edge = (id: string, polarity: 'support' | 'attack', source: string, target: string, credence = 500): Row => ({ id, text: '', kind: 'edge', polarity, source, target, credence, settled: true, raised: true });
const entry = (voice: string, kind: string, perMille: number, basis = 'opinion', provenance = 'local/deliberation:s:self') => ({ author: voice === 'self' ? 'self' : voice.replace(/^person:/, ''), voice, kind: `local/deliberation#deliberation.${kind}`, 'per-mille': perMille, basis, state: 'stated', provenance });
const mount = (nodes: Row[], options: { entries?: (node: string) => unknown[]; cruxes?: unknown[]; worklist?: unknown[] } = {}) => {
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes } };
    if (name === 'api.cruxes') return { ok: options.cruxes ?? [] };
    if (name === 'api.worklist') return { ok: options.worklist ?? [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: options.entries?.(args.node) ?? [], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  return host;
};
const open = async (host: HTMLElement, button: () => HTMLButtonElement | undefined) => {
  await vi.waitFor(() => expect(button()).toBeDefined());
  button()!.click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
};

it('S328-1 ac1 F-CRD-5 the opened node shows each stance and impression value with author, voice and basis', async () => {
  const host = mount([claim('r', 'Plant trees')], { entries: () => [
    entry('agent:local/deliberation', 'raise', 500, 'opinion', 'local/deliberation:s:caller:page;operation:raise-claim'),
    entry('person:alice', 'stance', 650),
    entry('agent:local/deliberation', 'impression', 420, 'assessment', 'local/deliberation:s:judge:jev;participant:page'),
  ] });
  await open(host, () => host.querySelector('.map-node-card button') as HTMLButtonElement ?? undefined);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-detail-attitudes tbody tr')).toHaveLength(2));
  expect(host.querySelector('.map-detail-attitudes thead th')?.textContent).toBe('Value');
  const rows = Array.from(host.querySelectorAll('.map-detail-attitudes tbody tr')) as HTMLTableRowElement[];
  // F-CRD-5: value, author and voice, basis for each stance and impression; the raise is not a row.
  expect(rows.map(row => [row.cells[0].textContent, row.cells[1].textContent, row.cells[2].textContent])).toEqual([
    ['65.0% · stance', 'alicePerson · person:alice', 'opinion'],
    ['42.0% · impression', 'judge (Jev) for youAgent voice · agent:local/deliberation', 'assessment'],
  ]);
  expect(rows[1].querySelector('.kit-voice-mark-agent')).not.toBeNull();
  // F-PAG-4: each row's state, provenance and history too (P1.2).
  expect(rows.map(row => [row.cells[3].textContent, row.cells[4].textContent, row.cells[5].textContent])).toEqual([
    ['stated', 'Recorded by Deliberation', 'Current only'],
    ['stated', 'Jev judged for a participant', 'Current only'],
  ]);
  // The subject is not repeated in each row (S314 #71): the heading names it.
  expect(host.querySelector('.map-detail-attitudes tbody')?.textContent).not.toContain('Plant trees');
});

it('S328-1 ac2 F-CRD-5 the compact table labels the value at phone width', () => {
  const code = mapCss.replace(/\/\*[\s\S]*?\*\//g, '');
  expect(code).not.toMatch(/\.map-detail-attitudes (th|td):first-child[^{]*\{\s*display:\s*none/);
  expect(code).toMatch(/@media \(max-width: 480px\)[\s\S]*\.map-detail-attitudes td:nth-child\(1\)::before \{ content: 'Value: '/);
});

it('S328-1 ac3 a disputed link reads in brackets wherever the page names it', async () => {
  const nodes = [claim('r', 'Root'), claim('a', 'Costs are low'), claim('b', 'Miscounted'), edge('e1', 'support', 'a', 'r'), edge('e2', 'attack', 'b', 'e1')];
  const host = mount(nodes, { cruxes: [{ node: 'e2', voi: 0.2, sway: 0.1 }], worklist: [{ kind: 'stance', node: 'e2', priority: 1, detail: 'No current stance' }] });
  const wording = 'Miscounted argues against [Costs are low supports Root]';
  await vi.waitFor(() => expect(host.querySelector('section[aria-label="Cruxes"] button')?.textContent).toBe(wording));
  const nested = Array.from(host.querySelectorAll('.map-connector')).map(c => c.textContent).find(t => t?.startsWith('Miscounted'));
  expect(nested).toBe('Miscountedargues against[Costs are low supports Root]');
  expect(host.querySelector('.map-worklist strong')?.textContent).toBe(wording);
  expect(Array.from(host.querySelectorAll('#stance-node option')).map(o => o.textContent)).toContain(wording);
  (host.querySelector('section[aria-label="Cruxes"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail h3')?.textContent).toBe(`Inside ${wording}`));
});

it('S328-2 ac1 F-SHW-D1 F-CRD-5 each claim counts its arguments for and against, each side ordered by weight', async () => {
  const nodes = [claim('r', 'Plant trees'), claim('a', 'Shade', 900), claim('b', 'Birds', 400), claim('c', 'Cost', 700), claim('lone', 'Lonely claim'), claim('x', 'Attacked claim'),
    edge('e1', 'support', 'b', 'r', 900), edge('e2', 'support', 'a', 'r', 900), edge('e3', 'attack', 'c', 'r'), edge('e4', 'attack', 'c', 'x'), edge('e5', 'attack', 'b', 'e2')];
  const host = mount(nodes);
  const card = (text: string) => Array.from(host.querySelectorAll('.map-node-card')).find(node => node.querySelector('.map-card-heading strong')?.textContent === text)!;
  await vi.waitFor(() => expect(card('Plant trees').querySelector('.map-argument-count')?.textContent).toBe('2 for, 1 against'));
  expect(card('Attacked claim').querySelector('.map-argument-count')?.textContent).toBe('0 for, 1 against');
  expect(card('Lonely claim').querySelector('.map-argument-count')).toBeNull();
  // Ordered by weight: Shade (0.9 × 0.9) before Birds (0.9 × 0.4); replies nested under what they answer, with their own count.
  expect(Array.from(card('Plant trees').querySelectorAll('.map-arguments > .map-support > .map-edge-card > .map-connector')).map(c => c.firstChild?.textContent)).toEqual(['Shade', 'Birds']);
  const shade = card('Plant trees').querySelector('.map-arguments > .map-support > .map-edge-card')!;
  expect(shade.querySelector(':scope > .map-replies > .map-argument-count')?.textContent).toBe('0 for, 1 against');
  expect(shade.querySelector(':scope > .map-replies .map-attack .map-connector')?.textContent).toBe('Birdsargues against[Shade supports Plant trees]');
});

it('S328-2 ac2 an edge crux is clamped to two lines and keeps its full wording', async () => {
  const nodes = [claim('r', 'Root'), claim('a', 'Costs are low'), edge('e1', 'support', 'a', 'r')];
  const host = mount(nodes, { cruxes: [{ node: 'e1', voi: 0.2, sway: 0.1 }] });
  await vi.waitFor(() => expect(host.querySelector('section[aria-label="Cruxes"] button')).not.toBeNull());
  const button = host.querySelector('section[aria-label="Cruxes"] button') as HTMLButtonElement;
  expect(button.textContent).toBe('Costs are low supports Root');
  expect(button.title).toBe('Costs are low supports Root');
  expect(button.querySelector('.map-clamp')?.textContent).toBe('Costs are low supports Root');
  const code = mapCss.replace(/\/\*[\s\S]*?\*\//g, '');
  expect(code).toMatch(/\.map-clamp \{[^}]*-webkit-line-clamp: 2;[^}]*overflow: hidden;/);
});

it('S328-2 ac2 a long edge crux keeps its full wording as title and accessible name (P1.1)', async () => {
  const long = (words: string) => `${words} `.repeat(6).trim();
  const nodes = [claim('r', long('The city should plant more street trees')), claim('a', long('Costs are lower than the stormwater saved')), claim('b', long('The maintenance budget was miscounted')), edge('e1', 'support', 'a', 'r'), edge('e2', 'attack', 'b', 'e1')];
  const host = mount(nodes, { cruxes: [{ node: 'e2', voi: 0.2, sway: 0.1 }] });
  const wording = `${long('The maintenance budget was miscounted')} argues against [${long('Costs are lower than the stormwater saved')} supports ${long('The city should plant more street trees')}]`;
  await vi.waitFor(() => expect(host.querySelector('section[aria-label="Cruxes"] button')).not.toBeNull());
  const button = host.querySelector('section[aria-label="Cruxes"] button') as HTMLButtonElement;
  // The clamp hides lines, not words: the title and the name (the button's text, no aria-label) hold all of it.
  expect(button.title).toBe(wording);
  expect(button.getAttribute('aria-label')).toBeNull();
  expect(button.textContent).toBe(wording);
  expect(button.querySelector('.map-clamp')?.textContent).toBe(wording);
});

it('S328-3 ac1 F-STN-2 F-SHW-7 each card names its raiser with a voice mark, person and agent apart by shape', async () => {
  const nodes = [claim('r', 'Plant trees'), claim('a', 'Shade'), edge('e1', 'support', 'a', 'r')];
  const host = mount(nodes, { entries: node => node === 'e1'
    ? [entry('agent:preview', 'raise', 500, 'opinion', 'local/deliberation:s:caller:agent:preview;operation:raise-edge')]
    : [entry('person:alice', 'raise', 500, 'opinion', 'local/deliberation:s:caller:alice;operation:raise-claim')] });
  const card = () => Array.from(host.querySelectorAll('.map-node-card')).find(node => node.querySelector('.map-card-heading strong')?.textContent === 'Plant trees')!;
  await vi.waitFor(() => expect(card().querySelector(':scope > .map-raisers')?.textContent?.trim()).toBe('Raised by alice'));
  // F-SHW-7: the mark's class (round or dashed square) and its name tell the voices apart, not colour.
  const person = card().querySelector(':scope > .map-raisers .kit-voice-mark')!;
  expect(person.classList.contains('kit-voice-mark-person')).toBe(true);
  expect(person.getAttribute('aria-label')).toBe('Person voice');
  const agent = card().querySelector('.map-edge-card > .map-raisers .kit-voice-mark')!;
  expect(card().querySelector('.map-edge-card > .map-raisers')?.textContent?.trim()).toBe('Raised by agent (preview)');
  expect(agent.classList.contains('kit-voice-mark-agent')).toBe(true);
  expect(agent.getAttribute('aria-label')).toBe('Agent voice');
  // F-STN-2: a raise gives no stance; the card shows no stance value from it.
  (card().querySelector('button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(host.querySelectorAll('.map-detail-attitudes tbody tr')).toHaveLength(0);
});

it('S328-3 ac2 the page stops its motion under reduced motion and draws only kit colours', () => {
  const code = mapCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const reduced = /@media \(prefers-reduced-motion: reduce\) \{([^\n]*)\}/.exec(code)?.[1] ?? '';
  expect(reduced).toMatch(/\.map-credence-fill \{ transition: none; \}/);
  expect(reduced).toMatch(/\.map-node-card, \.map-edge-card \{ animation: none; \}/);
  expect(reduced).toMatch(/\.map-mover \{ box-shadow: none; \}/);
  expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
});

it('S328 r1 D1.1 F-CRD-5 each attitude appears once, in the table, with its actions on its own row', async () => {
  const host = mount([claim('r', 'Plant trees')], { entries: () => [
    entry('person:alice', 'stance', 650),
    { ...entry('agent:local/deliberation', 'stance', 700), author: 'self', state: 'draft', provenance: 'local/deliberation:s:caller:page;operation:stance' },
    { ...entry('self', 'stance', 400), provenance: 'local/deliberation:s:agent-assisted:a:1' },
  ] });
  await open(host, () => host.querySelector('.map-node-card button') as HTMLButtonElement ?? undefined);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-detail-attitudes tbody tr')).toHaveLength(3));
  const detail = host.querySelector('.map-detail')!;
  expect(detail.querySelector('.map-attitude-values')).toBeNull();
  for (const value of ['65.0%', '70.0%', '40.0%']) expect(detail.querySelector('.map-detail-attitudes')!.textContent!.split(value)).toHaveLength(2);
  expect(detail.querySelector('label[for="detail-stance"]')?.textContent).toContain('40.0%');
  const rows = Array.from(host.querySelectorAll('.map-detail-attitudes tbody tr')) as HTMLTableRowElement[];
  expect(rows.map(row => Array.from(row.querySelectorAll('a')).map(link => link.textContent))).toEqual([[], ['Drop this draft in Attitudes'], []]);
  expect(rows[2].querySelector('button')?.textContent).toBe('Retract');
  expect(host.querySelectorAll('.map-detail a')).toHaveLength(1);
});

it('S328 r1 D1.2 the detail text takes the inset of the kit card beside it, inside the page gutter', () => {
  const code = mapCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const kit = /\.kit-table-scroll \{[^}]*padding: (\d+px)/.exec(tokensCss)?.[1];
  expect(kit).toBe('16px');
  expect(code).toMatch(new RegExp(`\\.map-detail \\{[^}]*padding-inline: ${kit};`));
  expect(code).toMatch(new RegExp(`\\.map-detail-attitudes \\{[^}]*margin-inline: -${kit};`));
  expect(code).toMatch(/\.map-detail a \{[^}]*overflow-wrap: anywhere;/);
});
