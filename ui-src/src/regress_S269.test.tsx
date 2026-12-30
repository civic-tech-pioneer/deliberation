/** Review regressions for the live map, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

const root = (credence: number) => ({ id: 'r1', text: 'Should the pool stay open until ten?', kind: 'claim', polarity: null, source: null, target: null, credence, settled: true, raised: false });

it('regress_S269_page_shows_judge_not_available_and_skipped_proposer', async () => {
  window.watane = { call: vi.fn(async name => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [root(500)] } };
    if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': 500, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.cruxes') return { ok: [{ node: 'r1', voi: 1, sway: 1 }] };
    if (name === 'api.worklist') return { ok: [
      { kind: 'failure', node: 'q1', priority: 0, detail: 'proposer skipped: session_refused' },
      { kind: 'failure', node: 'q1', priority: 0, detail: 'judge not available: judge-unavailable' },
    ] };
    return { ok: null };
  }), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="bo" question="q1" />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Should the pool stay open until ten?'));
  await vi.waitFor(() => expect(host.textContent?.toLowerCase()).toContain('judge not available'));
  expect(host.textContent?.toLowerCase()).toContain('proposer could not start');
});

it('regress_S269_credence_fill_keeps_its_element_when_map_refreshes', async () => {
  let credence = 700;
  let changed: ((event: { type: string; function?: string; args?: { space: string; question: string } }) => void) | undefined;
  window.watane = { call: vi.fn(async name => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [root(credence)] } };
    if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': credence, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.cruxes') return { ok: [] };
    if (name === 'api.worklist') return { ok: [] };
    return { ok: null };
  }), on: vi.fn(handler => { changed = handler; }) };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="bo" question="q1" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-credence-fill')?.getAttribute('style')).toContain('width: 70%'));
  const fill = host.querySelector('.map-credence-fill');
  credence = 300;
  changed?.({ type: 'event', function: 'changed', args: { space: 'bo', question: 'q1' } });
  await vi.waitFor(() => expect(fill?.getAttribute('style')).toContain('width: 30%'));
  expect(host.querySelector('.map-credence-fill')).toBe(fill);
});
