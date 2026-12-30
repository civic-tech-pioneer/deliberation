/** Live map acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { createSignal } from 'solid-js';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
it('F-PAG-5 ac2 keeps the page stance status through another change', async () => {
  const node = { id: 'r', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
  let confirmed = false;
  let changed: ((event: { type: string }) => void) | undefined;
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [node] } };
    if (name === 'api.answer') return { ok: [{ root: 'r', 'per-mille': confirmed ? 700 : 500, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.worklist') return { ok: confirmed ? [] : [{ kind: 'confirm', node: 'r', priority: 1, detail: 'Confirm draft' }] };
    return { ok: [] };
  }), on: vi.fn(handler => { changed = handler; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="r"]')).not.toBeNull());
  const select = host.querySelector('#stance-node') as HTMLSelectElement;
  select.value = 'r'; select.dispatchEvent(new Event('change', { bubbles: true }));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'State your stance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('Your stance counts now'));
  confirmed = true; changed?.({ type: 'changed' });
  await vi.waitFor(() => expect(host.querySelector('.map-answer-value')?.textContent).toContain('70.0%'));
  expect(host.textContent).toContain('Your stance counts now');
});
it('F-SHW-D2 (part) ac1_live_map_page shows edge cards, animated bars and current-only inspection', async () => {
  const calls: string[] = [];
  window.watane = { call: vi.fn(async name => {
    calls.push(name);
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [{ id: 'r1', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 700, settled: false, raised: true }, { id: 'c1', text: 'Trees give shade', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true }, { id: 'e1', text: 'support', kind: 'edge', polarity: 'support', source: 'c1', target: 'r1', credence: 800, settled: true, raised: true }, { id: 'e2', text: 'attack', kind: 'edge', polarity: 'attack', source: 'c1', target: 'r1', credence: 800, settled: true, raised: true }] } };
    if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': 700, semantics: 'dfquad-1', settled: false, 'judge-disagrees': false }] };
    if (name === 'api.cruxes') return { ok: [{ node: 'r1', voi: 0.4, sway: 0.2 }] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'e1', base: 500, credence: 800, settled: true, semantics: 'dfquad-1', entries: [{ author: 'alice', voice: 'person:alice', kind: 'local/deliberation#deliberation.stance', 'per-mille': 800, basis: 'opinion', state: 'current', provenance: 'local/deliberation:demo:caller:alice;operation:stance' }], arguments: [] } };
    return { ok: null };
  }), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-edge-card')).not.toBeNull());
  expect(host.querySelectorAll('.map-edge-card .map-connector')[0]?.textContent).toBe('Trees give shadesupportsPlant trees');
  expect(host.querySelectorAll('.map-edge-card .map-connector')[1]?.textContent).toBe('Trees give shadeargues againstPlant trees');
  expect(host.querySelector('.map-credence-fill')).not.toBeNull();
  expect(host.querySelector('.map-credence-fill')?.getAttribute('style')).toContain('width: 70%');
  expect(host.textContent).toContain('Crux');
  (host.querySelector('.map-edge-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('Current entries only'));
  // F-CRD-8: answer, crux and node detail are read through C4 under the page lens.
  for (const name of ['api.map', 'api.answer', 'api.cruxes']) expect(window.watane.call).toHaveBeenCalledWith(name, expect.objectContaining({ lens: { voices: 'both', basis: 'both', dropped: [] } }));
  expect(calls).toContain('api.inspect-question');
});

it('s309_ac1_groups_arguments_by_target_and_weight_with_nested_edge_replies', async () => {
  // F-SHW-D1: the assertions below pin this behavior.
  const root = { id: 'r', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 700, settled: true, raised: true };
  const a = { ...root, id: 'a', text: 'Shade', credence: 800 };
  const b = { ...root, id: 'b', text: 'Cost', credence: 600 };
  const e1 = { ...root, id: 'e1', text: 'support', kind: 'edge', source: 'a', target: 'r', polarity: 'support' };
  const e2 = { ...root, id: 'e2', text: 'support', kind: 'edge', source: 'b', target: 'r', polarity: 'support' };
  const e3 = { ...root, id: 'e3', text: 'attack', kind: 'edge', source: 'b', target: 'e1', polarity: 'attack' };
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root, a, b, e1, e2, e3] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 700, settled: true, semantics: 'dfquad-1', entries: [{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim' }], arguments: args.node === 'r' ? [{ edge: 'e1', source: 'a', polarity: 'support', weight: .8 }, { edge: 'e2', source: 'b', polarity: 'support', weight: .3 }] : [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-edge-card').length).toBe(3));
  const card = Array.from(host.querySelectorAll('.map-node-card')).find(node => node.querySelector('.map-card-heading')?.textContent?.includes('Plant trees'))!;
  expect(Array.from(card.querySelectorAll('.map-arguments > .map-support > .map-edge-card')).map(node => node.querySelector('.map-connector')?.textContent)).toEqual(['ShadesupportsPlant trees', 'CostsupportsPlant trees']);
  expect(card.querySelector('.map-edge-card .map-replies .map-attack .map-connector')?.textContent).toBe('Costargues against[Shade supports Plant trees]');
  expect(card.querySelector('.kit-voice-mark-agent')).not.toBeNull();
});

it('s309_ac2_worklist_and_detail_offer_actions_with_numeric_attitudes', async () => {
  const calls: { name: string; args: any }[] = [];
  const node = { id: 'r', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 700, settled: true, raised: true };
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    calls.push({ name, args });
    if (name === 'api.map') return { ok: { question: 'q', nodes: [node] } };
    if (name === 'api.worklist') return { ok: [{ kind: 'stance', node: 'r', priority: .5, detail: 'No current stance' }, { kind: 'confirm', node: 'r', priority: 1, detail: 'Confirm this draft' }] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'r', base: 500, credence: 700, settled: true, semantics: 'dfquad-1', entries: [{ author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim' }, { author: 'alice', voice: 'person:alice', kind: 'local/deliberation#deliberation.stance', 'per-mille': 650, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:self' }], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist')?.textContent).toContain('Needs a stance'));
  expect(host.querySelector('.map-worklist')?.textContent).toContain('Needs a stance');
  expect(host.querySelector('.map-worklist a')?.getAttribute('href')).toContain('space=demo#drafts');
  (host.querySelector('.map-worklist button') as HTMLButtonElement).click();
  // S331-4: the item is taken in place; its panel opens the node detail too.
  await vi.waitFor(() => expect(host.querySelector('.map-taken')).not.toBeNull());
  (Array.from(host.querySelectorAll('.map-taken button')).find(button => button.textContent === 'Inspect') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('65.0%'));
  expect(host.querySelector('.map-detail input[type="range"]')).not.toBeNull();
  // S314 #71: the heading names the claim; each attitude row omits its repeated subject.
  // S328 #26: the first column holds the row's value instead.
  expect(host.querySelector('.map-detail h3')?.textContent).toContain('Plant trees');
  // F-PAG-4: the opened node displays author, voice, basis, state, provenance and history.
  const row = host.querySelector('.map-detail-attitudes tbody tr') as HTMLTableRowElement;
  expect(Array.from(row.cells).slice(1).map(cell => cell.textContent)).toEqual(['alicePerson · person:alice', 'opinion', 'stated', 'Recorded by Deliberation', 'Current only']);
  expect(Array.from(host.querySelectorAll('.map-detail-attitudes tbody td:first-child')).map(cell => cell.textContent)).toEqual(['65.0% · stance']);
  (Array.from(host.querySelectorAll('.map-detail button')).find(button => button.textContent === 'Retract raise') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(calls.some(call => call.name === 'api.retract' && call.args.kind === 'deliberation.raise' && call.args.mode === 'own')).toBe(true));
});

it('s309_ac3_labels_draft_drop_and_confirmed_stance_handoff_truthfully', async () => {
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.stance-target') return { ok: { subject: 'local/deliberation#deliberation.claim:42', kind: 'local/deliberation#deliberation.stance' } };
    if (name === 'api.map') return { ok: { question: 'q', nodes: [{ id: 'r', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true }] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'r', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [
      { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.stance', 'per-mille': 700, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:demo:caller:page;operation:stance' },
      { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 650, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:agent-assisted:a:1' },
    ], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-detail-attitudes a')).toHaveLength(1));
  const links = Array.from(host.querySelectorAll('.map-detail-attitudes a')) as HTMLAnchorElement[];
  expect(links[0].textContent).toBe('Drop this draft in Attitudes');
  expect(links[0].href).toContain('space=demo#drafts');
  expect(host.querySelector('.map-detail-attitudes button')?.textContent).toBe('Retract');
  expect(host.querySelector('.map-detail')?.textContent).not.toContain('Clear your confirmed stance in Attitudes');
});

it('ac1_failures_name_claims_and_show_readable_refusals', async () => {
  const rawId = `deliberation.claim:${'a'.repeat(64)}`;
  window.watane = { call: vi.fn(async name => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [{ id: rawId, text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true }] } };
    if (name === 'api.worklist') return { ok: [{ kind: 'failure', node: 'q1', priority: 0, detail: `judge not available [${rawId}]: JudgeError { code: 3, name: "judge-unavailable", message: "" }` }] };
    if (name === 'api.answer' || name === 'api.cruxes') return { ok: [] };
    return { err: 'not_granted' };
  }), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q1" />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('What needs attention'));
  expect(host.textContent).toContain('Plant trees');
  expect(host.querySelector('.map-failures')?.textContent).toContain('The judge could not assess Plant trees.');
  expect(host.textContent).not.toContain(rawId);
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('Approve Deliberation in Attitudes'));
  expect(host.textContent).not.toContain('not_granted');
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
  render(() => <Map identity="local/deliberation" space="demo" question="q1" />, host);
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.map')).toHaveLength(1));
  handler?.({ type: 'changed' });
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.map')).toHaveLength(2));
});

it('regress_S286_edges_never_named_by_bare_polarity', async () => {
  // F-SHW-D3: the crux is named by claim text in the crux list.
  const nodes = [
    { id: 'r1', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 700, settled: true, raised: true },
    { id: 'c1', text: 'Trees give shade', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true },
    { id: 'e1', text: 'support', kind: 'edge', polarity: 'support', source: 'c1', target: 'r1', credence: 750, settled: true, raised: true },
  ];
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes } };
    if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': 700, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.cruxes') return { ok: [{ node: 'e1', voi: 0.13, sway: 0.17 }] };
    if (name === 'api.worklist') return { ok: [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'e1', base: 750, credence: 750, settled: true, semantics: 'dfquad-1', entries: [
      { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.impression', 'per-mille': 800, basis: 'assessment', state: 'stated', provenance: 'local/deliberation:demo:recorded' },
      { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.impression', 'per-mille': 700, basis: 'assessment', state: 'stated', provenance: 'local/deliberation:demo:judge:jev;request:r1;participant:page' },
      { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:local/deliberation;operation:raise-claim' },
      { author: 'alice', voice: 'person:alice', kind: 'local/deliberation#deliberation.stance', 'per-mille': 600, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:alice;role-result:escaped%3Bjudge:jev%3Brecorded' },
    ], arguments: [] } };
    return { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-edge-card')).not.toBeNull());
  expect(host.querySelector('section[aria-label="Cruxes"] button')?.textContent).toBe('Trees give shade supports Plant trees');
  expect(Array.from(host.querySelectorAll('option')).filter(o => o.textContent?.trim() === 'support')).toEqual([]);
  (host.querySelector('.map-edge-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(host.querySelector('.map-detail h3')?.textContent).toBe('Inside Trees give shade supports Plant trees');
  expect(host.querySelector('.map-detail')?.textContent).toContain('recorded judge (Jev)');
  expect(host.querySelector('.map-detail')?.textContent).toContain('Recorded demo replay');
  expect(host.querySelector('.map-detail')?.textContent).toContain('Recorded demo and live judge assessments are separate current entries.');
  const detailRows = Array.from(host.querySelectorAll('.map-detail tbody tr')).map(row => row.textContent ?? '');
  expect(detailRows[0]).toContain('recorded judge (Jev)');
  expect(detailRows[0]).toContain('Recorded demo replay');
  expect(detailRows[1]).toContain('judge (Jev) for you');
  expect(detailRows[1]).toContain('Jev judged for a participant');
  expect(host.querySelector('.map-detail')?.textContent).toContain('Jev judged for a participant');
  expect(host.querySelector('.map-detail')?.textContent).toContain('Raised by Deliberation (Capability)');
  expect(host.querySelector('.map-detail')?.textContent).toContain('Deliberation (Capability)');
  expect(host.querySelector('.map-detail')?.textContent).toContain('Role result recorded by Deliberation');
  expect(host.querySelector('.map-detail')?.textContent).not.toContain('Person · agent:local/deliberation');
});

it('regress_S300_role_disabled_skip_is_shown', async () => {
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [{ id: 'r1', text: 'Yes', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: false, raised: true }] } };
    if (name === 'api.answer' || name === 'api.cruxes') return { ok: [] };
    if (name === 'api.worklist') return { ok: [{ kind: 'failure', node: 'q1', priority: 0, detail: 'proposer skipped: role_disabled' }] };
    return { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="default" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')?.textContent).toContain('Yes'));
  await vi.waitFor(() => expect(host.querySelector('.map-failures')?.textContent).toMatch(/proposer/i));
  expect(host.querySelector('.map-failures')?.textContent).not.toContain('try again');
  expect(host.querySelector('.map-failures')?.textContent).toContain('this question will retry');
});

it.each(['stopped', 'archived'])('regress_S303_%s_question_gets_no_retry_promise', async state => {
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [] } };
    if (name === 'api.worklist') return { ok: [{ kind: 'failure', node: 'q1', priority: 0, detail: 'proposer skipped: role_disabled' }] };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="default" question="q1" state={state} />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-failures')).not.toBeNull());
  expect(host.querySelector('.map-failures')?.textContent).not.toMatch(/will retry/i);
});

it('regress_S303_stopped_session_refused_gets_no_retry_promise', async () => {
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [] } };
    if (name === 'api.worklist') return { ok: [{ kind: 'failure', node: 'q1', priority: 0, detail: 'proposer skipped: session_refused' }] };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="default" question="q1" state="stopped" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-failures')).not.toBeNull());
  expect(host.querySelector('.map-failures')?.textContent).not.toMatch(/retries automatically/i);
});

it('regress_S300_own_rows_show_no_raw_ids', async () => {
  const entries = [
    { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 800, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:page1:agent-assisted:a:43' },
    { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.stance', 'per-mille': 900, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:page1:caller:agent:preview;operation:stance' },
    { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.impression', 'per-mille': 700, basis: 'assessment', state: 'stated', provenance: 'local/deliberation:page1:judge:jev;request:r1;participant:agent:preview' },
  ];
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [{ id: 'r1', text: 'Yes', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: false, raised: true }] } };
    if (name === 'api.answer' || name === 'api.cruxes' || name === 'api.worklist') return { ok: [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'r1', base: 500, credence: 500, settled: false, semantics: 'dfquad-1', entries, arguments: [] } };
    return { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="page1" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const text = host.querySelector('.map-detail')?.textContent ?? '';
  expect(text).not.toContain('Person · self');
  expect(text).not.toContain('agent:preview');
  expect(text).not.toContain('caller:');
  expect(text).toContain('Agent-assisted draft confirmed in Attitudes');
  expect(text).toContain('judge (Jev) for agent (preview)Agent voice');
});

it('s300_ac3_recorded_note_only_when_live_jev_is_also_current', async () => {
  const nodes = [{ id: 'r1', text: 'Yes', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: false, raised: true }];
  const recorded = { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.impression', 'per-mille': 700, basis: 'assessment', state: 'stated', provenance: 'local/deliberation:demo:recorded' };
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes } };
    if (name === 'api.answer' || name === 'api.cruxes' || name === 'api.worklist') return { ok: [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'r1', base: 500, credence: 500, settled: false, semantics: 'dfquad-1', entries: [recorded], arguments: [] } };
    return { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(host.querySelector('.map-detail')?.textContent).toContain('Recorded demo replay');
  expect(host.querySelector('.map-detail')?.textContent).not.toContain('Recorded demo and live judge assessments');
});

// F-CRD-5 (part): inspection shows each argument and its weight; other detail fields are checked separately.
it('s320_ac2_argument_detail_names_relation_once', async () => {
  const root = { id: 'r', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 700, settled: true, raised: true };
  const source = { ...root, id: 's', text: 'Shade' };
  const edge = { ...root, id: 'e', text: 'support', kind: 'edge', source: 's', target: 'r', polarity: 'support' };
  const attack = { ...edge, id: 'a', text: 'attack', polarity: 'attack' };
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root, source, edge, attack] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 700, settled: true, semantics: 'dfquad-1', entries: [], arguments: args.node === 'r' ? [{ edge: 'e', source: 's', polarity: 'support', weight: .4 }, { edge: 'a', source: 's', polarity: 'attack', weight: .3 }] : [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail h4')?.textContent).toBe('Give a stance on Plant trees'));
  expect(host.querySelector('.map-detail h4 + ul')?.textContent).toBe('Shade supports Plant trees · weight 0.40Shade argues against Plant trees · weight 0.30');
});

it('F-CRD-7 F-SHW-D6 ac1_ac2 shows consensus, spread and lens-scoped root and node research', async () => {
  const scroll = vi.fn();
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scroll });
  const root = { id: 'r', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 700, settled: true, raised: true };
  const child = { ...root, id: 'c', text: 'Shade', credence: 600 };
  const rows = [root, child].map(node => ({ node: node.id, readings: [
    { semantics: 'dfquad-1', 'per-mille': node.credence },
    { semantics: 'wlo', 'per-mille': 720 }, { semantics: 'jnb', 'per-mille': 680 },
    { semantics: 'woe', 'per-mille': 710 }, { semantics: 'glo', 'per-mille': 660 },
    { semantics: 'euler', 'per-mille': 690 }, { semantics: 'qe', 'per-mille': 670 }, { semantics: 'mlp', 'per-mille': 700 },
  ], consensus: 703, 'spread-low': 660, 'spread-high': 720 }));
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root, child] } };
    if (name === 'api.answer') return { ok: [{ root: 'r', 'per-mille': 700, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.research') return { ok: rows };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'c', base: 500, credence: 600, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-consensus')?.textContent).toContain('70.3%'));
  expect(host.querySelector('.map-consensus')?.textContent).toContain('66.0%–72.0%');
  (host.querySelector('.map-research summary') as HTMLElement).click();
  await vi.waitFor(() => expect(document.activeElement).toBe(host.querySelector('.map-research summary')));
  expect(scroll).toHaveBeenCalledWith({ block: 'start' });
  expect(host.querySelectorAll('.map-research tbody tr')).toHaveLength(8);
  expect(host.querySelector('.map-research p')?.textContent).toContain('Spread spans all eight methods');
  expect(Array.from(host.querySelectorAll('.map-research tbody tr')).map(row => row.querySelector('th')?.textContent)).toEqual(['DF-QuAD', 'WLO', 'JNB', 'WOE', 'GLO', 'Euler', 'QE', 'MLP']);
  const shade = Array.from(host.querySelectorAll('.map-node-card')).find(node => node.textContent?.includes('Shade'))!;
  (shade.querySelector('button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-research tbody tr')).toHaveLength(16));
  expect(host.querySelector('.map-research h4')?.textContent).toBe('Selected node: Shade');
  expect(host.querySelectorAll('.map-research article')[0]?.textContent).not.toContain('Consensus:');
  expect(window.watane.call).toHaveBeenCalledWith('api.research', expect.objectContaining({ lens: { voices: 'both', basis: 'both', dropped: [] } }));
});

it('F-CRD-7 ac3 names unavailable cyclic readings and refreshes the research lens', async () => {
  const root = { id: 'r', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
  const call = vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if (name === 'api.answer') return { ok: [{ root: 'r', 'per-mille': 500, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.research') return { ok: [{ node: 'r', readings: [{ semantics: 'dfquad-1', 'per-mille': 500 }, { semantics: 'wlo', 'per-mille': args.lens.voices === 'people' ? 600 : null }], consensus: null, 'spread-low': null, 'spread-high': null }] };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-consensus')?.textContent).toContain('Consensus unavailable · Spread unavailable'));
  expect(host.querySelector('.map-research')?.textContent).toContain('only DF-QuAD is defined');
  expect(host.querySelector('.map-research tbody')?.textContent).toContain('WLOUnavailable');
  const voices = host.querySelector('.kit-lens select[aria-label="Voices"]') as HTMLSelectElement;
  voices.value = 'people'; voices.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.research', expect.objectContaining({ lens: { voices: 'people', basis: 'both', dropped: [] } })));
  await vi.waitFor(() => expect(host.querySelector('.map-research tbody')?.textContent).toContain('WLO60.0%'));
});

it('F-CRD-7 ac4 tells the reader when research cannot load', async () => {
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [] } };
    if (name === 'api.research') return { err: 'research_unavailable' };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-research [role="status"]')?.textContent).toContain('Consensus unavailable'));
});


it('s563_f1_2_switching_question_discards_queued_old_map', async () => {
  // F-PAG-5: an old request must not populate the new question or mark its nodes New.
  const node = (question: string) => ({ id: question, text: `Claim of ${question}`, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
  let releaseQ1: (() => void) | undefined;
  const q1Held = new Promise<void>(resolve => { releaseQ1 = resolve; });
  const call = vi.fn(async (name: string, args: { question?: string }) => {
    if (name === 'api.map') {
      if (args.question === 'q1') await q1Held;
      return { ok: { question: args.question, nodes: [node(args.question!)] } };
    }
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.question, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  let switchQuestion!: (question: string) => void;
  const dispose = render(() => {
    const [question, setQuestion] = createSignal('q1');
    switchQuestion = setQuestion;
    return <Map identity="local/deliberation" space="pool" question={question()} />;
  }, host);
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.map', expect.objectContaining({ question: 'q1' })));
  switchQuestion('q2');
  releaseQ1!();
  await vi.waitFor(() => expect(host.textContent).toContain('Claim of q2'));
  expect(host.textContent).not.toContain('Claim of q1');
  expect(host.querySelector('.map-new')).toBeNull();
  dispose();
});

it('s563_f1_2_switching_loaded_question_hides_old_claim_while_next_read_waits', async () => {
  // F-PAG-5: a selected q1 must disappear as soon as the page selects q2.
  const node = (question: string) => ({ id: question, text: `Claim of ${question}`, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
  let releaseQ2!: () => void;
  const held = new Promise<void>(resolve => { releaseQ2 = resolve; });
  window.watane = { call: vi.fn(async (name: string, args: { question?: string }) => {
    if (name === 'api.map') {
      if (args.question === 'q2') await held;
      return { ok: { question: args.question, nodes: [node(args.question!)] } };
    }
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.question, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  let switchQuestion!: (question: string) => void;
  const dispose = render(() => {
    const [question, setQuestion] = createSignal('q1');
    switchQuestion = setQuestion;
    return <Map identity="local/deliberation" space="pool" question={question()} />;
  }, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Claim of q1'));
  switchQuestion('q2');
  expect(host.textContent).not.toContain('Claim of q1');
  releaseQ2();
  await vi.waitFor(() => expect(host.textContent).toContain('Claim of q2'));
  expect(host.querySelector('.map-new')).toBeNull();
  dispose();
});

it('S583 F-JDG-4 ac3 shows each labelled relay judge beside the others', async () => {
  const node = { id: 'r', text: 'Plant trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
  const entry = (voice: string, source: string, value: number) => ({
    author: 'self', voice, kind: 'local/deliberation#deliberation.impression',
    'per-mille': value, basis: 'assessment', state: 'stated', provenance: `local/deliberation:demo:${source}`,
  });
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [node] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'r', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [
      entry('agent:local/deliberation/judge-claim/jev/judge/jev', 'resolved-from-governance;operation:impression;judge:jev;participant:page;relay:jev:key', 700),
      entry('agent:local/deliberation/judge-claim/jev/judge/caaa', 'resolved-from-governance;operation:impression;judge:caller:local/alpha;participant:page;relay:outside:a', 900),
      entry('agent:local/deliberation/judge-claim/jev/judge/cbbb', 'resolved-from-governance;operation:impression;judge:caller:local/beta;participant:page;relay:outside:b', 100),
    ], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-detail tbody tr').length).toBe(3));
  const detail = host.querySelector('.map-detail')?.textContent ?? '';
  expect(detail).toContain('judge (Jev) for you');
  expect(detail).toContain('judge (local/alpha) for you');
  expect(detail).toContain('judge (local/beta) for you');
});

it('s586_f_pag_4_transcript_only_detail_explains_missing_impressions_and_shared_raise', async () => {
  const node = 'claim-1';
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [] } };
    if (name === 'api.transcript-nodes') return { ok: [{ id: node, text: 'Staff are available', kind: 'claim' }] };
    if (name === 'api.transcripts') return { ok: [{ id: 'transcript-1', lines: [{ turn: 1, speaker: 'Bob', text: null, claims: [node], nodes: [node] }], rejected: [] }] };
    if (name === 'api.inspect-question') return { ok: { id: node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [{ author: 'page', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:pool:caller:page;operation:raise-claim' }], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-transcript-claims button')).not.toBeNull());
  (host.querySelector('.map-transcript-claims button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('Judge impressions appear here once it is connected'));
  expect(host.querySelector('.map-detail')?.textContent).not.toContain('A raise can come from another question');
  dispose();
});

it.each([['', false], [';question:q1', false], [';question:q2', true]])('regress_S586_raise_provenance_marks_only_another_question_%s', async (suffix, marked) => {
  const node = { id: 'c', text: 'Oaks live for centuries', kind: 'claim', polarity: 'support', source: 'c', target: 'yes', credence: 500, settled: true, raised: true };
  const entry = { author: 'self', basis: 'opinion', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, provenance: `local/deliberation:default:caller:page;operation:raise-claim${suffix}`, state: 'stated', voice: 'agent:local/deliberation' };
  const call = vi.fn(async (name: string, args: { question?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node] } };
    if (name === 'api.inspect' || name === 'api.inspect-question') return { ok: { id: 'c', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [entry], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="default" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(host.querySelector('.map-detail')!.textContent?.includes('another question')).toBe(marked);
  dispose();
});
