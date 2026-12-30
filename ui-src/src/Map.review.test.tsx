/** Round 1 review regressions for the live map, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
import { readableError } from './readableError';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Should our street plant shade trees?', kind: 'claim', polarity: null, source: null, target: null, credence: 650, settled: true, raised: true };
const mount = (entries: unknown[], nodes: unknown[] = [root], state = 'exploring', worklist: unknown[] = [], identity = 'local/deliberation') => {
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes } };
    if (name === 'api.worklist') return { ok: worklist };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 650, credence: 650, settled: true, semantics: 'dfquad-1', entries, arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity={identity} space="demo" question="q" state={state} />, host);
  return host;
};
it('S651 ac1 published voices, background source, judge and page draft retain their labels and action', async () => {
  // F-PAG-4, F-USE-1: the page uses the name supplied by its own logic.
  const identity = 'publisher-key/deliberation';
  const kind = (suffix: string) => `${identity}#deliberation.${suffix}`;
  const source = (detail: string) => `${identity}:demo:${detail}`;
  const entries = [
    { author: 'self', voice: `agent:${identity}`, kind: kind('raise'), 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: source(`caller:${identity};operation:raise-claim`) },
    { author: 'self', voice: `agent:${identity}`, kind: kind('stance'), 'per-mille': 700, basis: 'opinion', state: 'draft', provenance: source('caller:page;operation:stance') },
    { author: 'self', voice: `agent:${identity}`, kind: kind('stance'), 'per-mille': 600, basis: 'opinion', state: 'stated', provenance: source(`caller:${identity};operation:stance`) },
    { author: 'self', voice: `agent:${identity}/judge-claim/jev/judge/jev`, kind: kind('impression'), 'per-mille': 800, basis: 'assessment', state: 'stated', provenance: source('judge:jev;request:r1;participant:page') },
  ];
  const host = mount(entries, [root], 'exploring', [], identity);
  await vi.waitFor(() => expect(host.querySelector('.map-raisers')?.textContent).toContain('Raised by Deliberation (Capability)'));
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail-attitudes')?.textContent).toContain('Deliberation background task'));
  expect(host.querySelector('.map-detail-attitudes')?.textContent).toContain('judge (Jev) for you');
  expect(host.querySelector('.map-detail-attitudes')?.textContent).toContain('Drop this draft in Attitudes');
  expect(host.querySelector('.map-detail-attitudes')?.textContent).toContain(`agent:${identity}`);
});
it('regress_S309_recorded_proposer_raise_is_not_labelled_you', async () => {
  const host = mount([{ author: 'self', voice: 'agent:local/deliberation/proposer-claim/proposer', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:recorded' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  expect(host.querySelector('.map-raisers')?.textContent).not.toContain('Raised by');
});
it('regress_S309_demo_materialized_node_is_not_yours_to_retract', async () => {
  const host = mount([{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim;role-result:a:3' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  expect(host.querySelector('.map-raisers')?.textContent).not.toContain('Raised by');
  (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Inspect') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('Current entries only'));
  expect(Array.from(host.querySelectorAll('button')).some(b => b.textContent === 'Retract page raise')).toBe(false);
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

it('s309_orders_arguments_by_inspected_weight_and_shows_each_claim_raiser', async () => {
  const a = { ...root, id: 'a', text: 'Low weight', credence: 900 };
  const b = { ...root, id: 'b', text: 'High weight', credence: 300 };
  const ea = { ...root, id: 'ea', kind: 'edge', source: 'a', target: 'r', polarity: 'support', credence: 900 };
  const eb = { ...root, id: 'eb', kind: 'edge', source: 'b', target: 'r', polarity: 'support', credence: 300 };
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root, a, b, ea, eb] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [{ author: args.node, voice: `person:${args.node}`, kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: `local/deliberation:demo:caller:${args.node};operation:raise-claim` }], arguments: args.node === 'r' ? [{ edge: 'ea', source: 'a', polarity: 'support', weight: .1 }, { edge: 'eb', source: 'b', polarity: 'support', weight: .8 }] : [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card > .map-raisers').length).toBe(3));
  const cards = Array.from(host.querySelectorAll('.map-node-card'));
  expect(cards.map(card => card.querySelector(':scope > .map-raisers')?.textContent?.trim())).toEqual(['Raised by r', 'Raised by a', 'Raised by b']);
  await vi.waitFor(() => expect(Array.from(cards[0].querySelectorAll('.map-arguments > .map-support > .map-edge-card small')).map(x => x.textContent)).toEqual(['For · Weight 0.80', 'For · Weight 0.10']));
});

it('s309_detail_sends_slider_value_and_retracts_only_own_node', async () => {
  const entries = [{ author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim' }];
  const host = mount(entries, [root], 'exploring', [{ kind: 'crux', node: 'r', priority: .8, detail: 'High value of information' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist')?.textContent).toContain('Crux'));
  expect(host.querySelector('.map-worklist button')?.textContent).toBe('Take item');
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail input[type="range"]')).not.toBeNull());
  const slider = host.querySelector('.map-detail input[type="range"]') as HTMLInputElement;
  slider.value = '730'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('.map-detail button')).find(b => b.textContent === 'State your stance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(vi.mocked(window.watane.call)).toHaveBeenCalledWith('api.stance', { space: 'demo', node: 'r', 'per-mille': 730, basis: 'opinion', mode: 'own' }));
  await vi.waitFor(() => expect((Array.from(host.querySelectorAll('.map-detail button')).find(b => b.textContent === 'Retract raise') as HTMLButtonElement).getAttribute('aria-disabled')).toBe('false'));
  (Array.from(host.querySelectorAll('.map-detail button')).find(b => b.textContent === 'Retract raise') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(vi.mocked(window.watane.call)).toHaveBeenCalledWith('api.retract', { space: 'demo', node: 'r', kind: 'deliberation.raise', mode: 'own' }));
});

it('s309_draft_drop_link_appears_only_for_page_draft', async () => {
  const host = mount([
    { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.stance', 'per-mille': 600, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:demo:caller:page;operation:stance' },
    { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.stance', 'per-mille': 700, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:demo:caller:agent:another;operation:stance' },
  ]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail-attitudes')).not.toBeNull());
  expect(host.querySelectorAll('.map-detail-attitudes a')).toHaveLength(1);
  expect(host.querySelector('.map-detail-attitudes a')?.textContent).toBe('Drop this draft in Attitudes');
});

it('s309_marks_only_large_credence_movers_then_clears_the_ring', async () => {
  let handler: ((event: { type: string }) => void) | undefined;
  let current = [{ ...root }, { ...root, id: 'small', text: 'Small change' }];
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: current } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 650, credence: 650, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn(callback => { handler = callback; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card')).toHaveLength(2));
  vi.useFakeTimers();
  try {
    current = [{ ...root, credence: 800 }, { ...current[1], credence: 700 }];
    handler?.({ type: 'changed' });
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(host.querySelectorAll('.map-node-card.map-mover')).toHaveLength(1);
    expect(host.querySelector('.map-node-card.map-mover')?.textContent).toContain(root.text);
    // S331-6: a large mover stays marked for eight seconds (was four).
    await vi.advanceTimersByTimeAsync(4000);
    expect(host.querySelectorAll('.map-node-card.map-mover')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(4000);
    expect(host.querySelectorAll('.map-node-card.map-mover')).toHaveLength(0);
  } finally { vi.useRealTimers(); }
});

it.each([
  ['recorded', 'proposer (recorded demo)', 'Recorded demo replay'],
  ['caller:page;operation:raise-claim;role-result:a:3', 'proposer (recorded demo)', 'Recorded demo result materialized by Deliberation'],
  ['caller:local/deliberation;operation:raise-claim;role-result:a:27%3Bsession:s1', 'proposer (agent session)', 'Proposer session result materialized by Deliberation'],
  ['caller:page;operation:raise-claim', 'Deliberation (Capability)', 'Raised from this page'],
  ['caller:local/deliberation;operation:raise-edge', 'Deliberation (Capability)', 'Raised by local/deliberation'],
  ['caller:local/other;operation:raise-claim', 'local/other', 'Raised by local/other'],
  ['caller:agent:bob;operation:raise-claim', 'agent (bob)', 'Raised by agent:bob'],
])('s309_names_raiser_of_%s', async (source, raiser, provenance) => {
  const host = mount([{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: `local/deliberation:demo:${source}` }]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  if (source.includes('role-result:')) expect(host.querySelector('.map-raisers')?.textContent?.trim()).toBe('');
  else await vi.waitFor(() => expect(host.querySelector('.map-raisers')?.textContent?.trim()).toBe(`Raised by ${raiser}`));
  (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Inspect') as HTMLButtonElement).click();
  if (source.includes('role-result:')) {
    await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('Current entries only'));
    expect(host.querySelector('.map-raiser-values')?.textContent?.trim() ?? '').toBe('');
  }
  else await vi.waitFor(() => expect(host.querySelector('.map-raiser-values')?.textContent?.trim()).toBe(`Raised by ${raiser}`));
});

it('s314_ac1_voice_self_raise_reads_raised_by_you_in_list_and_inspect', async () => {
  const host = mount([{ author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-raisers')?.textContent).toContain('Raised by you'));
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-raiser-values')?.textContent).toContain('Raised by you'));
});

it('s314_ac2_retracting_page_raise_closes_detail_without_unknown_claim', async () => {
  let nodes: unknown[] = [root];
  const entry = { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim' };
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [entry], arguments: [] } };
    if (name === 'api.retract') nodes = [];
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  (Array.from(host.querySelectorAll('.map-detail button')).find(b => b.textContent === 'Retract raise') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).toBeNull());
  expect(host.textContent).not.toContain('Unknown claim');
});

it('s316_ac1_leaf_card_has_no_empty_argument_headings', async () => {
  const host = mount([]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  expect(host.querySelector('.map-node-card .map-arguments')).toBeNull();
  expect(host.querySelector('[role=status]')?.textContent).toContain('proposer may be preparing');
});

it('s316_ac2_retracted_failure_target_is_not_unknown_claim', async () => {
  const host = mount([], [root], 'exploring', [{ kind: 'failure', node: 'gone', priority: 0, detail: 'judge not available [gone]' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-failures')).not.toBeNull());
  expect(host.querySelector('.map-failures')?.textContent).toContain('this claim');
  expect(host.querySelector('.map-failures')?.textContent).not.toContain('Unknown claim');
});

it('f1_2_failure_on_edge_with_retracted_source_is_not_unknown_claim', async () => {
  const edge = { ...root, id: 'e', text: 'attack', kind: 'edge', source: 'gone', target: 'r', polarity: 'attack' };
  const host = mount([], [root, edge], 'exploring', [{ kind: 'failure', node: 'e', priority: 0, detail: 'judge not available [e]' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-failures')).not.toBeNull());
  expect(host.querySelector('.map-failures')?.textContent).not.toContain('Unknown claim');
});

it('p1_4_exploring_proposer_off_line_is_historical', async () => {
  const host = mount([], [root], 'exploring', [{ kind: 'failure', node: 'r', priority: 0, detail: 'proposer skipped: role_disabled' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-failures')).not.toBeNull());
  expect(host.querySelector('.map-failures li')?.textContent).toContain('The proposer was off when this question last tried. Enable proposer-round in Attitudes; this question will retry.');
  expect(host.querySelector('.map-failures li a')?.getAttribute('href')).toContain('space=demo');
});

it('s392_p3_4_names_the_disabled_second_proposer', async () => {
  const host = mount([], [root], 'exploring', [{ kind: 'failure', node: 'r', priority: 0, detail: 'proposer-2 skipped: role_disabled' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-failures li')?.textContent).toContain('The proposer-2 was off'));
  expect(host.querySelector('.map-failures li')?.textContent).toContain('Enable proposer-2-round in Attitudes');
  expect(host.querySelector('.map-failures li a')?.getAttribute('href')).toContain('space=demo');
});

it('s392_r1_stopped_second_proposer_does_not_promise_retry', async () => {
  const host = mount([], [root], 'stopped', [{ kind: 'failure', node: 'r', priority: 0, detail: 'proposer-2 skipped: role_disabled' }]);
  await vi.waitFor(() => expect(host.querySelector('.map-failures li')?.textContent).toContain('The proposer-2 was off'));
  expect(host.querySelector('.map-failures li')?.textContent).toContain('This question will not retry.');
});

it.each([
  ['argument exists', [root, { ...root, id: 'e', kind: 'edge', source: 'r', target: 'r', polarity: 'support' }], 'exploring', []],
  ['paused', [root], 'paused', []],
  ['empty', [], 'exploring', []],
  ['failure', [root], 'exploring', [{ kind: 'failure', node: 'r', priority: 0, detail: 'proposer skipped: role_disabled' }]],
] as const)('p1_4_waiting_line_hidden_when_%s', async (_label, nodes, state, failures) => {
  const host = mount([], [...nodes], state, [...failures]);
  await vi.waitFor(() => expect(vi.mocked(window.watane.call)).toHaveBeenCalledWith('api.map', expect.anything()));
  await vi.waitFor(() => expect(host.querySelector('[role=status]')).toBeNull());
});
