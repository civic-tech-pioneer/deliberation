/** One-click recorded demo acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Demo from './Demo';

it('F-PAG-6 ac1 opens a typed live question with proposer roles and Jev', async () => {
  const calls: { name: string; args: any }[] = [];
  window.watane = { call: vi.fn(async (name, args) => { calls.push({ name, args }); return { ok: name === 'api.open' ? 'q-live' : undefined }; }), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  const onOpen = vi.fn();
  render(() => <Demo space="own" onOpen={onOpen} />, host);
  (host.querySelector('#demo-question') as HTMLInputElement).value = 'Should we plant trees?';
  (host.querySelector('#demo-question') as HTMLInputElement).dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Explore live') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(onOpen).toHaveBeenCalledWith('demo', 'q-live'));
  expect(calls.slice(0, 2)).toEqual([
    { name: 'api.open', args: { space: 'demo', subject: null, question: 'Should we plant trees?', positions: [] } },
    { name: 'api.govern', args: { space: 'demo', question: 'q-live', budget: { claims: 4, rounds: 1 }, roles: ['proposer', 'proposer-2'], judges: ['jev'], muted: [] } },
  ]);
  expect(host.textContent).toContain('Offline preview');
});

it('regress_S386_live_status_not_waiting_after_budget_end', async () => {
  const handlers: ((e: unknown) => void)[] = [];
  window.watane = { call: vi.fn(async (name: string) => name === 'api.open' ? { ok: 'q-live' }
    : name === 'api.exploration' ? { ok: { state: 'exploring', stopped: 'budget', 'rounds-used': 1, 'claims-used': 2, budget: { claims: 4, rounds: 1 }, now: null, next: null, queue: [], threshold: 0.01 } }
    : name === 'api.list' ? { ok: [{ id: 'q-live', state: 'exploring', budget: { claims: 4, rounds: 1 } }] }
    : { ok: null }), on: vi.fn((_n: string, h: (e: unknown) => void) => { handlers.push(h); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  const field = host.querySelector('#demo-question') as HTMLInputElement;
  field.value = 'Should we plant trees?'; field.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Explore live') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="status"]')?.textContent).toContain('Exploration ends'));
  handlers.forEach(h => h({ name: 'changed', args: { space: 'demo', question: 'q-live' } }));
  await new Promise(resolve => setTimeout(resolve, 1500));
  expect(host.querySelector('[role="status"]')?.textContent).not.toContain('Waiting for the proposers to pick up');
});

it('regress_S386_live_status_follows_run_with_real_worklist_args', async () => {
  window.watane = { call: vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === 'api.worklist' && !('lens' in args)) throw new Error('$.lens: expected record');
    return name === 'api.open' ? { ok: 'q-live' }
      : name === 'api.exploration' ? { ok: { state: 'exploring', stopped: 'budget', 'rounds-used': 1, 'claims-used': 2, budget: { claims: 4, rounds: 1 }, now: null, next: null, queue: [], threshold: 0.01 } }
      : name === 'api.worklist' ? { ok: [] }
      : { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  const field = host.querySelector('#demo-question') as HTMLInputElement;
  field.value = 'Should we plant trees?'; field.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Explore live') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="status"]')?.textContent).toContain('Exploration ended'), { timeout: 3000 });
});

it('F-PAG-6 ac2 shows the Attitudes action when a live open needs a grant', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'not_granted' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  const field = host.querySelector('#demo-question') as HTMLInputElement;
  field.value = 'Should we plant trees?'; field.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Explore live') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="status"]')?.textContent).toContain('Approve Deliberation'));
  expect(host.querySelector('[role="status"] a')?.getAttribute('href')).toContain('space=demo');
});

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('ac1_one_click_replays_through_deliberation_and_opens_live_map', async () => {
  const calls: { name: string; args: unknown }[] = [];
  window.watane = { call: vi.fn(async (name, args) => { calls.push({ name, args }); return { ok: 'q-demo' }; }), on: vi.fn() };
  const onOpen = vi.fn();
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={onOpen} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(onOpen).toHaveBeenCalledWith('demo-preview', 'q-demo'));
  expect(calls).toEqual([{ name: 'api.run-demo', args: { space: 'demo-preview' } }]);
  expect(host.textContent).not.toContain('Claim item ID');
  expect(host.textContent).not.toContain('replay cassette');
});

it('ac2_refusals_name_first_use_grants_and_roles', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'role_disabled' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Enable the demo roles'));
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('Attitudes');
});

it('regress_S309_first_use_not_granted_has_attitudes_action', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'not_granted' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Approve Deliberation for the preview space'));
  expect(host.querySelector('[role="alert"] a')?.getAttribute('href')).toContain('space=demo-preview');
});

it('regress_S309_live_attitudes_are_not_fixed_by_attitudes_link', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'live_attitudes_present' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('already has live attitudes'));
  expect(host.querySelector('[role="alert"] a')).toBeNull();
});
