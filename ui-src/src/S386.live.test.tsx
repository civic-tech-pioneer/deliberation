/** Typed demo status through the real App and Map, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import App from './App';
import { witChecked } from './witMock';

it('F-PAG-6 regress_S386_live_map_shows_pickup_off_role_judge_failure_and_budget_end', async () => {
  type ChangedEvent = { type: string; args: { space: string; question: string } };
  const handlers: ((event: ChangedEvent) => void)[] = [];
  let mode: 'pickup' | 'off' | 'judge' | 'budget' = 'pickup';
  const node = { id: 'r', text: 'Should we plant trees?', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
  const row = { id: 'q-live', subject: 's', title: 'Should we plant trees?', roots: ['r'], creator: 'page', state: 'exploring', budget: { claims: 4, rounds: 1 } };
  window.watane = { call: vi.fn(witChecked(async (name: string, args: Record<string, unknown>) => {
    if (name === 'api.identity') return { ok: 'local/deliberation' };
    if (name === 'api.open') return { ok: 'q-live' };
    if (name === 'api.govern') return { ok: null };
    if (name === 'api.governance') return { ok: { budget: row.budget, roles: ['proposer', 'proposer-2'], judges: ['jev'], muted: [] } };
    if (name === 'api.list') return { ok: args.space === 'demo' ? [row] : [] };
    if (name === 'api.map') return { ok: { question: 'q-live', nodes: [node] } };
    if (name === 'api.answer') return { ok: [{ root: 'r', 'per-mille': 500, settled: true, semantics: 'dfquad-1', 'judge-disagrees': false }] };
    if (name === 'api.worklist') return { ok: mode === 'off' ? [{ kind: 'failure', node: 'r', priority: 0, detail: 'proposer skipped: role_disabled' }] : mode === 'judge' ? [{ kind: 'failure', node: 'r', priority: 0, detail: 'judge not available [r]: fake unavailable' }] : [] };
    if (name === 'api.exploration') return { ok: { state: 'exploring', now: null, next: mode === 'budget' ? null : 'r', stopped: mode === 'budget' ? 'budget' : null, queue: [], 'rounds-used': mode === 'budget' ? 1 : 0, 'claims-used': mode === 'budget' ? 2 : 0, budget: { claims: 4, rounds: 1 }, threshold: 0.01 } };
    return { ok: [] };
  })), on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <App />, host);
  try {
    await vi.waitFor(() => expect((host.querySelector('button.primary') as HTMLButtonElement)?.disabled).toBe(false));
    const field = host.querySelector('#demo-question') as HTMLInputElement;
    field.value = 'Should we plant trees?'; field.dispatchEvent(new Event('input', { bubbles: true }));
    (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Explore live') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(host.querySelector('.map-now')?.textContent).toContain('Next:'));
    expect(host.querySelector('[aria-label="Live demo"] [role="status"]')).toBeNull();
    expect(host.querySelector('#govern-claims')).toHaveProperty('value', '4');
    await vi.waitFor(() => expect(host.querySelector('#roles')).toHaveProperty('value', 'proposer\nproposer-2'));
    const changed = () => handlers.forEach(handler => handler({ type: 'changed', args: { space: 'demo', question: 'q-live' } }));
    mode = 'off'; changed();
    await vi.waitFor(() => expect(host.querySelector('.map-failures li')?.textContent).toContain('The proposer was off'));
    expect(host.querySelector('.map-failures li a')?.getAttribute('href')).toContain('space=demo');
    mode = 'judge'; changed();
    await vi.waitFor(() => expect(host.querySelector('.map-failures li')?.textContent).toContain('Judge not available'));
    mode = 'budget'; changed();
    await vi.waitFor(() => expect(host.querySelector('.map-now')?.textContent).toContain('Stopped: budget spent'));
    expect(host.querySelector('[aria-label="Live demo"] [role="status"]')).toBeNull();
    expect(host.querySelector('.live-map')?.textContent).not.toContain('The proposer may be preparing');
  } finally { dispose(); host.remove(); }
});
