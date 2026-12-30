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
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: entries(args.node), arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="pool" question="q" />, host);
  return host;
};
it('regress_S309_live_proposer_not_labelled_recorded_demo', async () => {
  const live = 'local/deliberation:pool:caller:local/deliberation;operation:raise-claim;role-result:a:14%3Bsession:mock-1';
  const host = mount([claim('r', 'Should the pool stay open?'), claim('c', 'Evening swimmers need access'), edge('e', 'c', 'r', 'support')],
    node => node === 'c' ? [raise('agent:local/deliberation', live)] : []);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  expect(host.querySelector('.map-grid')?.textContent).not.toContain('Raised by');
  expect(host.querySelector('.map-grid')?.textContent).not.toContain('recorded demo');
});
it('regress_S309_retracted_claim_leaves_no_unknown_claim_in_worklist', async () => {
  const host = mount([claim('r', 'Should our street plant shade trees?'), edge('e', 'c', 'r', 'attack')], () => [],
    [{ kind: 'stance', node: 'r', priority: 0, detail: 'No current stance' }, { kind: 'stance', node: 'e', priority: 0, detail: 'No current stance' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist')?.textContent).toContain('Needs a stance'));
  expect(host.textContent).not.toContain('Unknown claim');
});

it('s309_dead_edge_hides_its_reply_and_crux_but_keeps_live_work', async () => {
  const host = mount([claim('r', 'Plant trees'), edge('dead', 'gone', 'r', 'attack'), edge('reply', 'r', 'dead', 'support')], () => [],
    [{ kind: 'crux', node: 'r', priority: 1, detail: 'Live root' }, { kind: 'crux', node: 'reply', priority: 1, detail: 'Dead reply' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist')?.textContent).toContain('Live root'));
  expect(host.querySelector('.map-worklist')?.textContent).not.toContain('Dead reply');
  expect(host.querySelectorAll('.map-edge-card')).toHaveLength(0);
  expect(host.querySelector('.map-worklist button')?.textContent).toBe('Take item');
});

it('s309_live_proposer_result_cannot_be_retracted_as_own_page_raise', async () => {
  const live = 'local/deliberation:pool:caller:local/deliberation;operation:raise-claim;role-result:a:14%3Bsession:mock-1';
  const host = mount([claim('r', 'Plant trees')], () => [raise('agent:local/deliberation', live)]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(host.querySelector('.map-detail')?.textContent).not.toContain('Retract page raise');
});
