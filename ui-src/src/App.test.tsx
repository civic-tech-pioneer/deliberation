/** Page shell acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import App from './App';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('ac1_page_shell lists deliberations and exposes creator controls through C4', async () => {
  const calls: string[] = [];
  window.watane = {
    call: vi.fn(async (name: string) => {
      calls.push(name);
      if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's1', title: 'Should we plant trees?', roots: ['r1'], creator: 'alice', state: 'exploring', budget: { claims: 10, rounds: 2 } }] };
      if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': 700, semantics: 'dfquad-1', settled: false, 'judge-disagrees': false }] };
      return { ok: null };
    }),
    on: vi.fn(),
  };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <App />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Should we plant trees?'));
  expect(host.textContent).toContain('70%');
  expect(host.textContent).toContain('Open a deliberation');
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Inspect and govern') as HTMLButtonElement).click();
  expect(host.textContent).toContain('Pause');
  expect(host.textContent).toContain('Budget');
  expect(calls).toContain('api.list');
  expect(calls).toContain('api.answer');
});
