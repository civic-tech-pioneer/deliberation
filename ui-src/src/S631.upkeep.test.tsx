/** S631 next-action note behavior (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Plant shade trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const make = async (fail = false, missingDraft = false) => {
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if (name === 'api.worklist') return { ok: [{ kind: 'stance', node: 'r', priority: 1, detail: 'Needs stance' }] };
    if (name === 'api.exploration') return { ok: { state: 'running', now: null, next: 'r', queue: [{ node: 'r', voi: .4, rounds: 0, priority: .4, steer: 'auto' }], stopped: null, 'claims-used': 0, 'rounds-used': 0, budget: { claims: 2, rounds: 1 }, threshold: .1 } };
    if (name === 'api.round-progress') return { ok: { id: 'round', number: 1, state: 'waiting', steps: [], drafts: [{ id: 'd1', node: missingDraft ? 'missing' : 'r', proposer: 'agent', text: 'More shade', polarity: 'support' }], outcome: null } };
    if (name === 'api.stance') return fail ? { err: 'stance_refused' } : { ok: 's1' };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="r"]')).not.toBeNull());
  const select = host.querySelector('#stance-node') as HTMLSelectElement;
  select.value = 'r'; select.dispatchEvent(new Event('change', { bubbles: true }));
  select.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.querySelector(fail ? 'p.error' : '.map-participate [role="status"]')).not.toBeNull());
  return { host, call, select };
};

it('S631 AC1 F-PAG-5 another write clears the stance note', async () => {
  const { host, call } = await make();
  const claim = host.querySelector('#claim-text') as HTMLTextAreaElement;
  claim.value = 'Street trees help'; claim.dispatchEvent(new Event('input', { bubbles: true }));
  claim.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(call.mock.calls.some(([name]) => name === 'api.raise-claim')).toBe(true));
  expect(host.textContent).not.toContain('Your stance counts now');
});

it('S631 AC1 F-PAG-5 taking a worklist item clears the stance note', async () => {
  const { host } = await make();
  (host.querySelector('.kit-worklist button') as HTMLButtonElement).click();
  expect(host.textContent).not.toContain('Your stance counts now');
});

it.each(['steer', 'confirm-round-draft', 'dismiss-round-draft'])('S631 AC1 F-PAG-5 %s clears the stance note', async action => {
  const { host, call } = await make(false, action === 'dismiss-round-draft');
  await vi.waitFor(() => expect(host.querySelector('.map-explore')).not.toBeNull());
  if (action === 'steer') {
    (host.querySelector('.map-steer input[value="expand"]') as HTMLInputElement).click();
  } else {
    (Array.from(host.querySelectorAll('.map-explore button')).find(button => button.textContent === (action === 'confirm-round-draft' ? 'Confirm proposal' : 'Dismiss proposal')) as HTMLButtonElement).click();
  }
  await vi.waitFor(() => expect(call.mock.calls.some(([name]) => name === `api.${action}`)).toBe(true));
  expect(host.textContent).not.toContain('Your stance counts now');
});

it.each([false, true])('S631 AC1 F-PAG-5 choosing no node clears %s stance feedback', async fail => {
  const { host, select } = await make(fail);
  select.value = ''; select.dispatchEvent(new Event('change', { bubbles: true }));
  expect(host.textContent).not.toContain('Your stance counts now');
  expect(host.querySelector('p.error')).toBeNull();
});
