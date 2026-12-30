/** S567 question switch regressions, owned by design/map/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

const node = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const detail = (id: string, entries: unknown[] = []) => ({ id, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries, arguments: [] });
const tick = () => new Promise(resolve => setTimeout(resolve, 20));

it('ac1_196_p2_1_drops_late_inspect_after_question_switch', async () => {
  let aReads = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const call = vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: args.question === 'qa' ? [node('a', 'Alpha claim')] : [node('b', 'Beta claim')] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) { if (args.node === 'a' && ++aReads === 2) await held; return { ok: detail(args.node!) }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Alpha claim'));
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(aReads).toBe(2));
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  release();
  await new Promise(resolve => setTimeout(resolve, 20));
  expect(host.querySelector('.map-detail')).toBeNull();
  dispose();
});

it('ac2_200_p3_2_drops_late_inspect_error_after_question_switch', async () => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let aReads = 0;
  let bReads = 0;
  const call = vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', args.question === 'qa' ? 'Alpha claim' : 'Beta claim')] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) {
      if (args.node === 'a' && ++aReads === 2) { await held; return { err: 'old_question_error' }; }
      if (args.node === 'b') bReads += 1;
      return { ok: detail(args.node!) };
    }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(aReads).toBe(2));
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  await vi.waitFor(() => expect(bReads).toBeGreaterThan(0));
  release(); await tick();
  expect(host.querySelector('.live-map [role=alert]')).toBeNull();
  dispose();
});

it('ac2_196_p2_2_clears_taken_work_after_question_switch', async () => {
  window.watane = { call: vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', args.question === 'qa' ? 'Alpha claim' : 'Beta claim')] } };
    if (name === 'api.worklist') return { ok: args.question === 'qa' ? [{ kind: 'crux', node: 'a', priority: 1, detail: 'Check' }] : [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: detail(args.node!) };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist button')).not.toBeNull());
  (host.querySelector('.map-worklist button') as HTMLButtonElement).click();
  expect(host.querySelector('.map-taken')).not.toBeNull();
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  expect(host.querySelector('.map-taken')).toBeNull();
  dispose();
});

it('ac2_196_p2_2_clears_transcript_selection_after_question_switch', async () => {
  window.watane = { call: vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', args.question === 'qa' ? 'Alpha claim' : 'Beta claim')] } };
    if (name === 'api.transcripts') return { ok: args.question === 'qa' ? [{ id: 'ta', lines: [{ turn: 1, speaker: 'Alice', text: 'Alpha', claims: ['a'], nodes: ['a'] }], rejected: [] }] : [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: detail(args.node!) };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-transcript button[aria-pressed]')).not.toBeNull());
  (host.querySelector('.map-transcript button[aria-pressed]') as HTMLButtonElement).click();
  expect(host.querySelector('.map-transcript button[aria-pressed=true]')).not.toBeNull();
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  setQuestion('qa');
  await vi.waitFor(() => expect(host.querySelector('.map-transcript button[aria-pressed]')).not.toBeNull());
  expect(host.querySelector('.map-transcript button[aria-pressed=true]')).toBeNull();
  dispose();
});

it('regress_S567_taken_mark_cleared_after_question_switch', async () => {
  window.watane = { call: vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    const id = args.question === 'qa' ? 'a' : 'b';
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(id, 'yes')] } };
    if (name === 'api.worklist') return { ok: [{ kind: 'crux', node: id, priority: 1, detail: 'Check' }] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: detail(args.node!) };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist li button')).not.toBeNull());
  (host.querySelector('.map-worklist li button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-worklist [role=status]')?.textContent).toBe('Taken'));
  setQuestion('qb');
  await vi.waitFor(() => expect(host.querySelector('.map-taken')).toBeNull());
  await vi.waitFor(() => expect(host.querySelector('.map-worklist li button')).not.toBeNull());
  expect(host.querySelector('.map-worklist [role=status]')).toBeNull();
  setQuestion('qa');
  await vi.waitFor(() => expect(vi.mocked(window.watane.call).mock.calls.filter(([name, args]) => name === 'api.worklist' && (args as { question?: string }).question === 'qa').length).toBeGreaterThan(1));
  await tick();
  expect(host.querySelector('.map-worklist [role=status]')).toBeNull();
  dispose();
});

it('ac2_196_p2_2_clears_stance_draft_note_after_question_switch', async () => {
  const draft = { kind: 'x.deliberation.stance', state: 'draft', voice: 'self', 'per-mille': 500, source: 'caller:page;' };
  window.watane = { call: vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', args.question === 'qa' ? 'Alpha claim' : 'Beta claim')] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: detail(args.node!, args.node === 'a' ? [draft] : []) };
    if (name === 'api.stance') return { ok: null };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Alpha claim'));
  const select = host.querySelector('#stance-node') as HTMLSelectElement;
  select.value = 'a'; select.dispatchEvent(new Event('change', { bubbles: true }));
  select.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.textContent).toContain('Your stance counts now'));
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  await tick();
  expect(host.textContent).not.toContain('Your stance counts now');
  dispose();
});

it('claim_target_from_previous_question_is_not_sent_under_next', async () => {
  const call = vi.fn(async (name: string, args: { question?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', args.question === 'qa' ? 'Alpha claim' : 'Beta claim')] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: detail('a') };
    return { ok: null };
  });
  window.watane = { call, on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Alpha claim'));
  const target = host.querySelector('#claim-target') as HTMLSelectElement;
  target.value = 'a'; target.dispatchEvent(new Event('change', { bubbles: true }));
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  const text = host.querySelector('#claim-text') as HTMLTextAreaElement;
  text.value = 'Beta reply'; text.dispatchEvent(new Event('input', { bubbles: true }));
  text.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.raise-claim', expect.anything()));
  expect(call).toHaveBeenCalledWith('api.raise-claim', expect.objectContaining({ question: 'qb', target: null }));
  dispose();
});

it('ac3_196_p2_3_stale_refresh_keeps_newer_error', async () => {
  let releaseSummary!: () => void;
  const heldSummary = new Promise<void>(resolve => { releaseSummary = resolve; });
  let releaseMap!: () => void;
  const heldMap = new Promise<void>(resolve => { releaseMap = resolve; });
  let summaryStarted = false;
  const call = vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') {
      if (args.question === 'qb') await heldMap;
      return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', 'Claim')] } };
    }
    if ((name === 'api.inspect' || name === 'api.inspect-question')) { summaryStarted = true; await heldSummary; return { ok: detail(args.node!) }; }
    if (name === 'api.raise-claim') return { err: 'newer_action_error' };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(summaryStarted).toBe(true));
  setQuestion('qb');
  const text = host.querySelector('#claim-text') as HTMLTextAreaElement;
  text.value = 'New claim'; text.dispatchEvent(new Event('input', { bubbles: true }));
  text.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.querySelector('.live-map [role=alert]')?.textContent).toContain('Newer action error'));
  releaseSummary();
  await tick();
  expect(host.querySelector('.live-map [role=alert]')?.textContent).toContain('Newer action error');
  releaseMap();
  dispose();
});

it('p1_1_late_write_failure_does_not_show_under_next_question', async () => {
  let releaseWrite!: () => void;
  const heldWrite = new Promise<void>(resolve => { releaseWrite = resolve; });
  const call = vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') {
      if (args.question === 'qb') await new Promise(() => {});
      return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', 'Claim')] } };
    }
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: detail(args.node!) };
    if (name === 'api.raise-claim') { await heldWrite; return { err: 'old_question_error' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Claim'));
  const text = host.querySelector('#claim-text') as HTMLTextAreaElement;
  text.value = 'Old claim'; text.dispatchEvent(new Event('input', { bubbles: true }));
  text.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.raise-claim', expect.objectContaining({ question: 'qa' })));
  setQuestion('qb');
  releaseWrite();
  await tick();
  expect(host.querySelector('.live-map [role=alert]')).toBeNull();
  dispose();
});

it('regress_S567_transcript_draft_cleared_after_question_switch', async () => {
  const call = vi.fn(async (name: string, args: { question?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', args.question === 'qa' ? 'Alpha claim' : 'Beta claim')] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Alpha claim'));
  const text = host.querySelector('#transcript-text') as HTMLTextAreaElement;
  text.value = 'Dana: Alpha only.'; text.dispatchEvent(new Event('input', { bubbles: true }));
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  const after = host.querySelector('#transcript-text') as HTMLTextAreaElement;
  const leftOver = after.value;
  after.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await tick();
  expect(leftOver).toBe('');
  expect(call).not.toHaveBeenCalledWith('api.import-transcript', expect.objectContaining({ question: 'qb', text: 'Dana: Alpha only.' }));
  dispose();
});

it('p2_8_transcript_edge_link_uses_map_endpoints', async () => {
  const edge = { ...node('edge', 'attack'), kind: 'edge', polarity: 'attack', source: 'a', target: 'b' };
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'qa', nodes: [node('a', 'Park lanes help'), node('b', 'Buses are slow'), edge] } };
    if (name === 'api.transcript-nodes') return { ok: [{ id: 'edge', text: 'attack', kind: 'edge' }] };
    if (name === 'api.transcripts') return { ok: [{ id: 't1', lines: [{ turn: 1, speaker: 'Dana', text: 'Park lanes help', claims: [], nodes: ['edge'] }], rejected: [] }] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: detail('edge') };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question="qa" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-transcript-claims button')?.textContent).toContain('Open argument:'));
  expect(host.querySelector('.map-transcript-claims button')?.textContent).toBe('Open argument: Park lanes help argues against Buses are slow');
  dispose();
});

it('p2_1_transcript_mapping_options_and_status_reset_on_switch', async () => {
  window.watane = { call: vi.fn(async (name: string, args: { question?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', 'Claim')] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.querySelector('#transcript-text')).not.toBeNull());
  const text = host.querySelector('#transcript-text') as HTMLTextAreaElement;
  text.value = 'Dana: One claim'; text.dispatchEvent(new Event('input', { bubbles: true }));
  await vi.waitFor(() => expect(host.querySelector('select[aria-label="Map Dana"]')).not.toBeNull());
  const mapping = host.querySelector('select[aria-label="Map Dana"]') as HTMLSelectElement;
  mapping.value = 'self'; mapping.dispatchEvent(new Event('change', { bubbles: true }));
  const checks = host.querySelectorAll('.map-transcript input[type=checkbox]') as NodeListOf<HTMLInputElement>;
  for (const check of Array.from(checks)) { check.checked = true; check.dispatchEvent(new Event('change', { bubbles: true })); }
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Claim'));
  expect((host.querySelector('#transcript-text') as HTMLTextAreaElement).value).toBe('');
  expect(host.querySelector('select[aria-label="Map Dana"]')).toBeNull();
  expect(Array.from(host.querySelectorAll('.map-transcript input[type=checkbox]')).every(check => !(check as HTMLInputElement).checked)).toBe(true);
  const fresh = host.querySelector('#transcript-text') as HTMLTextAreaElement;
  fresh.value = 'Eve: New claim'; fresh.dispatchEvent(new Event('input', { bubbles: true }));
  fresh.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.querySelector('.map-transcript [role=status]')?.textContent).toContain('Transcript imported.'));
  setQuestion('qa');
  await tick();
  expect(host.querySelector('.map-transcript [role=status]')).toBeNull();
  dispose();
});

it('p2_2_switch_fetches_the_new_question_map_once', async () => {
  const call = vi.fn(async (name: string, args: { question?: string }) => name === 'api.map'
    ? { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', 'Claim')] } }
    : { ok: [] });
  window.watane = { call, on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(call.mock.calls.some(([name, args]) => name === 'api.map' && args.question === 'qa')).toBe(true));
  setQuestion('qb');
  await vi.waitFor(() => expect(call.mock.calls.some(([name, args]) => name === 'api.map' && args.question === 'qb')).toBe(true));
  await tick();
  expect(call.mock.calls.filter(([name, args]) => name === 'api.map' && args.question === 'qb')).toHaveLength(1);
  dispose();
});
