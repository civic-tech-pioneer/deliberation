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
  render(() => <Map space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="r"]')).not.toBeNull());
  const selected = host.querySelector('#stance-node') as HTMLSelectElement;
  selected.value = 'r'; selected.dispatchEvent(new Event('change', { bubbles: true }));
  selected.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.stance', expect.anything()));
  await wait(300);
  expect(host.textContent).toContain('Your stance counts now');
});
