/** Page-call concurrency regression for transcript import (#191, TECHNICAL 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import App from './App';

afterEach(() => { document.body.innerHTML = ''; history.replaceState(null, '', '/'); vi.restoreAllMocks(); });

it('regress_S558_transcript_import_refreshes_within_host_page_call_limit', async () => {
  // F-TRN-1, F-PAG-5: import's three scoped events and reconnect event cannot exceed the host's 32 calls.
  history.replaceState(null, '', '?space=pool&question=q1');
  const nodes = Array.from({ length: 36 }, (_, i) => ({ id: `n${i}`, text: `Claim ${i}`, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true }));
  const handlers: ((event: unknown) => void)[] = [];
  let inFlight = 0;
  let peak = 0;
  let refused = 0;
  let imported = false;
  const call = vi.fn(async (name: string) => {
    inFlight++;
    peak = Math.max(peak, inFlight);
    if (inFlight > 32) { refused++; inFlight--; return { err: 'too many page calls' }; }
    await new Promise(resolve => setTimeout(resolve, 2));
    if (name === 'api.import-transcript') {
      imported = true;
      for (let i = 0; i < 3; i++) handlers.forEach(handler => handler({ type: 'event', function: 'changed', args: { space: 'pool', question: 'q1' } }));
      handlers.forEach(handler => handler({ type: 'changed' }));
    }
    inFlight--;
    if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's1', title: 'Question', roots: ['n0'], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] };
    if (name === 'api.map') return { ok: { question: 'q1', nodes } };
    if (name === 'api.answer') return { ok: [] };
    if (name === 'api.transcripts') return { ok: imported ? [{ id: 'imported', lines: [], rejected: [] }] : [] };
    if (name === 'api.transcript-nodes') return { ok: [] };
    if (name === 'api.inspect') return { ok: { id: 'n0', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <App />, host);
  await vi.waitFor(() => expect(host.querySelector('#transcript-text')).not.toBeNull());
  const input = host.querySelector('#transcript-text') as HTMLTextAreaElement;
  input.value = 'Eve: We should plant trees.'; input.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('.map-transcript button[type=submit]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('Transcript imported.'));
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.transcripts').length).toBeGreaterThan(1));
  expect(refused).toBe(0);
  expect(peak).toBeLessThanOrEqual(32);
  dispose();
});
