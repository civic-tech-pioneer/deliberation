/** Review regression: the live map re-reads on watane's real event shapes (design/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = (credence: number) => ({ id: 'r1', text: 'Should the pool stay open until ten?', kind: 'claim', polarity: null, source: null, target: null, credence, settled: true, raised: false });
it('regress_S269_live_map_refreshes_on_mod_changed_event', async () => {
  let credence = 700;
  let handler: ((event: unknown) => void) | undefined;
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [root(credence)] } };
    if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': credence, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.cruxes') return { ok: [] };
    if (name === 'api.worklist') return { ok: [] };
    return { ok: null };
  }), on: vi.fn((h: (event: unknown) => void) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="bo" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-credence-fill')?.getAttribute('style')).toContain('width: 70%'));
  credence = 300;
  handler?.({ type: 'event', from: 'deliberation', interface: 'mods:deliberation/changes@0.1.0', function: 'changed', args: { space: 'bo', question: 'q1' } });
  await vi.waitFor(() => expect(host.querySelector('.map-credence-fill')?.getAttribute('style')).toContain('width: 30%'), { timeout: 2000 });
});
