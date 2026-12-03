/** One-click recorded demo acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Demo from './Demo';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('ac1_one_click_replays_through_deliberation_and_opens_live_map', async () => {
  // F-PAG-6: the assertions below pin this behavior.
  const calls: { name: string; args: unknown }[] = [];
  window.watane = { call: vi.fn(async (name, args) => { calls.push({ name, args }); return { ok: 'q-demo' }; }), on: vi.fn() };
  const onOpen = vi.fn();
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={onOpen} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start demo') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(onOpen).toHaveBeenCalledWith('demo', 'q-demo'));
  expect(calls).toEqual([{ name: 'api.run-demo', args: { space: 'demo' } }]);
  expect(host.textContent).not.toContain('Claim item ID');
  expect(host.textContent).not.toContain('replay cassette');
});

it('ac2_refusals_name_first_use_grants_and_roles', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'role_disabled' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start demo') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Enable the demo roles'));
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('Attitudes');
});

it('regress_S309_first_use_not_granted_has_attitudes_action', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'not_granted' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (host.querySelector('button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Approve Deliberation for the demo space'));
  expect(host.querySelector('[role="alert"] a')?.getAttribute('href')).toContain('space=demo');
});

it('regress_S309_live_attitudes_are_not_fixed_by_attitudes_link', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'live_attitudes_present' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (host.querySelector('button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('already has live attitudes'));
  expect(host.querySelector('[role="alert"] a')).toBeNull();
});
