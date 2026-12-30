/** S309 round-3 regressions, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Yes', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: false };
const raise = (voice: string, provenance: string) => ({ author: 'self', voice, kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance });
const mount = (entries: unknown[]) => {
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries, arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="town" question="q" />, host);
  return host;
};
const inspect = async (host: HTMLElement) => {
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Inspect') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
};
it('regress_S309_live_proposer_role_raise_is_not_labelled_you', async () => {
  const host = mount([raise('agent:local/deliberation/proposer-claim/proposer', 'local/deliberation:town:session:mock-1')]);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card')).not.toBeNull());
  expect(host.querySelector('.map-raisers')?.textContent).not.toContain('Raised by');
  await inspect(host);
  expect(host.querySelector('.map-raiser-values')?.textContent ?? '').not.toContain('Raised by');
});
