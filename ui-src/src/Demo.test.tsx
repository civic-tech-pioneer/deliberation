/** Recorded demo acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Demo from './Demo';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('ac1_demo hands replay to Attitudes and opens a live question without writing', async () => {
  const calls: string[] = [];
  window.watane = { call: vi.fn(async name => { calls.push(name); return { ok: [] }; }), on: vi.fn() };
  const onOpen = vi.fn();
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="demo" onOpen={onOpen} />, host);
  const link = host.querySelector('a') as HTMLAnchorElement;
  expect(link.textContent).toMatch(/Attitudes.*replay/i);
  expect(link.href).toContain('attitudes.');
  expect(host.textContent).toContain('demo/cassette.json');
  expect(host.textContent).toMatch(/recorded provenance/i);
  const input = host.querySelector('input[aria-label="Demo question ID"]') as HTMLInputElement;
  input.value = 'q1'; input.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'View live demo') as HTMLButtonElement).click();
  expect(onOpen).toHaveBeenCalledWith('demo', 'q1');
  expect(calls).toEqual([]);
});

it('starts a seeded question only in a separate demo space', async () => {
  const calls: { name: string; args: unknown }[] = [];
  window.watane = { call: vi.fn(async (name, args) => { calls.push({ name, args }); return { ok: 'q-demo' }; }), on: vi.fn() };
  const onOpen = vi.fn();
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={onOpen} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start demo') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(onOpen).toHaveBeenCalledWith('own-demo', 'q-demo'));
  expect(calls).toEqual([{ name: 'api.open', args: { space: 'own-demo', subject: null, question: 'Should our street plant shade trees?', positions: [] } }]);
});
