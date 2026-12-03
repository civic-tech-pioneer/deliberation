/** S309 round-2 regressions, owned by design/TECHNICAL.md sections 5–6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const claim = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const edge = (id: string, source: string, target: string, polarity: 'support' | 'attack') => ({ id, text: polarity, kind: 'edge', polarity, source, target, credence: 750, settled: true, raised: true });
const raise = (voice: string, provenance: string) => ({ author: 'self', voice, kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance });
const mount = (nodes: unknown[], entries: (node: string) => unknown[], worklist: unknown[] = []) => {
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes } };
    if (name === 'api.worklist') return { ok: worklist };
    if (name === 'api.inspect') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: entries(args.node), arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map space="pool" question="q" />, host);
  return host;
};
it('regress_S309_live_proposer_not_labelled_recorded_demo', async () => {
  const live = 'local/deliberation:pool:caller:local/deliberation;operation:raise-claim;role-result:a:14%3Bsession:mock-1';
  const host = mount([claim('r', 'Should the pool stay open?'), claim('c', 'Evening swimmers need access'), edge('e', 'c', 'r', 'support')],
    node => node === 'c' ? [raise('agent:local/deliberation', live)] : []);
  await vi.waitFor(() => expect(host.querySelector('.map-raisers span')).not.toBeNull());
  expect(host.querySelector('.map-grid')?.textContent).toContain('Raised by');
  expect(host.querySelector('.map-grid')?.textContent).not.toContain('recorded demo');
});
it('regress_S309_retracted_claim_leaves_no_unknown_claim_in_worklist', async () => {
  const host = mount([claim('r', 'Should our street plant shade trees?'), edge('e', 'c', 'r', 'attack')], () => [],
    [{ kind: 'stance', node: 'r', priority: 0, detail: 'No current stance' }, { kind: 'stance', node: 'e', priority: 0, detail: 'No current stance' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist')?.textContent).toContain('Needs a stance'));
  expect(host.textContent).not.toContain('Unknown claim');
});
