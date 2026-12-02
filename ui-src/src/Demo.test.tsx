/** Recorded demo acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Demo from './Demo';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('ac1_demo hands replay to Attitudes without writing this space', async () => {
  const calls: string[] = [];
  window.watane = { call: vi.fn(async name => { calls.push(name); return { ok: [] }; }), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="demo" onOpen={() => {}} />, host);
  const link = host.querySelector('a') as HTMLAnchorElement;
  expect(link.textContent).toMatch(/Attitudes.*replay/i);
  expect(link.href).toContain('attitudes.');
  expect(host.textContent).toContain('tests/demo.json');
  expect(host.textContent).toMatch(/recorded provenance/i);
  expect(calls).not.toContain('api.open');
  expect(calls).not.toContain('api.raise-claim');
  expect(calls).not.toContain('api.stance');
});
