/** S630 r3 user-sim: the stance note against the host's real event order (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Plant shade trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
// On watane-dev 0.2.0 one stance write reaches the page as two mod `changed` events and one bare host `changed`;
// live, the reply often lands before the last one or two of them.
it('regress_S630_counts_now_survives_own_events_after_reply', async () => {
  let handler: (event: { type: string; function?: string; args?: { space?: string; question?: string } }) => void = () => {};
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if (name === 'api.stance') {
      handler({ type: 'event', function: 'changed', args: { space: 'demo', question: 'q' } });
      setTimeout(() => { handler({ type: 'event', function: 'changed', args: { space: 'demo', question: 'q' } }); handler({ type: 'changed' }); }, 0);
      return { ok: 's1' };
    }
    if (name === 'api.inspect-question') return { ok: { id: 'r', entries: [], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn((h: typeof handler) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="r"]')).not.toBeNull());
  const selected = host.querySelector('#stance-node') as HTMLSelectElement;
  selected.value = 'r'; selected.dispatchEvent(new Event('change', { bubbles: true }));
  selected.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.stance', expect.anything()));
  await wait(300);
  expect(host.textContent).toContain('Your stance counts now');
});

it.each(['steer', 'confirm-round-draft', 'dismiss-round-draft'])('S630 r3 P3.4 %s clears the write-error guard after success', async action => {
  let handler: (event: { type: string }) => void = () => {};
  let failMap = false;
  const round = { id: 'round', number: 1, state: 'waiting', steps: [], drafts: [{ id: 'd1', node: action === 'dismiss-round-draft' ? 'missing' : 'r', proposer: 'agent', text: 'Plant more trees', polarity: 'support' }], outcome: null };
  const exploration = { state: 'running', now: null, next: 'r', queue: [{ node: 'r', voi: 0.4, rounds: 0, priority: 0.4, steer: 'auto' }], stopped: null, 'claims-used': 0, 'rounds-used': 0, budget: { claims: 2, rounds: 1 }, threshold: 0.1 };
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return failMap ? { err: 'busy' } : { ok: { question: 'q', nodes: [root] } };
    if (name === 'api.answer' || name === 'api.cruxes' || name === 'api.research' || name === 'api.worklist') return { ok: [] };
    if (name === 'api.round-progress') return { ok: round };
    if (name === 'api.exploration') return { ok: exploration };
    if (name === 'api.inspect-question') return { ok: { id: 'r', entries: [], arguments: [] } };
    if (name === 'api.raise-claim') return { err: 'self_state_not_granted' };
    return { ok: null };
  });
  window.watane = { call, on: vi.fn((h: typeof handler) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#claim-text')).not.toBeNull());
  const claim = host.querySelector('#claim-text') as HTMLTextAreaElement;
  claim.value = 'Trees lower heat'; claim.dispatchEvent(new Event('input', { bubbles: true }));
  claim.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.querySelector('p.error')?.textContent).toContain("Deliberation can't state as you yet."));
  if (action === 'steer') {
    await vi.waitFor(() => expect(host.querySelector('.map-steer input[value="expand"]')).not.toBeNull());
    (host.querySelector('.map-steer input[value="expand"]') as HTMLInputElement).click();
  } else {
    const label = action === 'confirm-round-draft' ? 'Confirm proposal' : 'Dismiss proposal';
    await vi.waitFor(() => expect(Array.from(host.querySelectorAll('.map-explore button')).some(button => button.textContent === label)).toBe(true));
    (Array.from(host.querySelectorAll('.map-explore button')).find(button => button.textContent === label) as HTMLButtonElement).click();
  }
  await vi.waitFor(() => expect(call.mock.calls.some(([name]) => name === `api.${action}`)).toBe(true));
  await vi.waitFor(() => expect(host.querySelector('p.error')).toBeNull());
  failMap = true; handler({ type: 'changed' });
  await vi.waitFor(() => expect(host.querySelector('p.error')?.textContent).toBe('Busy.'));
});
