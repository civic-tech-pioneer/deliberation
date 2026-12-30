/** S320 regression: an edge-on-edge target reads as the link it disputes, design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
afterEach(() => { document.body.innerHTML = ''; });
const n = (id: string, text: string, kind: string, polarity: string | null, source: string | null, target: string | null) => ({ id, text, kind, polarity, source, target, credence: 500, settled: true, raised: true });
it('regress_S320_edge_on_edge_target_reads_as_link', async () => {
  const nodes = [n('r', 'Root', 'claim', null, null, null), n('a', 'Costs are low', 'claim', null, null, null), n('b', 'Miscounted', 'claim', null, null, null), n('e1', '', 'edge', 'support', 'a', 'r'), n('e2', '', 'edge', 'attack', 'b', 'e1')];
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-connector').length).toBeGreaterThan(1));
  const nested = Array.from(host.querySelectorAll('.map-connector')).map(c => c.textContent).find(t => t?.startsWith('Miscounted'));
  expect(nested).toBe('Miscountedargues against[Costs are low supports Root]');
});
