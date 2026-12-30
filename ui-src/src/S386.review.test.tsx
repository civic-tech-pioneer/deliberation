/** Round 1 live demo failure journey, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

it('regress_S386_disabled_proposer_line_links_to_attitudes', async () => {
  const root = { id: 'r', text: 'Should we plant trees?', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
  window.watane = { call: vi.fn(async (name: string) => name === 'api.map' ? { ok: { question: 'q', nodes: [root] } }
    : name === 'api.worklist' ? { ok: [{ kind: 'failure', node: 'q', priority: 0, detail: 'proposer skipped: role_disabled' }] }
    : { ok: [] }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" state="exploring" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-failures li')).not.toBeNull());
  expect(host.querySelector('.map-failures li a')?.getAttribute('href') ?? '').toContain('attitudes.');
});
