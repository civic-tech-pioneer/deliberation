/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
import { readableError } from './readableError';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Should our street plant shade trees?', kind: 'claim', polarity: null, source: null, target: null, credence: 650, settled: true, raised: true };
const mount = (entries: unknown[], nodes: unknown[] = [root], state = 'exploring', worklist: unknown[] = []) => {
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes } };
    if (name === 'api.worklist') return { ok: worklist };
    if (name === 'api.inspect') return { ok: { id: args.node, base: 650, credence: 650, settled: true, semantics: 'dfquad-1', entries, arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map space="demo" question="q" state={state} />, host);
  return host;
};
it('regress_S309_recorded_proposer_raise_is_not_labelled_you', async () => {
  const host = mount([{ author: 'self', voice: 'agent:local/deliberation/proposer-claim/proposer', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:recorded' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-raisers')?.textContent).toContain('Raised by'));
  expect(host.querySelector('.map-raisers')?.textContent).not.toContain('Raised by you');
});
it('regress_S309_demo_materialized_node_is_not_yours_to_retract', async () => {
  const host = mount([{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim;role-result:a:3' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-raisers')?.textContent).toContain('Raised by'));
  expect(host.querySelector('.map-raisers')?.textContent).not.toContain('Raised by you');
  (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Inspect') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('Current entries only'));
  expect(Array.from(host.querySelectorAll('button')).some(b => b.textContent === 'Retract my raise')).toBe(false);
});
it('regress_S309_retracted_claim_leaves_no_unknown_argument', async () => {
  const edge = { ...root, id: 'e', text: 'attack', kind: 'edge', polarity: 'attack', source: 'gone', target: 'r', credence: 750 };
  const host = mount([], [root, edge]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(host.textContent).not.toContain('Unknown claim');
});
it('regress_S309_session_refused_line_reads_true_before_the_cap', () => {
  expect(readableError('proposer skipped: session_refused')).not.toMatch(/tried up to three times and stopped/i);
});
it.each(['stopped', 'archived'])('regress_S309_%s_proposer_off_line_does_not_claim_role_is_off_now', async state => {
  const host = mount([], [], state, [{ kind: 'failure', node: 'q', priority: 0, detail: 'proposer skipped: role_disabled' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-failures')).not.toBeNull());
  expect(host.querySelector('.map-failures')?.textContent).not.toMatch(/The proposer is off for this space/);
});
