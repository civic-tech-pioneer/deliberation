/** S360 page behavior: outside judge impressions and "Show on map" (design/TECHNICAL.md sections 5-6). @vitest-environment jsdom */
import { render } from 'solid-js/web';
import { afterEach, expect, test, vi } from 'vitest';
import Map from './Map';
let dispose = () => {};
afterEach(() => { dispose(); document.body.innerHTML = ''; vi.restoreAllMocks(); });
const node = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const record = { id: 'abc123', lines: [
  { turn: 1, speaker: 'Eve', text: null, claims: ['A'], nodes: ['a'] },
  { turn: 2, speaker: 'Bob', text: null, claims: ['B'], nodes: ['b'] }], rejected: [] };
const install = (handler: (name: string, args: any) => any) => {
  window.watane = { call: vi.fn(async (name: string, args: any) => ({ ok: handler(name, args) })), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Map identity="local/deliberation" space="pool" question="q1" />, host);
  return host;
};
const impression = (suffix: string) => ({ author: 'self', voice: 'agent:local/agent', kind: 'local/deliberation#deliberation.impression', 'per-mille': 600, basis: 'assessment', state: 'stated', provenance: `local/deliberation:pool:caller:local/agent;operation:impression;judge:caller:local/agent;${suffix}` });
const detailOf = async (entries: unknown[]) => {
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [node('a', 'Claim A')] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries, arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  (host.querySelector('.map-node-card button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  return host.querySelector('.map-detail')!.textContent ?? '';
};
test('ac1_f_jdg_3_outside_judge_reads_caller_participant_and_model', async () => {
  const text = await detailOf([impression('participant:page;model:m1')]);
  expect(text).toContain('judge (local/agent) for you'); // F-JDG-3
  expect(text).toContain('m1'); // F-JDG-1 model
  expect(text).not.toContain('outside my knowledge');
});
test('ac1_f_jdg_3_participant_name_and_outside_knowledge', async () => {
  const text = await detailOf([impression('participant:alice;model:m1;outside-knowledge')]);
  expect(text).toContain('judge (local/agent) for alice'); // F-JDG-3
  expect(text).toContain('outside my knowledge (counts one half)'); // F-JDG-3
});
test('ac1_jev_labels_unchanged', async () => {
  const text = await detailOf([{ ...impression(''), provenance: 'local/deliberation:pool:judge:jev;request:r1;participant:page' }]);
  expect(text).toContain('judge (Jev) for you');
  expect(text).toContain('Jev judged for a participant');
});
test('ac2_f_shw_d7_show_on_map_marks_cards_and_moves_or_clears', async () => {
  const host = install(name => {
    if (name === 'api.map') return { question: 'q1', nodes: [node('a', 'Claim A'), node('b', 'Claim B')] };
    if (name === 'api.transcripts') return [record];
    return [];
  });
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card')).toHaveLength(2));
  await vi.waitFor(() => expect(host.querySelectorAll('.map-transcript li button[aria-pressed]')).toHaveLength(2));
  const [one, two] = Array.from(host.querySelectorAll('.map-transcript li button[aria-pressed]')) as HTMLButtonElement[];
  const marked = () => Array.from(host.querySelectorAll('.map-node-card')).map(card => card.classList.contains('map-card-from-line'));
  expect(marked()).toEqual([false, false]);
  one.click();
  expect(marked()).toEqual([true, false]); // F-SHW-D7
  expect(host.querySelector('.map-card-from-line')!.textContent).toContain('raised by the chosen line'); // F-SHW-D7
  two.click();
  expect(marked()).toEqual([false, true]); // F-SHW-D7 moves
  two.click();
  expect(marked()).toEqual([false, false]); // F-SHW-D7 clears
});
test('s365_ac1_f_shw_d7_claim_source_opens_and_highlights_its_line', async () => {
  const scroll = vi.fn();
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scroll });
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [node('a', 'Claim A')] };
    if (name === 'api.transcripts') return [record];
    if (name === 'api.utterances') return [{ transcript: record.id, turn: 1, speaker: 'Eve', quote: null }];
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button.map-link')).not.toBeNull());
  (host.querySelector('.map-node-card button.map-link') as HTMLButtonElement).click();
  const line = host.querySelector(`#transcript-line-${record.id}-1`) as HTMLElement;
  expect(line.classList.contains('map-transcript-selected')).toBe(true); // F-SHW-D7
  await vi.waitFor(() => expect(document.activeElement).toBe(line)); // F-SHW-D7
  expect(scroll).toHaveBeenCalledWith({ block: 'center' }); // F-SHW-D7
  (host.querySelector('.map-node-card button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail button.map-link')).not.toBeNull());
  (host.querySelector('.map-detail button.map-link') as HTMLButtonElement).click();
  expect(line.classList.contains('map-transcript-selected')).toBe(true); // F-SHW-D7
  await vi.waitFor(() => expect(document.activeElement).toBe(line)); // F-SHW-D7
});
test('ac1_detail_source_controls_identify_the_selected_turn', async () => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  const sourceRecord = { ...record, lines: [...record.lines, { turn: 3, speaker: 'Eve', text: 'A again', claims: ['A'], nodes: ['a'] }] };
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [node('a', 'Claim A')] };
    if (name === 'api.transcripts') return [sourceRecord];
    if (name === 'api.utterances') return [
      { transcript: record.id, turn: 1, speaker: 'Eve', quote: 'A' },
      { transcript: record.id, turn: 3, speaker: 'Eve', quote: 'A again' },
      { transcript: 'other-record', turn: 3, speaker: 'Bob', quote: 'A elsewhere' },
    ];
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button.secondary')).not.toBeNull());
  (host.querySelector('.map-node-card button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-detail-source button')).toHaveLength(3));
  const buttons = Array.from(host.querySelectorAll('.map-detail-source button')) as HTMLButtonElement[];
  expect(buttons.map(button => button.getAttribute('aria-current'))).toEqual([null, null, null]);
  buttons[1].click();
  expect(buttons.map(button => button.getAttribute('aria-current'))).toEqual([null, 'location', null]);
  expect(host.querySelector('#transcript-line-abc123-3')?.getAttribute('aria-current')).toBe('location');
  buttons[2].click();
  expect(buttons.map(button => button.getAttribute('aria-current'))).toEqual([null, null, 'location']);
});
test('regress_S365_stale_line_highlight_after_inspecting_another_claim', async () => {
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [node('a', 'Claim A'), node('b', 'Claim B')] };
    if (name === 'api.transcripts') return [record];
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card button.map-link')).toHaveLength(2));
  const [cardA, cardB] = Array.from(host.querySelectorAll('.map-node-card')) as HTMLElement[];
  (cardA.querySelector('button.map-link') as HTMLButtonElement).click();
  (cardB.querySelector('button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const selected = () => Array.from(host.querySelectorAll('.map-transcript-selected')).map(li => li.id);
  await vi.waitFor(() => expect(selected()).toEqual(['transcript-line-abc123-2'])); // F-SHW-D7
});
test('regress_S365_claim_frames_every_source_line', async () => {
  const multi = { ...record, lines: [record.lines[0], record.lines[1], { turn: 3, speaker: 'Eve', text: null, claims: ['A'], nodes: ['a'] }] };
  const host = install(name => {
    if (name === 'api.map') return { question: 'q1', nodes: [node('a', 'Claim A')] };
    if (name === 'api.transcripts') return [multi];
    return [];
  });
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button.map-link')).not.toBeNull());
  (host.querySelector('.map-node-card button.map-link') as HTMLButtonElement).click();
  expect([1, 2, 3].map(turn => host.querySelector(`#transcript-line-abc123-${turn}`)?.classList.contains('map-transcript-selected'))).toEqual([true, false, true]); // F-SHW-D7
});
test('regress_S365_detail_line_then_inspect_other_claim_reframes', async () => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [node('a', 'Claim A'), node('b', 'Claim B')] };
    if (name === 'api.transcripts') return [record];
    if (name === 'api.utterances') return args.node === 'a' ? [{ transcript: record.id, turn: 1, speaker: 'Eve', quote: null }] : [];
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card button.map-link')).toHaveLength(2));
  const [cardA, cardB] = Array.from(host.querySelectorAll('.map-node-card')) as HTMLElement[];
  const selected = () => Array.from(host.querySelectorAll('.map-transcript-selected')).map(li => li.id);
  (cardA.querySelector('button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail button.map-link')).not.toBeNull());
  (host.querySelector('.map-detail button.map-link') as HTMLButtonElement).click();
  expect(selected()).toEqual(['transcript-line-abc123-1']);
  (cardB.querySelector('button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(selected()).toEqual(['transcript-line-abc123-2'])); // F-SHW-D7
});
test('regress_S365_show_on_map_clears_chosen_line', async () => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  const host = install((name, args) => {
    if (name === 'api.map') return { question: 'q1', nodes: [node('a', 'Claim A'), node('b', 'Claim B')] };
    if (name === 'api.transcripts') return [record];
    if (name === 'api.utterances') return args.node === 'a' ? [{ transcript: record.id, turn: 1, speaker: 'Eve', quote: null }] : [];
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] };
    return [];
  });
  await vi.waitFor(() => expect(host.querySelectorAll('.map-transcript li button[aria-pressed]')).toHaveLength(2));
  const selected = () => Array.from(host.querySelectorAll('.map-transcript-selected')).map(li => li.id);
  ((host.querySelector('.map-node-card') as HTMLElement).querySelector('button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail button.map-link')).not.toBeNull());
  (host.querySelector('.map-detail button.map-link') as HTMLButtonElement).click();
  expect(selected()).toEqual(['transcript-line-abc123-1']);
  (host.querySelectorAll('.map-transcript li button[aria-pressed]')[1] as HTMLButtonElement).click();
  expect(selected()).toEqual([]); // F-SHW-D7
});
