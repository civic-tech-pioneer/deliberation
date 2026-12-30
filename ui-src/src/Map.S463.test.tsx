/** Recovered round and explicit draft confirmation on the map (TECHNICAL 4–6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const rootMap = { question: 'q', nodes: [{ id: 'r', text: 'Keep the library open', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true }] };
const rootDetail = { id: 'r', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };

it('F-PAG-7 F-EXP-8 AF3 recovered role draft stays private until its creator confirms', async () => {
  let pending = true;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: rootMap };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: rootDetail };
    if (name === 'api.round-progress') return { ok: { id: 'q', number: 1, state: 'done', outcome: null,
      steps: [{ name: 'proposer', state: 'failed', failure: 'unavailable:service' }],
      drafts: pending ? [{ id: 'd1', node: 'r', proposer: 'proposer-2', text: 'Keep the library open', polarity: 'support' }] : [] } };
    if (name === 'api.confirm-round-draft') { pending = false; return { ok: 'n1' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('Keep the library open'));
  expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('The role is unavailable.');
  (host.querySelector('[aria-label="Question round"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.confirm-round-draft', { space: 's', question: 'q', draft: 'd1' }));
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"]')?.textContent).not.toContain('Keep the library open'));
});

it('F-EXP-10 each failed role or judge step reads in its own words on the page', async () => {
  const failures = ['not-allowed:x', 'refused:x', 'unavailable:x', 'failed:x', 'unreadable:x'];
  const judged = ['judge not available [n]: over-budget', 'judge not available [n]: consent-refused',
    'judge not available [n]: judge-unavailable', 'judge not available [n]: no-account'];
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: rootMap };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: rootDetail };
    if (name === 'api.round-progress') return { ok: { id: 'q', number: 1, state: 'failed', outcome: null, drafts: [],
      steps: [...failures.map(failure => ({ name: 'proposer', state: 'failed', failure })),
        ...judged.map(failure => ({ name: 'judge', state: 'failed', failure }))] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('[aria-label="Question round"] [role="alert"]').length).toBe(9));
  const lines = Array.from(host.querySelectorAll('[aria-label="Question round"] [role="alert"]'), node => node.textContent);
  expect(lines.slice(0, 5)).toEqual([
    'proposer: The role is not allowed for the question.', 'proposer: The role refused this turn.',
    'proposer: The role is unavailable.', 'proposer: The role could not complete this turn.',
    'proposer: The role returned a response we could not read.',
  ]);
  expect(lines.slice(5)).toEqual([
    'judge: The judge has spent its budget.', 'judge: The judge is not allowed: you have not given consent.',
    'judge: The judge is unavailable.', 'judge: The judge has no account set up.',
  ]);
});

it('S615 AC2 F-PAG-7 a disabled judge role is shown as waiting', async () => {
  const edge = { ...rootMap.nodes[0], id: 'e', text: 'Supports the root', kind: 'edge', source: 'r', target: 'r', polarity: 'support' };
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { ...rootMap, nodes: [...rootMap.nodes, edge] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: rootDetail };
    if (name === 'api.worklist') return { ok: ['r', 'e'].map(node => ({ kind: 'failure', node, priority: 0,
      detail: `judge not available [${node}]: impression_store:role_disabled` })) };
    if (name === 'api.round-progress') return { ok: { id: 'q', number: 0, state: 'running', outcome: null, drafts: [],
      steps: ['r', 'e'].map(node => ({ name: `judge [${node}]`, state: 'waiting', failure: null })) } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('judge-claim'));
  expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('judge-edge');
  expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('Keep the library open');
  expect(host.querySelector('[aria-label="Question round"] [role="alert"]')).toBeNull();
  await vi.waitFor(() => expect(host.querySelector('.map-failures')?.textContent).toContain('this question will retry'));
  expect(host.querySelector('.map-failures')?.textContent).toContain('Enable judge-claim in Attitudes');
  expect(host.querySelector('.map-failures')?.textContent).toContain('Enable judge-edge in Attitudes');
  expect(host.querySelector('.map-failures')?.textContent).not.toContain('Judge not available');
});

it('S555-2 ac1 ac2 F-ROL-3 refused draft is marked while another remains confirmable', async () => {
  let dismissed = false;
  const call = vi.fn(async (name: string, args?: { draft?: string }) => {
    if (name === 'api.map') return { ok: rootMap };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: rootDetail };
    if (name === 'api.round-progress') return { ok: { id: 'q', number: 1, state: 'done', outcome: null,
      steps: [], drafts: (dismissed ? ['d2'] : ['d1', 'd2']).map(id => ({ id, node: 'r', proposer: 'proposer', text: id, polarity: 'support' })) } };
    if (name === 'api.confirm-round-draft' && args?.draft === 'd1') return { err: 'node_missing' };
    if (name === 'api.confirm-round-draft') return { ok: 'n2' };
    if (name === 'api.dismiss-round-draft') { dismissed = true; return { ok: null }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('[aria-label="Question round"] button').length).toBe(2));
  (host.querySelector('[aria-label="Question round"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('Dismiss proposal'));
  expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('Target is no longer in this map');
  (host.querySelector('[aria-label="Question round"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.dismiss-round-draft', { space: 's', question: 'q', draft: 'd1' }));
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"]')?.textContent).not.toContain('d1'));
  (host.querySelector('[aria-label="Question round"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.confirm-round-draft', { space: 's', question: 'q', draft: 'd2' }));
});

it('S557-2 ac3 F-PAG-7 other confirmation errors keep the draft confirmable', async () => {
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: rootMap };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: rootDetail };
    if (name === 'api.round-progress') return { ok: { id: 'q', number: 1, state: 'done', outcome: null,
      steps: [], drafts: [{ id: 'd1', node: 'r', proposer: 'proposer', text: 'Keep the library open', polarity: 'support' }] } };
    if (name === 'api.confirm-round-draft') return { err: 'state_conflict' };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"] button')?.textContent).toBe('Confirm proposal'));
  expect(host.querySelector('.live-map > [role="alert"]')).toBeNull();
  (host.querySelector('[aria-label="Question round"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.live-map > [role="alert"]')?.textContent).toBe('State conflict.'));
  expect(host.querySelector('[aria-label="Question round"] button')?.textContent).toBe('Confirm proposal'); // #183
});

it('S557-2 ac3 F-PAG-7 cut-off draft stays dismissible after a reload', async () => {
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [] } };
    if (name === 'api.round-progress') return { ok: { id: 'q', number: 1, state: 'done', outcome: null,
      steps: [], drafts: [{ id: 'd1', node: 'gone', proposer: 'proposer', text: 'Keep the library open', polarity: 'support' }] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"] button')?.textContent).toBe('Dismiss proposal'));
  const roundText = host.querySelector('[aria-label="Question round"]')?.textContent ?? '';
  expect(roundText).toContain('for a claim no longer in this map'); // #183
  expect(roundText.match(/no longer in this map/gi)).toHaveLength(1); // P1.5
  expect(call).not.toHaveBeenCalledWith('api.confirm-round-draft', expect.anything());
});
