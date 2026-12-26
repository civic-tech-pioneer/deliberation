/** S631 detail persistence and stance event order (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
import App from './App';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = (credence: number) => ({ id: 'r', text: 'Plant shade trees', kind: 'claim', polarity: null, source: null, target: null, credence, settled: true, raised: true });
const stance = { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 720, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:stance' };
const events = [
  { type: 'event', function: 'changed', args: { space: 'demo', question: 'q' } },
  { type: 'event', function: 'changed', args: { space: 'demo', question: 'q' } },
  { type: 'changed' },
];
const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

it.each(orders.map(order => ({ order })))('S631 AC1 F-PAG-4 F-PAG-5 keeps detail across event order $order and reply', async ({ order }) => {
  let handler: (event: typeof events[number]) => void = () => {};
  let stated = false;
  let release: (() => void) | undefined;
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root(stated ? 720 : 500)] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: stated ? 720 : 500, settled: true, semantics: 'dfquad-1', entries: stated ? [stance] : [], arguments: [] } };
    if (name === 'api.stance') { stated = true; await new Promise<void>(resolve => { release = resolve; }); return { ok: 's1' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn((h: typeof handler) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail') as HTMLElement;
  const slider = panel.querySelector('#detail-stance') as HTMLInputElement;
  slider.value = '720'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  const button = Array.from(panel.querySelectorAll('button')).find(row => row.textContent === 'State your stance') as HTMLButtonElement;
  button.click();
  await vi.waitFor(() => expect(release).toBeDefined());
  handler(events[order[0]]); release!(); handler(events[order[1]]); handler(events[order[2]]);
  await vi.waitFor(() => expect(panel.textContent).toContain('Credence 72.0%'));
  expect(host.querySelector('.map-detail')).toBe(panel);
  expect(panel.querySelector('#detail-stance')).toBe(slider);
  expect(slider.value).toBe('720');
  expect(panel.textContent).toContain('Retract');
  expect(panel.textContent).toContain('Your stance counts now');
  expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
  dispose();
});

it('S631 AC1 F-PAG-4 refresh keeps a half-moved slider and focus', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let credence = 500;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => name === 'api.map' ? { ok: { question: 'q', nodes: [root(credence)] } } : name === 'api.inspect-question' ? { ok: { id: args.node, base: 500, credence, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } } : { ok: [] }), on: vi.fn(h => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail') as HTMLElement;
  const slider = panel.querySelector('#detail-stance') as HTMLInputElement;
  slider.focus(); slider.value = '630'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  credence = 610; handler({ type: 'changed' });
  await vi.waitFor(() => expect(panel.textContent).toContain('Credence 61.0%'));
  expect(host.querySelector('.map-detail')).toBe(panel);
  expect(document.activeElement).toBe(slider);
  expect(slider.value).toBe('630');
});

it('S631 AC1 F-PAG-4 keeps the detail mounted through the real App refresh path', async () => {
  history.replaceState(null, '', '/?space=demo&question=q');
  const handlers: ((event: typeof events[number]) => void)[] = [];
  let stated = false;
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.list') return { ok: [{ id: 'q', subject: 's1', title: 'Shade trees', roots: [], creator: 'page', state: 'exploring', budget: { claims: 4, rounds: 1 } }] };
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root(stated ? 720 : 500)] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: stated ? 720 : 500, settled: true, semantics: 'dfquad-1', entries: stated ? [stance] : [], arguments: [] } };
    if (name === 'api.stance') { stated = true; return { ok: 's1' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <App />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail');
  (Array.from(panel!.querySelectorAll('button')).find(row => row.textContent === 'State your stance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(panel!.textContent).toContain('Your stance counts now'));
  for (const event of events) handlers.forEach(handler => handler(event));
  await vi.waitFor(() => expect(panel!.textContent).toContain('Credence 72.0%'));
  expect(host.querySelector('.map-detail')).toBe(panel);
  dispose();
  history.replaceState(null, '', '/');
});
