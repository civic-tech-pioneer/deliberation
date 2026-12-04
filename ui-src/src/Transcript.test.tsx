/** Transcript page behavior (design/TECHNICAL.md section 6). @vitest-environment jsdom */
import { render } from 'solid-js/web';
import { afterEach, expect, test, vi } from 'vitest';
import Transcript from './Transcript';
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
