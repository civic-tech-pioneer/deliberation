/** Transcript page behavior (design/TECHNICAL.md section 6). @vitest-environment jsdom */
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, expect, test, vi } from 'vitest';
import Transcript, { type TranscriptRecord } from './Transcript';
let dispose = () => {};
afterEach(() => { dispose(); document.body.innerHTML = ''; });
test('ac1_f_trn_1_maps_speakers_and_submits_with_quote_consent', async () => {
  const imported = vi.fn(async () => {});
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[]} onImport={imported} onOpen={() => {}} />, host);
  const textarea = host.querySelector('textarea')!;
  textarea.value = 'Alice: Tests pass.\nEve: We need time.';
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  await vi.waitFor(() => expect(host.querySelectorAll('select')).toHaveLength(2));
  const select = host.querySelector('select')!;
  select.value = 'self'; select.dispatchEvent(new Event('change', { bubbles: true }));
  (host.querySelector('button[type=submit]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(imported).toHaveBeenCalledWith('Alice: Tests pass.\nEve: We need time.', [{ speaker: 'Alice', target: 'self' }, { speaker: 'Eve', target: 'nobody' }], false, false));
});
test('ac2_f_trn_5_shows_source_line_and_rejection', () => {
  const opened = vi.fn(); const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[{ id: 'abc123', lines: [{ turn: 12, speaker: 'Eve', text: 'Costs rise', claims: ['Costs rise'], nodes: ['n1'] }], rejected: [{ turn: 13, reason: 'empty claim' }] }]} selected="n1" onImport={async () => {}} onOpen={opened} />, host);
  expect(host.textContent).toContain('Eve, turn 12');
  expect(host.textContent).toContain('Turn 13: empty claim');
  expect(host.querySelector('.map-transcript-selected')).not.toBeNull();
  (host.querySelector('article button') as HTMLButtonElement).click(); expect(opened).toHaveBeenCalledWith('n1');
});

test('regress_S343_unlinked_transcript_claim_can_be_opened', () => {
  // F-TRN-5: a transcript node can open its detail before it reaches a root.
  const opened = vi.fn(); const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[{ id: 'abc123', lines: [{ turn: 12, speaker: 'Eve', text: null, claims: ['Roots crack the sidewalks'], nodes: ['n1'] }], rejected: [] }]} mapNodes={['root']} onImport={async () => {}} onOpen={opened} />, host);
  const button = host.querySelector('article li button') as HTMLButtonElement;
  expect(button).not.toBeNull();
  button.click(); expect(opened).toHaveBeenCalledWith('n1');
});

test('s548_1_ac1_ac2_f_shw_d7_source_lines_stay_visible_after_import', () => {
  const opened = vi.fn(); const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[{ id: 'abc123', lines: [{ turn: 12, speaker: 'Eve', text: 'Costs rise', claims: ['Costs rise'], nodes: ['n1'] }], rejected: [] }]} selected="n1" onImport={async () => {}} onOpen={opened} />, host);
  const importPanel = host.querySelector('details.map-transcript-import') as HTMLDetailsElement;
  expect(importPanel.open).toBe(false);
  expect(importPanel.querySelector('summary')?.textContent).toContain('Import');
  const source = host.querySelector('#transcript-line-abc123-12') as HTMLElement;
  expect(source.getAttribute('aria-current')).toBe('location');
  expect(source.textContent).toContain('Eve, turn 12');
  (source.querySelector('button') as HTMLButtonElement).click();
  expect(opened).toHaveBeenCalledWith('n1');
});

test('s548_r1_p1_1_f_shw_d7_import_form_opens_without_records', () => {
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[]} onImport={async () => {}} onOpen={() => {}} />, host);
  expect((host.querySelector('details.map-transcript-import') as HTMLDetailsElement).open).toBe(true);
});

test('s548_r1_p1_2_f_shw_d7_selected_line_marks_only_its_turn', () => {
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[{ id: 'abc123', lines: [
    { turn: 12, speaker: 'Eve', text: 'Costs rise', claims: ['Costs rise'], nodes: ['n1'] },
    { turn: 13, speaker: 'Eve', text: 'Costs rise again', claims: ['Costs rise'], nodes: ['n1'] },
  ], rejected: [] }]} selected="n1" selectedLine={{ transcript: 'abc123', turn: 13 }} onImport={async () => {}} onOpen={() => {}} />, host);
  expect(host.querySelector('#transcript-line-abc123-12')?.getAttribute('aria-current')).toBeNull();
  expect(host.querySelector('#transcript-line-abc123-13')?.getAttribute('aria-current')).toBe('location');
});

test('ac2_selected_line_names_and_opens_its_linked_claims', () => {
  const opened = vi.fn(); const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[{ id: 'abc123', lines: [{ turn: 4, speaker: 'Eve', text: 'Costs rise', claims: ['Costs rise', 'Delay hurts'], nodes: ['n1', 'n2'] }], rejected: [] }]} selectedLine={{ transcript: 'abc123', turn: 4 }} labels={{ n1: 'Costs rise', n2: 'Delay hurts' }} onImport={async () => {}} onOpen={opened} />, host);
  const line = host.querySelector('#transcript-line-abc123-4')!;
  expect(line.querySelector('.map-transcript-selection')?.textContent).toContain('Selected transcript line');
  expect(line.querySelector('.map-transcript-claims')?.textContent).toContain('Linked claims');
  const links = Array.from(line.querySelectorAll('.map-transcript-claims button')) as HTMLButtonElement[];
  expect(links.map(link => link.textContent)).toEqual(['Open Costs rise', 'Open Delay hurts']);
  links[1].click(); expect(opened).toHaveBeenCalledWith('n2');
});

test('p1_1_p1_3_edge_ids_do_not_shift_claim_labels_and_edges_are_named', () => {
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[{ id: 'abc123', lines: [{ turn: 1, speaker: 'Eve', text: null,
    claims: ['A', 'B'], nodes: ['claim-a', 'edge-a-b', 'claim-b'] }], rejected: [] }]}
    labels={{ 'claim-a': 'A', 'claim-b': 'B' }} kinds={{ 'claim-a': 'claim', 'edge-a-b': 'edge', 'claim-b': 'claim' }}
    onImport={async () => {}} onOpen={() => {}} />, host);
  const labels = Array.from(host.querySelectorAll('.map-transcript-claims button'), button => button.textContent);
  expect(labels).toEqual(['Open A', 'Open argument: unnamed link', 'Open B']);
});

test('ac1_claim_selection_marks_all_its_source_lines', () => {
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[{ id: 'abc123', lines: [
    { turn: 1, speaker: 'Eve', text: null, claims: ['A'], nodes: ['n1'] },
    { turn: 2, speaker: 'Bob', text: null, claims: ['B'], nodes: ['n2'] },
    { turn: 3, speaker: 'Eve', text: null, claims: ['A'], nodes: ['n1'] },
  ], rejected: [] }]} selected="n1" onImport={async () => {}} onOpen={() => {}} />, host);
  expect(Array.from(host.querySelectorAll('.map-transcript-selection')).map(mark => mark.closest('li')?.id)).toEqual(['transcript-line-abc123-1', 'transcript-line-abc123-3']);
  expect(Array.from(host.querySelectorAll('.map-transcript-selection')).map(mark => mark.textContent)).toEqual(['Source line for selected claim', 'Source line for selected claim']);
});

test('s548_r1_p1_3_f_shw_d7_import_confirmation_returns_to_panel_top', async () => {
  const host = document.createElement('div'); document.body.append(host);
  const [records, setRecords] = createSignal<TranscriptRecord[]>([]);
  dispose = render(() => <Transcript records={records()} onImport={async () => { setRecords([{ id: 'abc123', lines: [], rejected: [] }]); }} onOpen={() => {}} />, host);
  const panel = host.querySelector('.map-transcript') as HTMLElement;
  panel.scrollTop = 234;
  const textarea = host.querySelector('textarea')!;
  textarea.value = 'Eve: Bus fares rise.';
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('button[type=submit]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role=status]')?.textContent).toBe('Transcript imported.'));
  expect((host.querySelector('details.map-transcript-import') as HTMLDetailsElement).open).toBe(false);
  expect(panel.scrollTop).toBe(0);
});

test('ac2_f_trn_5_quote_and_agent_consent_reach_import', async () => {
  // F-TRN-2, F-TRN-5: consent reaches C4 explicitly.
  const imported = vi.fn(async () => {}); const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[]} onImport={imported} onOpen={() => {}} />, host);
  const textarea = host.querySelector('textarea')!; textarea.value = 'Eve: Bus fares rise.'; textarea.dispatchEvent(new Event('input', { bubbles: true }));
  const boxes = host.querySelectorAll('input[type=checkbox]') as NodeListOf<HTMLInputElement>;
  boxes[0].click(); boxes[1].click();
  (host.querySelector('button[type=submit]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(imported).toHaveBeenCalledWith('Eve: Bus fares rise.', [{ speaker: 'Eve', target: 'nobody' }], true, true));
});

test('regress_S343_changed_mapping_refusal_is_shown_on_page', async () => {
  // F-TRN-6: the participant sees why a changed reimport was refused.
  const host = document.createElement('div'); document.body.append(host);
  dispose = render(() => <Transcript records={[]} onImport={async () => { throw new Error('transcript_mapping_changed'); }} onOpen={() => {}} />, host);
  const textarea = host.querySelector('textarea')!;
  textarea.value = 'Eve: Bus fares rise.';
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('button[type=submit]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')?.textContent).toContain('different speaker mapping'));
});
