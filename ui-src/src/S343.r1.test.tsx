/** S343 review regressions for the transcript page (design/TECHNICAL.md section 6). @vitest-environment jsdom */
import { render } from 'solid-js/web';
import { afterEach, expect, test, vi } from 'vitest';
import Map from './Map';
let dispose = () => {};
afterEach(() => { dispose(); document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'root', text: 'Plant trees?', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const record = { id: 'abc123', lines: [{ turn: 12, speaker: 'Eve', text: null, claims: ['Roots crack the sidewalks'], nodes: ['n1'] }], rejected: [] };
const install = (handler: (name: string, args: any) => any) => {
  window.watane = { call: vi.fn(async (name: string, args: any) => ({ ok: handler(name, args) })), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Map identity="local/deliberation" space="pool" question="q1" />, host);
  return host;
};
test('s343_ac1_map_imports_transcript_on_open_question_and_rereads', async () => {
  // F-PAG-5, F-TRN-1: import uses the open question and a new transcript read follows it.
  let imported = false; const calls: { name: string; args: any }[] = [];
  const host = install((name, args) => { calls.push({ name, args });
    if (name === 'api.map') return { question: 'q1', nodes: [root] };
    if (name === 'api.import-transcript') { imported = true; return record; }
    if (name === 'api.transcripts') return imported ? [record] : [];
    if (name === 'api.transcript-nodes') return imported ? [{ id: 'n1', text: 'Roots crack the sidewalks', kind: 'claim' }] : [];
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelector('#transcript-text')).not.toBeNull());
  await vi.waitFor(() => expect(calls.some(call => call.name === 'api.transcript-nodes')).toBe(true));
  const textarea = host.querySelector('#transcript-text') as HTMLTextAreaElement;
  textarea.value = 'Eve: Roots crack the sidewalks.'; textarea.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('.map-transcript button[type=submit]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('Transcript abc123'));
  expect(calls.find(call => call.name === 'api.import-transcript')?.args).toMatchObject({ space: 'pool', question: 'q1', text: 'Eve: Roots crack the sidewalks.' });
  expect(calls.findIndex(call => call.name === 'api.transcripts' && calls.indexOf(call) > calls.findIndex(row => row.name === 'api.import-transcript'))).toBeGreaterThan(-1);
  for (const selector of ['#claim-target', '#edge-source', '#edge-target', '#stance-node']) {
    expect((host.querySelector(selector) as HTMLSelectElement).textContent).toContain('Roots crack the sidewalks');
  }
});
test('regress_S343_extractor_raise_is_not_retractable_as_page_raise', async () => {
  // F-PAG-5, F-TRN-4: Alice cannot retract Eve's extractor raise as her page raise.
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [root] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:pool:caller:page;operation:transcript:abc;turn:12;speaker:Eve' }], arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(host.querySelector('.map-detail')?.textContent).toContain('Extractor (said by Eve, turn 12)');
  expect(host.querySelector('.map-detail')?.textContent).not.toContain('Retract page raise');
});
test('regress_S343_mapped_draft_reads_as_the_participant', async () => {
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [root] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:pool:caller:page;operation:transcript:abc;turn:12;speaker:Alice' }], arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('Raised by you (pending confirmation)'));
});
test('s343_ac2_detail_shows_utterances_and_quote_only_when_stored', async () => {
  // F-TRN-5: detail reads provenance from C4; only consented records have quotes.
  const second = { ...root, id: 'other', text: 'Other claim' };
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [root, second] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };
    if (name === 'api.utterances') return args.node === 'root' ? [{ transcript: 'abc', turn: 12, speaker: 'Eve', quote: 'Roots crack the sidewalks' }] : [{ transcript: 'def', turn: 13, speaker: 'Bob', quote: null }];
    return [];
  });
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card button').length).toBe(2));
  (host.querySelectorAll('.map-node-card button')[0] as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('Roots crack the sidewalks'));
  (host.querySelectorAll('.map-node-card button')[1] as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('Bob'));
  expect(host.querySelector('.map-detail')?.textContent).not.toContain('“Roots crack the sidewalks”');
  expect(host.querySelector('.map-detail')?.textContent).not.toContain('“”');
});

test('regress_S343_open_transcript_claim_focuses_its_detail', async () => {
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [root] };
    if (name === 'api.transcripts') return [record];
    if (name === 'api.transcript-nodes') return [{ id: 'n1', text: 'Roots crack the sidewalks', kind: 'claim' }];
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };
    return [];
  });
  const open = await vi.waitFor(() => {
    const button = host.querySelector('.map-transcript button.map-link') as HTMLButtonElement | null;
    expect(button).not.toBeNull();
    return button!;
  });
  open.click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('Roots crack the sidewalks'));
  expect(document.activeElement).toBe(host.querySelector('.map-detail'));
});

test('regress_S343_withdrawn_quote_consent_rereads_transcripts', async () => {
  // F-TRN-5, F-TRN-6: a refused withdrawal has erased quotes, so the page must re-read.
  let quoted = true;
  const line = () => ({ turn: 1, speaker: 'Eve', text: quoted ? 'Roots crack the sidewalks' : null, claims: [], nodes: [] });
  window.watane = { on: vi.fn(), call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [root] } };
    if (name === 'api.import-transcript') { quoted = false; return { err: 'transcript_quote_consent_changed' }; }
    if (name === 'api.transcripts') return { ok: [{ id: 'abc123', lines: [line()], rejected: [] }] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'root', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Map identity="local/deliberation" space="pool" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-transcript article')?.textContent).toContain('“Roots crack the sidewalks”'));
  const textarea = host.querySelector('#transcript-text') as HTMLTextAreaElement;
  textarea.value = 'Eve: Roots crack the sidewalks.'; textarea.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('.map-transcript button[type=submit]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')?.textContent).toContain('Quote permission changed'));
  await vi.waitFor(() => expect(host.querySelector('.map-transcript article')?.textContent).not.toContain('Roots crack the sidewalks'));
});
