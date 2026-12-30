/** Tests of the "What proposals became" section; design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { render } from 'solid-js/web';
import { afterEach, expect, test, vi } from 'vitest';
import Map from './Map';
import Proposals, { roleWords, type ProposalRecord } from './Proposals';

let dispose = () => {};
afterEach(() => { dispose(); document.body.innerHTML = ''; });
const row = (over: Partial<ProposalRecord>): ProposalRecord => ({ round: 1, proposer: 'proposer-2', text: 'Trees cool cities', polarity: 'attack', outcome: 'add', node: 'n2', note: '', ...over });
const mount = (load: () => Promise<ProposalRecord[]>, onOpen = vi.fn()) => {
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Proposals node="n1" load={load} present={id => `Node ${id}`} onOpen={onOpen} />, host);
  return host;
};

test('ac1_rows_name_proposer_side_text_outcome_and_link', async () => {
  const onOpen = vi.fn();
  const host = mount(async () => [row({}), row({ outcome: 'other-side', polarity: 'support', note: 'kept: a person raised it' }), row({ outcome: 'drop', node: null })], onOpen);
  await vi.waitFor(() => expect(host.querySelectorAll('li').length).toBe(3));
  const first = host.querySelector('li')!;
  expect(first.textContent).toContain('Proposer 2 · against');
  expect(first.textContent).toContain('Trees cool cities');
  expect(first.textContent).toContain('→ added');
  expect(host.textContent).toContain('added on the other side');
  expect(host.textContent).toContain('kept: a person raised it');
  expect(host.textContent).toContain('dropped');
  (first.querySelector('button') as HTMLButtonElement).click();
  expect(onOpen).toHaveBeenCalledWith('n2');
  expect(host.querySelectorAll('button').length).toBe(2);
});

test('ac1_every_outcome_has_words', async () => {
  const outcomes = ['add', 'duplicate', 'replace', 'merge', 'refine', 'other-side', 'undercut', 'drop'];
  const host = mount(async () => outcomes.map(outcome => row({ outcome })));
  await vi.waitFor(() => expect(host.querySelectorAll('li').length).toBe(8));
  const text = Array.from(host.querySelectorAll('.map-proposal-outcome')).map(el => el.textContent);
  expect(text).toEqual(['→ added', '→ duplicate of', '→ replaced', '→ merged into', '→ refined', '→ added on the other side', '→ undercuts', '→ dropped']);
});

test('ac2_no_rows_says_none_sorted_yet', async () => {
  const host = mount(async () => []);
  await vi.waitFor(() => expect(host.textContent).toContain('No proposals were sorted here yet.'));
});

test('ac2_error_is_shown_in_the_section', async () => {
  const host = mount(() => Promise.reject(new Error('boom')));
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')).not.toBeNull());
  expect(host.querySelector('[role=alert]')!.textContent).toContain('Boom');
});

test('ac1_opening_a_node_calls_proposals', async () => {
  const calls: { name: string; args: unknown }[] = [];
  window.watane = { call: vi.fn(async (name: string, args: unknown) => {
    calls.push({ name, args });
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [{ id: 'r1', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 700, settled: false, raised: true }] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'r1', base: 500, credence: 700, settled: false, semantics: 'dfquad-1', entries: [], arguments: [] } };
    if (name === 'api.proposals') return { ok: [row({ node: 'r1' })] };
    if (name === 'api.answer' || name === 'api.cruxes') return { ok: [] };
    return { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Map identity="local/deliberation" space="demo" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-proposals li')?.textContent).toContain('→ added'));
  expect(calls.find(c => c.name === 'api.proposals')?.args).toEqual({ space: 'demo', question: 'q1', node: 'r1' });
});

test('ac1_role_names_read_as_words', () => {
  // F-EXP-3: the proposer is named as the creator governed it, in words.
  expect(roleWords('proposer')).toBe('Proposer');
  expect(roleWords('proposer-2')).toBe('Proposer 2');
  expect(roleWords('sorter')).toBe('Sorter');
});
