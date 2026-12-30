/** S630 review red test (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Plant shade trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
it('regress_S630_raise_refusal_survives_change', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let slowMap = false;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') { if (slowMap) await wait(50); return { ok: { question: 'q', nodes: [root] } }; }
    if (name === 'api.raise-claim') { slowMap = true; handler({ type: 'changed' }); await wait(5); return { err: 'self_state_not_granted' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn((h: typeof handler) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#claim-text')).not.toBeNull());
  const claim = host.querySelector('#claim-text') as HTMLTextAreaElement;
  claim.value = 'Trees lower summer heat'; claim.dispatchEvent(new Event('input', { bubbles: true }));
  claim.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.raise-claim', expect.anything()));
  await wait(300);
  expect(host.querySelector('p.error')?.textContent ?? '').toContain("Deliberation can't state as you yet.");
});
