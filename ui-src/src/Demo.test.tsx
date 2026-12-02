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
  const link = Array.from(host.querySelectorAll('a')).find(anchor => anchor.textContent?.includes('Attitudes')) as HTMLAnchorElement;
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
  window.watane = { call: vi.fn(async (name, args) => { calls.push({ name, args }); if (name === 'api.map') return { ok: { nodes: [{ id: 'claim:root' }] } }; if (name === 'api.demo-item') return { ok: 'local/deliberation#deliberation.claim:1' }; return { ok: 'q-demo' }; }), on: vi.fn() };
  const onOpen = vi.fn();
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={onOpen} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start demo') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(onOpen).toHaveBeenCalledWith('demo', 'q-demo'));
  expect(calls[0]).toEqual({ name: 'api.open', args: { space: 'demo', subject: null, question: 'Should our street plant shade trees?', positions: [] } });
  expect(calls.map(call => call.name)).toEqual(['api.open', 'api.map', 'api.demo-item']);
  expect(host.textContent).toContain('local/deliberation#deliberation.claim:1');
});

it('ac2_demo_refusal_is_a_sentence', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'not_granted' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start demo') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Approve Deliberation'));
  expect(host.querySelector('[role="alert"]')?.textContent).not.toContain('not_granted');
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('for the demo space');
});

it('ac3_demo_failure_retains_start_context', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'invalid_subject_id' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start demo') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toBe('The demo could not start: Enter a valid approved subject ID.'));
});
