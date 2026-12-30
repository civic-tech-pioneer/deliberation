/** Page-call concurrency regression for transcript import (#191, TECHNICAL 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import App from './App';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; history.replaceState(null, '', '/'); vi.restoreAllMocks(); });

it('regress_S563_transcript_import_refreshes_within_host_page_call_limit', async () => {
  // F-TRN-1, F-PAG-5: import's three scoped events and reconnect event cannot exceed the host's 32 calls.
  history.replaceState(null, '', '?space=pool&question=q1');
  const nodes = Array.from({ length: 36 }, (_, i) => ({ id: `n${i}`, text: `Claim ${i}`, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true }));
  const handlers: ((event: unknown) => void)[] = [];
  let inFlight = 0;
  let peak = 0;
  let refused = 0;
  let imported = false;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.identity') return { ok: 'local/deliberation' };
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
    if (name === 'api.list') return { ok: Array.from({ length: 40 }, (_, i) => ({ id: i === 0 ? 'q1' : `q${i}`, subject: `s${i}`, title: `Question ${i}`, roots: ['n0'], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } })) };
    if (name === 'api.map') return { ok: { question: 'q1', nodes } };
    if (name === 'api.answer') return { ok: [] };
    if (name === 'api.transcripts') return { ok: imported ? [{ id: 'imported', lines: [], rejected: [] }] : [] };
    if (name === 'api.transcript-nodes') return { ok: [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'n0', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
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
  await vi.waitFor(() => expect(inFlight).toBe(0));
  expect(refused).toBe(0);
  expect(peak).toBeLessThanOrEqual(32);
  dispose();
});

it('s563_p1_1_changed_mid_refresh_shows_latest_list_and_map', async () => {
  // F-PAG-5: a later change is not lost while the first list read is still pending.
  history.replaceState(null, '', '?space=pool&question=q1');
  let releaseFirst!: () => void;
  const held = new Promise<void>(resolve => { releaseFirst = resolve; });
  const handlers: ((event: unknown) => void)[] = [];
  let first = true;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.identity') return { ok: 'local/deliberation' };
    if (name === 'api.list') {
      if (first) {
        first = false;
        await held;
        return { ok: [{ id: 'q1', subject: 's1', title: 'Question v1', roots: ['n1'], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] };
      }
      return { ok: [{ id: 'q1', subject: 's1', title: 'Question v2', roots: ['n2'], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] };
    }
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [{ id: 'n2', text: 'Claim v2', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true }] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'n2', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <App />, host);
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.list', { space: 'pool' }));
  handlers.forEach(handler => handler({ type: 'changed' }));
  releaseFirst();
  await vi.waitFor(() => expect(host.textContent).toContain('Question v2'));
  await vi.waitFor(() => expect(host.textContent).toContain('Claim v2'));
  expect(host.textContent).not.toContain('Question v1');
  dispose();
});

it('s563_p1_5_import_status_does_not_wait_for_detail_reads', async () => {
  // F-TRN-1: the successful import is acknowledged while the refreshed map details load.
  let releaseDetails!: () => void;
  const held = new Promise<void>(resolve => { releaseDetails = resolve; });
  let imported = false;
  const node = { id: 'n1', text: 'Claim', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.import-transcript') { imported = true; return { ok: { id: 't1', lines: [], rejected: [] } }; }
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [node] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) {
      if (imported) await held;
      return { ok: { id: 'n1', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    }
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="pool" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('#transcript-text')).not.toBeNull());
  const input = host.querySelector('#transcript-text') as HTMLTextAreaElement;
  input.value = 'Eve: Claim.'; input.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('.map-transcript button[type=submit]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(imported).toBe(true));
  await vi.waitFor(() => expect(host.textContent).toContain('Transcript imported.'));
  releaseDetails();
  dispose();
});
