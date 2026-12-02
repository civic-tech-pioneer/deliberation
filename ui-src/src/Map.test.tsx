/** Live map acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
it('ac1_live_map_page shows edge cards, animated bars and current-only inspection', async () => {
  const calls: string[] = [];
  window.watane = { call: vi.fn(async name => {
    calls.push(name);
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [{ id: 'r1', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 700, settled: false, raised: true }, { id: 'e1', text: 'supports', kind: 'edge', polarity: 'support', source: 'c1', target: 'r1', credence: 800, settled: true, raised: true }] } };
    if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': 700, semantics: 'dfquad-1', settled: false, 'judge-disagrees': false }] };
    if (name === 'api.cruxes') return { ok: [{ node: 'r1', voi: 0.4, sway: 0.2 }] };
    if (name === 'api.inspect') return { ok: { id: 'e1', base: 500, credence: 800, settled: true, semantics: 'dfquad-1', entries: [{ author: 'alice', voice: 'person:alice', kind: 'stance', 'per-mille': 800, basis: 'opinion', state: 'current', provenance: 'Alice' }], arguments: [] } };
    return { ok: null };
  }), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map space="demo" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-edge-card')).not.toBeNull());
  expect(host.querySelector('.map-edge-card .map-connector')?.textContent).toContain('supports');
  expect(host.querySelector('.map-credence-fill')).not.toBeNull();
  expect(host.querySelector('.map-credence-fill')?.getAttribute('style')).toContain('width: 70%');
  expect(host.textContent).toContain('Crux');
  (host.querySelector('.map-edge-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('Current entries only'));
  expect(calls).toContain('api.inspect');
});

it('ac2_bare_changed_event_reloads_map', async () => {
  let handler: ((event: { type: string }) => void) | undefined;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [] } };
    if (name === 'api.answer' || name === 'api.cruxes' || name === 'api.worklist') return { ok: [] };
    return { ok: null };
  });
  window.watane = { call, on: vi.fn((callback: (event: { type: string }) => void) => { handler = callback; }) };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map space="demo" question="q1" />, host);
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.map')).toHaveLength(1));
  handler?.({ type: 'changed' });
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.map')).toHaveLength(2));
});
