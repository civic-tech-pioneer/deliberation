/** S380 review regression checks for draft status across map and transcript nodes (design/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const roots = [
  { id: 'a', text: 'No', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true },
  { id: 'b', text: 'Yes', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true },
];
const pick = (host: HTMLElement, id: string) => { const s = host.querySelector('#stance-node') as HTMLSelectElement; s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); };
const draft = (host: HTMLElement) => (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'State your stance') as HTMLButtonElement).click();
const NOTE = 'Your stance counts now';

it('regress_S380_success_note_clears_on_next_node_choice_even_with_a_pending_draft', async () => {
  let drafted = false;
  let changed: ((event: { type: string }) => void) | undefined;
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: roots } };
    if (name === 'api.stance') { drafted = true; return { ok: 'd1' }; }
    if (name === 'api.worklist') return { ok: drafted ? [{ kind: 'confirm', node: 'a', priority: 1, detail: 'Confirm this draft on the attitudes page' }] : [] };
    return { ok: [] };
  }), on: vi.fn(handler => { changed = handler; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="b"]')).not.toBeNull());
  pick(host, 'a'); draft(host);
  await vi.waitFor(() => expect(host.textContent).toContain(NOTE));
  pick(host, 'b'); changed?.({ type: 'changed' });
  await new Promise(done => setTimeout(done, 50));
  pick(host, 'a');
  expect(host.textContent).not.toContain(NOTE);
});

it('regress_S380_pending_note_shows_for_transcript_node_draft', async () => {
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: roots } };
    if (name === 'api.transcript-nodes') return { ok: [{ id: 't', text: 'Leaf blowers wake the street', kind: 'claim' }] };
    if (name === 'api.stance') return { ok: 'd1' };
    if (name === 'api.worklist') return { ok: [] };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="t"]')).not.toBeNull());
  pick(host, 't'); draft(host);
  await new Promise(done => setTimeout(done, 100));
  expect(host.textContent).toContain(NOTE);
});

it('regress_S380_transcript_success_note_survives_outside_change', async () => {
  let confirmed = false;
  let changed: ((event: { type: string }) => void) | undefined;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: roots } };
    if (name === 'api.transcript-nodes') return { ok: [{ id: 't', text: 'Leaf blowers wake the street', kind: 'claim' }] };
    if (name === 'api.stance') return { ok: 'd1' };
    if (name === 'api.worklist') return { ok: [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question') && args.node === 't') return { ok: { id: 't', entries: [{ kind: 'local/deliberation#deliberation.stance', state: confirmed ? 'stated' : 'draft' }] } };
    return { ok: [] };
  }), on: vi.fn(handler => { changed = handler; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="t"]')).not.toBeNull());
  pick(host, 't'); draft(host);
  await vi.waitFor(() => expect(host.textContent).toContain(NOTE));
  confirmed = true; changed?.({ type: 'changed' });
  await vi.waitFor(() => expect(host.textContent).toContain(NOTE));
});

it('regress_S380_taken_panel_note_survives_outside_change', async () => {
  let drafted = false;
  let confirmed = false;
  let changed: ((event: { type: string }) => void) | undefined;
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: roots } };
    if (name === 'api.stance') { drafted = true; return { ok: 'd1' }; }
    if (name === 'api.worklist') return { ok: confirmed ? [] : drafted ? [{ kind: 'confirm', node: 'a', priority: 1, detail: 'Confirm draft' }] : [{ kind: 'stance', node: 'a', priority: 1, detail: 'Needs stance' }] };
    return { ok: [] };
  }), on: vi.fn(handler => { changed = handler; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist button')).not.toBeNull());
  (host.querySelector('.map-worklist button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-taken')).not.toBeNull());
  (host.querySelector('.map-taken button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-taken')?.textContent).toContain('Your stance counts now'));
  confirmed = true; changed?.({ type: 'changed' });
  await vi.waitFor(() => expect(host.querySelector('.map-taken')?.textContent).toContain('Your stance counts now'));
});
