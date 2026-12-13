/** Recovered round and explicit draft confirmation on the map (TECHNICAL 4–6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('F-PAG-7 F-EXP-8 AF3 recovered role draft stays private until its creator confirms', async () => {
  let pending = true;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [] } };
    if (name === 'api.round-progress') return { ok: { id: 'q', number: 1, state: 'done', outcome: null,
      steps: [{ name: 'proposer', state: 'failed', failure: 'unavailable:service' }],
      drafts: pending ? [{ id: 'd1', node: 'r', proposer: 'proposer-2', text: 'Keep the library open', polarity: 'support' }] : [] } };
    if (name === 'api.confirm-round-draft') { pending = false; return { ok: 'n1' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map space="s" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('Keep the library open'));
  expect(host.querySelector('[aria-label="Question round"]')?.textContent).toContain('The role is unavailable.');
  (host.querySelector('[aria-label="Question round"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.confirm-round-draft', { space: 's', question: 'q', draft: 'd1' }));
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Question round"]')?.textContent).not.toContain('Keep the library open'));
});
