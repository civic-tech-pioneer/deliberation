/** One-click recorded demo acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Demo from './Demo';
import { witChecked } from './witMock';

it('F-PAG-6 ac1 opens a typed live question with proposer roles and Jev', async () => {
  const calls: { name: string; args: any }[] = [];
  window.watane = { call: vi.fn(witChecked(async (name, args) => { calls.push({ name, args }); return { ok: name === 'api.open' ? 'q-live' : undefined }; })), on: vi.fn() };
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

it('regress_S386_restored_field_value_is_used_without_an_input_event', async () => {
  const call = vi.fn(async (name: string) => ({ ok: name === 'api.open' ? 'q-live' : null }));
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (host.querySelector('#demo-question') as HTMLInputElement).value = 'Should we plant trees?';
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Explore live') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.open', { space: 'demo', subject: null, question: 'Should we plant trees?', positions: [] }));
});

it('F-PAG-6 ac2 shows the Attitudes action when a live open needs a grant', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'not_granted' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  const field = host.querySelector('#demo-question') as HTMLInputElement;
  field.value = 'Should we plant trees?'; field.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Explore live') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Approve Deliberation'));
  expect(host.querySelector('[role="alert"] a')?.getAttribute('href')).toContain('space=demo');
});

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

it('ac1_200_p3_6_only_current_demo_failure_is_announced', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'state_conflict' })), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  const input = host.querySelector('#demo-question') as HTMLInputElement;
  input.value = 'Trees?'; input.dispatchEvent(new Event('input', { bubbles: true }));
  const button = (label: string) => Array.from(host.querySelectorAll('button')).find(item => item.textContent === label) as HTMLButtonElement;
  button('Explore live').click();
  await vi.waitFor(() => expect(host.querySelectorAll('[role=alert]')).toHaveLength(1));
  button('Start offline preview').click();
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Offline preview"] [role=alert]')).not.toBeNull());
  expect(host.querySelectorAll('[role=alert]')).toHaveLength(1);
  dispose();
});

it('p1_3_live_attempt_clears_previous_preview_failure', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'state_conflict' })), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  const button = (label: string) => Array.from(host.querySelectorAll('button')).find(item => item.textContent === label) as HTMLButtonElement;
  button('Start offline preview').click();
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Offline preview"] [role=alert]')).not.toBeNull());
  const input = host.querySelector('#demo-question') as HTMLInputElement;
  input.value = 'Trees?'; input.dispatchEvent(new Event('input', { bubbles: true }));
  button('Explore live').click();
  await vi.waitFor(() => expect(host.querySelector('[aria-label="Live demo"] [role=alert]')).not.toBeNull());
  expect(host.querySelector('[aria-label="Offline preview"] [role=alert]')).toBeNull();
  expect(host.querySelectorAll('[role=alert]')).toHaveLength(1);
  dispose();
});

it('ac1_196_p2_4_live_conflict_asks_to_retry', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'state_conflict' })), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  const input = host.querySelector('#demo-question') as HTMLInputElement;
  input.value = 'Trees?'; input.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Explore live') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')?.textContent).toMatch(/try again/i));
  dispose();
});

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
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Enable proposer-claim and demo-judge-claim'));
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('Attitudes');
  expect(host.querySelector('[role="alert"] a')?.getAttribute('href')).toContain('space=demo-preview');
});

it('s563_p1_2_role_missing_links_to_preview_space', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'role_missing' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"] a')?.getAttribute('href')).toContain('space=demo-preview'));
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

it('s563_ac1_state_conflict_asks_to_retry_without_attitudes_link', async () => {
  window.watane = { call: vi.fn(async () => ({ err: 'state_conflict' })), on: vi.fn() };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Demo space="own" onOpen={vi.fn()} />, host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('try again'));
  expect(host.querySelector('[role="alert"] a')).toBeNull();
});
