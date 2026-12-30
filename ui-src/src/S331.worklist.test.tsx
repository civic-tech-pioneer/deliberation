/** S331-4: the worklist in place (design/TECHNICAL.md section 6, "What to look at next"). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import mapCss from './Map.css?raw';
import Map from './Map';

const claim = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const mount = (worklist: unknown[]) => {
  const calls: { name: string; args: any }[] = [];
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    calls.push({ name, args });
    if (name === 'api.map') return { ok: { question: 'q', nodes: [claim('r', 'Plant trees'), claim('c', 'Shade cools streets')] } };
    if (name === 'api.worklist') return { ok: worklist };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    if (name === 'api.stance') return { ok: 'draft-1' };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  return { host, calls };
};

it('S331-4 ac1 F-SHW-5 the kit worklist is always visible, before the claims, with an empty state', async () => {
  const { host } = mount([]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  const aside = host.querySelector('.map-worklist aside.kit-worklist');
  expect(aside?.querySelector('h2')?.textContent).toBe('Worklist');
  expect(host.querySelector('.map-worklist')?.textContent).toContain('Nothing to do here.');
  const board = host.querySelector('.map-board')!;
  expect(board.firstElementChild?.firstElementChild?.classList.contains('map-worklist')).toBe(true);
  expect(board.querySelector('.map-grid')).not.toBeNull();
  expect(mapCss).toMatch(/@media \(min-width: 1000px\)[\s\S]*\.map-board > \.map-side \{ grid-column: 2; position: sticky/);
});

it('S331-4 ac2 F-WLS-1 crux, stance and draft items read as what the reader still has to do', async () => {
  const { host } = mount([
    { kind: 'crux', node: 'r', priority: 0.4321, detail: 'sway +0.300' },
    { kind: 'stance', node: 'c', priority: 0, detail: 'No current stance' },
    { kind: 'confirm', node: 'c', priority: 1, detail: 'Confirm this draft on the attitudes page' },
  ]);
  await vi.waitFor(() => expect(host.querySelectorAll('.kit-worklist li')).toHaveLength(3));
  const rows = Array.from(host.querySelectorAll('.kit-worklist li')).map(li => li.textContent);
  expect(rows[0]).toContain('Plant trees · Crux without your stance');
  expect(rows[0]).toContain('Priority 0.43');
  expect(rows[1]).toContain('Shade cools streets · Needs a stance');
  expect(rows[2]).toContain('Shade cools streets · Draft to confirm');
});

it('S331-4 ac3 F-SHW-5 F-PAG-5 a stance item is taken in place and states a stance', async () => {
  const { host, calls } = mount([{ kind: 'crux', node: 'r', priority: 0.4, detail: 'sway +0.300' }, { kind: 'confirm', node: 'c', priority: 1, detail: 'Confirm' }, { kind: 'impression', node: 'c', priority: 1, detail: 'Judge not available' }]);
  await vi.waitFor(() => expect(host.querySelectorAll('.kit-worklist li')).toHaveLength(3));
  const buttons = () => Array.from(host.querySelectorAll('.kit-worklist li button')) as HTMLButtonElement[];
  buttons()[0].click();
  await vi.waitFor(() => expect(host.querySelector('.map-worklist .map-taken h3')?.textContent).toBe('Crux without your stance: Plant trees'));
  await vi.waitFor(() => expect(document.activeElement).toBe(host.querySelector('.map-taken')));
  const slider = host.querySelector('#taken-stance') as HTMLInputElement;
  slider.value = '720'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('.map-taken button')).find(b => b.textContent === 'State your stance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(calls.some(c => c.name === 'api.stance' && c.args.node === 'r' && c.args['per-mille'] === 720 && c.args.mode === 'own')).toBe(true));
  await vi.waitFor(() => expect(host.querySelector('.map-taken [role="status"]')?.textContent).toContain('Your stance counts now'));
  expect(host.querySelector('.map-detail')).toBeNull();
  buttons()[1].click();
  await vi.waitFor(() => expect(host.querySelector('.map-taken h3')?.textContent).toBe('Draft to confirm: Shade cools streets'));
  expect(host.querySelector('.map-taken a')?.getAttribute('href')).toContain('space=demo#drafts');
  buttons()[2].click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail h3')?.textContent).toBe('Inside Shade cools streets'));
  expect(host.querySelector('.map-taken')).toBeNull();
});
