/** S316 review regressions for raise labels, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Should the pool stay open?', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const mount = (entries: unknown[]) => {
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries, arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="s316" question="q" />, host);
  return host;
};
const raise = (voice: string, source: string) => ({ author: 'self', voice, kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: `local/deliberation:s316:${source}` });
it.each([
  ['agent:local/deliberation', 'session:s1', 'Raised by proposer (agent session)'],
  ['agent:local/deliberation', 'operation:raise-claim', 'Raised by Deliberation (Capability)'],
  ['person:x', 'session:s1', 'Raised by x'],
  ['agent:local/deliberation', 'caller:agent:bob;operation:raise-claim', 'Raised by agent (bob)'],
  ['agent:local/deliberation', 'caller:alice;operation:raise-claim', 'Raised by alice'],
])('f1_1_raise_label_%s_%s', async (voice, source, expected) => {
  const host = mount([raise(voice, source)]);
  await vi.waitFor(() => expect(host.querySelector('.map-raisers')?.textContent?.trim()).toBe(expected));
});
