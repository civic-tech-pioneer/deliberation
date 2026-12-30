/** S630 round 2 page feedback regressions (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const node = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const root = node('r', 'Plant shade trees');
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

it('regress_S630_read_error_clears_on_good_refresh', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let failMap = true;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return failMap ? { err: 'busy' } : { ok: { question: 'q', nodes: [root] } };
    if (name.startsWith('api.inspect')) return { ok: { id: 'r', entries: [], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn((h: typeof handler) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('p.error')).not.toBeNull());
  failMap = false; handler({ type: 'changed' });
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.map').length).toBeGreaterThan(1));
  await wait(100);
  expect(host.querySelector('p.error')?.textContent ?? null).toBeNull();
});

it('S630 r2 P2.1 empty claim message survives a good refresh', async () => {
  let handler: (event: { type: string }) => void = () => {};
  window.watane = { call: vi.fn(async (name: string) => name === 'api.map' ? { ok: { question: 'q', nodes: [root] } } : name === 'api.inspect-question' ? { ok: { id: 'r', entries: [], arguments: [] } } : { ok: [] }), on: vi.fn((h: typeof handler) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#claim-text')).not.toBeNull());
  (host.querySelector('#claim-text') as HTMLTextAreaElement).form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  expect(host.querySelector('p.error')?.textContent).toContain('Enter a claim before raising it.');
  handler({ type: 'changed' });
  await wait(100);
  expect(host.querySelector('p.error')?.textContent).toContain('Enter a claim before raising it.');
});

it('regress_S630_counts_now_survives_change', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let stated = false;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [{ ...root, credence: stated ? 720 : 500 }] } };
    if (name === 'api.stance') { stated = true; queueMicrotask(() => handler({ type: 'changed' })); return { ok: 's1' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn((h: typeof handler) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="r"]')).not.toBeNull());
  const selected = host.querySelector('#stance-node') as HTMLSelectElement;
  selected.value = 'r'; selected.dispatchEvent(new Event('change', { bubbles: true }));
  selected.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.stance', expect.anything()));
  await wait(300);
  expect(host.textContent).toContain('Your stance counts now');
});

it('S630 r2 P2.2 a new page action clears the stance confirmation', async () => {
  const call = vi.fn(async (name: string) => name === 'api.map' ? { ok: { question: 'q', nodes: [root] } } : name === 'api.stance' ? { ok: 's1' } : name === 'api.inspect-question' ? { ok: { id: 'r', entries: [], arguments: [] } } : { ok: [] });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="r"]')).not.toBeNull());
  const selected = host.querySelector('#stance-node') as HTMLSelectElement;
  selected.value = 'r'; selected.dispatchEvent(new Event('change', { bubbles: true }));
  selected.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.textContent).toContain('Your stance counts now'));
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).not.toContain('Your stance counts now'));
});

it('S630 r2 R2.1 shared-space stance waits for confirmation', async () => {
  const call = vi.fn(async (name: string) => name === 'api.map' ? { ok: { question: 'q', nodes: [root] } } : name === 'api.worklist' ? { ok: [{ kind: 'stance', node: 'r', priority: 1, detail: 'Needs stance' }] } : name === 'api.stance' ? { ok: 'draft-1' } : { ok: [] });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="shared:demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="r"]')).not.toBeNull());
  const selected = host.querySelector('#stance-node') as HTMLSelectElement;
  selected.value = 'r'; selected.dispatchEvent(new Event('change', { bubbles: true }));
  selected.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.textContent).toContain('Your stance is pending confirmation in Attitudes.'));
  expect(host.textContent).not.toContain('Your stance counts now');
  expect(call).toHaveBeenCalledWith('api.stance', { space: 'shared:demo', node: 'r', 'per-mille': 500, basis: 'opinion', mode: 'own' });
  (host.querySelector('.kit-worklist button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-taken button')).not.toBeNull());
  (host.querySelector('.map-taken button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-taken')?.textContent).toContain('Your stance is pending confirmation in Attitudes.'));
});

it('S630 r2 P2.3 draft warning names each matching node and follows the taken item', async () => {
  const nodes = [node('r', 'Trees cool streets'), node('s', 'Roots break pavements'), node('t', 'Shade saves energy')];
  const stance = { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 730, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:stance' };
  const draft = { ...stance, voice: 'agent:local/deliberation', state: 'draft' };
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes } };
    if (name === 'api.worklist') return { ok: nodes.map(row => ({ kind: 'confirm', node: row.id, priority: 1, detail: 'Confirm in Attitudes' })) };
    if (name === 'api.inspect-question') return { ok: { id: args.node, entries: args.node === 's' ? [draft] : [stance, draft], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-draft-warning')).toHaveLength(2));
  const warning = Array.from(host.querySelectorAll('.map-draft-warning')).map(row => row.textContent);
  expect(warning[0]).toContain('Trees cool streets');
  expect(warning[1]).toContain('Shade saves energy');
  expect(warning.join(' ')).not.toContain('Roots break pavements');
  (host.querySelectorAll('.kit-worklist button')[0] as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-taken')?.textContent).toContain('Trees cool streets'));
  expect(host.querySelector('.map-taken .map-draft-warning')?.textContent).toContain('replace your current stance');
});
