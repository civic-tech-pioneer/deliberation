/** S314 review regressions, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Should the pool stay open?', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const mount = (entries: unknown[]) => {
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries, arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s314" question="q" />, host);
  return host;
};
const inspect = async (host: HTMLElement) => {
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Inspect') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('Current entries only'));
  return host.querySelector('.map-detail')?.textContent ?? '';
};
it('regress_S314_page_draft_stance_is_not_labelled_you', async () => {
  const text = await inspect(mount([{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.stance', 'per-mille': 700, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:s314:caller:page;operation:stance' }]));
  expect(text).not.toMatch(/(^|[^a-z])you: 70\.0%/);
  expect(text).not.toContain('Your own entry');
  expect(text).toContain('Drafted from this page');
});
it('regress_S314_agent_caller_stance_is_not_your_own_entry', async () => {
  const text = await inspect(mount([{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.stance', 'per-mille': 300, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:s314:caller:agent:preview;operation:stance' }]));
  expect(text).not.toMatch(/(^|[^a-z])you: 30\.0%/);
  expect(text).not.toContain('Your own entry');
});
it('regress_S314_proposer_role_output_is_not_a_raiser_of_the_asked_node', async () => {
  const host = mount([{ author: 'self', voice: 'agent:local/deliberation/proposer-claim/proposer', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:s314-role:session:mock-1' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(host.querySelector('.map-raisers')?.textContent ?? '').not.toContain('Raised by');
});
it.each([
  ['person:alice', 'Raised by alice'],
  ['agent:other', 'Raised by agent (other)'],
])('s314_voice_%s_takes_priority_over_caller', async (voice, expected) => {
  const host = mount([{ author: 'self', voice, kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:s314:caller:page;operation:raise-claim' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-raisers')?.textContent).toContain(expected));
});

it('s316_ac2_current_page_and_confirmed_attitudes_labels_are_readable', async () => {
  const text = await inspect(mount([
    { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.stance', 'per-mille': 700, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:s314:caller:page;operation:stance' },
    { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 600, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:s314:agent-assisted:abc' },
  ]));
  expect(text).toContain('From this page');
  expect(text).toContain('Agent-assisted draft confirmed in Attitudes');
  expect(text).not.toContain('agent-assisted:abc');
});

it('s316_ac2_unknown_source_does_not_show_raw_provenance', async () => {
  const text = await inspect(mount([{ author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 600, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:s314:weird;source:x' }]));
  expect(text).toContain('Recorded by Deliberation');
  expect(text).not.toContain('weird;source:x');
});
