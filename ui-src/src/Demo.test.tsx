/** Recorded demo acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Demo from './Demo';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
it('ac1_demo shows recorded map growth and answer change after a draft stance', async () => {
  const calls: { name: string; args: unknown }[] = [];
  window.watane = { call: vi.fn(async (name, args) => {
    calls.push({ name, args });
    if (name === 'api.open') return { ok: 'q1' };
    if (name === 'api.raise-claim') return { ok: 'c1' };
    return { ok: null };
  }), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="demo" onOpen={() => {}} />, host);
  (host.querySelector('button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('50%'));
  expect(host.textContent).toContain('Recorded preview');
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Next recorded step') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('64%'));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Next recorded step') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.textContent).toContain('72%'));
  expect(host.textContent).toContain('draft awaiting confirmation');
  expect(calls.map(call => call.name)).toContain('api.stance');
  expect((calls.find(call => call.name === 'api.stance')?.args as { mode: string }).mode).toBe('draft');
});
