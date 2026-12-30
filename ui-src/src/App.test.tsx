/** Page shell acceptance, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import App from './App';

afterEach(() => { document.body.innerHTML = ''; history.replaceState(null, '', '/'); vi.restoreAllMocks(); });
const renderApp = (host: HTMLElement) => {
  const call = window.watane.call;
  window.watane.call = vi.fn((name: string, args: unknown) => name === 'api.identity'
    ? Promise.resolve({ ok: 'local/deliberation' }) : call(name, args));
  return render(() => <App />, host);
};

it('S651 ac1 reads its installed name from C4 and refuses a missing name', async () => {
  const calls = vi.fn(async (name: string) => name === 'api.identity' ? { err: 'self_identity:unavailable' } : { ok: [] });
  window.watane = { call: calls, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <App />, host);
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')?.textContent).toContain('installed identity'));
  expect(calls).toHaveBeenCalledWith('api.identity', {});
  expect(host.querySelector('.live-map')).toBeNull();
});

it.each([[], '', '   ', null])('S651 r0b rejects invalid identity %s before mounting the map', async identity => {
  const row = { id: 'q', subject: 's', title: 'Shade trees', roots: ['r'], creator: 'page', state: 'exploring', budget: { claims: 4, rounds: 1 } };
  const call = vi.fn(async (name: string) => name === 'api.identity' ? { ok: identity } : name === 'api.list' ? { ok: [row] } : { ok: [] });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <App />, host);
  await vi.waitFor(() => expect(host.querySelector('button.secondary')).not.toBeNull());
  (host.querySelector('button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')?.textContent).toContain('Invalid installed identity.'));
  expect(host.querySelector('.live-map')).toBeNull();
  expect(call.mock.calls.some(([name]) => name === 'api.map')).toBe(false);
  dispose();
});

it('regress_S570_govern_shows_question_lists_after_switch', async () => {
  const rows = ['Bikes', 'Library'].map((title, index) => ({ id: `q${index + 1}`, subject: `s${index + 1}`, title, roots: [], creator: 'page', state: 'exploring', budget: { claims: 60, rounds: 1 } }));
  window.watane = { call: vi.fn(async (name: string) => name === 'api.list' ? { ok: rows } : { ok: [] }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelectorAll('button.secondary')).toHaveLength(2));
  (host.querySelectorAll('button.secondary')[0] as HTMLButtonElement).click();
  (host.querySelectorAll('button.secondary')[1] as HTMLButtonElement).click();
  const govern = host.querySelector('section[aria-labelledby=govern-title]') as HTMLElement;
  const shown = (id: string) => `${(govern.querySelector(`#${id}`) as HTMLTextAreaElement).value} ${govern.textContent}`;
  expect(shown('roles')).toMatch(/proposer/);
  expect(shown('judges')).toMatch(/jev/i);
  dispose();
});
it('regress_S586_changed_event_keeps_edited_box_enabled', async () => {
  const saved = { budget: { claims: 7, rounds: 2 }, roles: ['proposer'], judges: ['jev'], muted: [] };
  let pending = false;
  history.replaceState(null, '', '/?space=default&question=q1');
  const handlers: ((event: { type: string }) => void)[] = [];
  const call = vi.fn(async (name: string) => name === 'api.list' ? { ok: [{ id: 'q1', subject: 's-q1', title: 'Oaks', roots: [], creator: 'page', state: 'exploring', budget: saved.budget }] } : name === 'api.governance' ? (pending ? new Promise(() => {}) : { ok: saved }) : { ok: [] });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('#govern-claims') as HTMLInputElement).value).toBe('7'));
  const box = host.querySelector('#govern-claims') as HTMLInputElement;
  box.value = '9'; box.dispatchEvent(new Event('input', { bubbles: true }));
  pending = true;
  const reads = call.mock.calls.filter(([name]) => name === 'api.governance').length;
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.governance').length).toBeGreaterThan(reads));
  expect(box.matches(':disabled')).toBe(false);
  expect((host.querySelector('#muted') as HTMLTextAreaElement).matches(':disabled')).toBe(false);
  dispose();
});

it('regress_S586_save_keeps_other_tab_rounds', async () => {
  let saved = { budget: { claims: 7, rounds: 2 }, roles: ['proposer'], judges: ['jev'], muted: [] as string[] };
  history.replaceState(null, '', '/?space=default&question=q1');
  const handlers: ((event: { type: string }) => void)[] = [];
  const call = vi.fn(async (name: string) => name === 'api.list' ? { ok: [{ id: 'q1', subject: 's-q1', title: 'Oaks', roots: [], creator: 'page', state: 'exploring', budget: saved.budget }] } : name === 'api.governance' ? { ok: saved } : { ok: [] });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  const save = () => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Save governance') as HTMLButtonElement;
  await vi.waitFor(() => expect((host.querySelector('#govern-rounds') as HTMLInputElement).value).toBe('2'));
  const claims = host.querySelector('#govern-claims') as HTMLInputElement;
  claims.value = '20'; claims.dispatchEvent(new Event('input', { bubbles: true }));
  saved = { ...saved, budget: { claims: 7, rounds: 4 } };
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(host.textContent).toContain('Saved governance changed while you were editing'));
  await vi.waitFor(() => expect(save().disabled).toBe(false));
  save().click();
  await new Promise(resolve => setTimeout(resolve, 50));
  // @ts-expect-error The review's one-argument mock also records the Save call's payload.
  const writes = call.mock.calls.filter(([name]) => name === 'api.govern').map(([, args]) => (args as { budget: { rounds: number } }).budget);
  expect(writes.filter(budget => budget.rounds === 2)).toEqual([]);
  dispose();
});

it('regress_S586_failed_reread_save_keeps_other_tab_budget', async () => {
  let saved = { budget: { claims: 7, rounds: 2 }, roles: ['proposer'], judges: ['jev'], muted: [] as string[] };
  let failRead = false;
  const handlers: ((event: { type: string }) => void)[] = [];
  history.replaceState(null, '', '/?space=default&question=q1');
  const call = vi.fn(async (name: string, args?: { budget?: { claims: number; rounds: number } | null }) => {
    if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's1', title: 'Oaks', roots: [], creator: 'page', state: 'exploring', budget: saved.budget }] };
    if (name === 'api.governance') return failRead ? { err: 'too many page calls' } : { ok: saved };
    if (name === 'api.govern' && args?.budget) saved = { ...saved, budget: args.budget };
    return { ok: null };
  });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  const save = () => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Save governance') as HTMLButtonElement;
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement).value).toBe('proposer'));
  (host.querySelector('#roles') as HTMLTextAreaElement).value = 'sorter';
  (host.querySelector('#roles') as HTMLTextAreaElement).dispatchEvent(new Event('input', { bubbles: true }));
  saved = { ...saved, budget: { claims: 9, rounds: 4 } };
  failRead = true;
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(host.textContent).toContain('Could not load saved governance'));
  save().click();
  await vi.waitFor(() => expect(call.mock.calls.some(([name]) => name === 'api.govern')).toBe(true));
  // F-DEL-3, F-PAG-3: an untouched budget is omitted even after a failed reread.
  expect(call).toHaveBeenCalledWith('api.govern', expect.objectContaining({ budget: null, roles: ['sorter'] }));
  expect(saved.budget).toEqual({ claims: 9, rounds: 4 });
  dispose();
});

it('regress_S586_save_waits_for_changed_reread', async () => {
  const saved = { budget: { claims: 7, rounds: 2 }, roles: ['proposer'], judges: ['jev'], muted: [] };
  let release: ((value: { ok: typeof saved }) => void) | undefined;
  let reads = 0;
  const handlers: ((event: { type: string }) => void)[] = [];
  history.replaceState(null, '', '/?space=default&question=q1');
  const call = vi.fn(async (name: string) => {
    if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's1', title: 'Oaks', roots: [], creator: 'page', state: 'exploring', budget: saved.budget }] };
    if (name === 'api.governance') { reads++; return reads === 1 ? { ok: saved } : new Promise<{ ok: typeof saved }>(resolve => { release = resolve; }); }
    return { ok: null };
  });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  const save = () => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Save governance') as HTMLButtonElement;
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement).value).toBe('proposer'));
  (host.querySelector('#roles') as HTMLTextAreaElement).value = 'sorter';
  (host.querySelector('#roles') as HTMLTextAreaElement).dispatchEvent(new Event('input', { bubbles: true }));
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(reads).toBe(2));
  // F-PAG-3: Save waits for the selected question's governance read.
  expect(save().disabled).toBe(true);
  save().click();
  expect(call.mock.calls.some(([name]) => name === 'api.govern')).toBe(false);
  release?.({ ok: saved });
  await vi.waitFor(() => expect(save().disabled).toBe(false));
  dispose();
});

it('regress_S589_first_successful_read_after_failure_is_not_an_outside_change', async () => {
  const saved = { budget: { claims: 7, rounds: 2 }, roles: ['proposer'], judges: ['jev'], muted: [] };
  let first = true;
  const handlers: ((event: { type: string }) => void)[] = [];
  history.replaceState(null, '', '/?space=default&question=q1');
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's1', title: 'Oaks', roots: [], creator: 'page', state: 'exploring', budget: saved.budget }] };
    if (name === 'api.governance') { if (first) { first = false; return { err: 'too many page calls' }; } return { ok: saved }; }
    return { ok: null };
  }), on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.textContent).toContain('Could not load saved governance'));
  const roles = host.querySelector('#roles') as HTMLTextAreaElement;
  roles.value = 'sorter'; roles.dispatchEvent(new Event('input', { bubbles: true }));
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect((host.querySelector('#judges') as HTMLTextAreaElement).value).toBe('jev'));
  expect(host.textContent).not.toContain('Saved governance changed while you were editing');
  expect(roles.value).toBe('sorter');
  dispose();
});

it('regress_S586_failed_reread_keeps_save_usable', async () => {
  const saved = { budget: { claims: 60, rounds: 1 }, roles: ['proposer'], judges: ['jev'], muted: [] };
  let limited = false;
  history.replaceState(null, '', '/?space=default&question=q1');
  const handlers: ((event: { type: string }) => void)[] = [];
  const call = vi.fn(async (name: string) => {
    if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's-q1', title: 'Oaks', roots: [], creator: 'page', state: 'exploring', budget: saved.budget }] };
    if (name === 'api.governance') { if (limited) throw Object.assign(new Error('too many page calls'), { name: 'WataneError' }); return { ok: saved }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  const save = () => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Save governance') as HTMLButtonElement;
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement).value).toBe('proposer'));
  await vi.waitFor(() => expect(save().disabled).toBe(false));
  limited = true;
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(host.textContent).toContain('Too many page calls at once'));
  limited = false;
  await vi.waitFor(() => expect(save().disabled).toBe(false), { timeout: 3000 });
  dispose();
});

it('f_pag_3_ac2_cleared_edit_keeps_lists_until_explicit_clear_is_visible', async () => {
  const rows = [{ id: 'q1', subject: 's1', title: 'Library', roots: [], creator: 'page', state: 'exploring', budget: { claims: 60, rounds: 1 } }];
  const call = vi.fn(async (name: string) => name === 'api.list' ? { ok: rows } : { ok: [] });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('button.secondary')).not.toBeNull());
  (host.querySelector('button.secondary') as HTMLButtonElement).click();
  const judges = host.querySelector('#judges') as HTMLTextAreaElement;
  for (const value of ['caller:bob', '']) { judges.value = value; judges.dispatchEvent(new Event('input', { bubbles: true })); }
  const save = () => (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect((Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).disabled).toBe(false));
  save();
  await vi.waitFor(() => expect(call.mock.calls.some(([name]) => name === 'api.govern')).toBe(true));
  expect(call).toHaveBeenLastCalledWith('api.govern', expect.objectContaining({ judges: null }));
  await vi.waitFor(() => expect(Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance')?.disabled).toBe(false));
  const clear = host.querySelector('#clear-judges') as HTMLInputElement;
  clear.click();
  expect(host.textContent).toContain('Save will remove all judges');
  save();
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.govern')).toHaveLength(2));
  expect(call).toHaveBeenLastCalledWith('api.govern', expect.objectContaining({ judges: [] }));
  dispose();
});

it('f_pag_3_p1_1_edited_list_survives_refresh_and_reselect_of_same_question', async () => {
  const rows = [{ id: 'q1', subject: 's1', title: 'Library', roots: [], creator: 'page', state: 'exploring', budget: { claims: 60, rounds: 1 } }];
  const handlers: ((event: { type: string }) => void)[] = [];
  const call = vi.fn(async (name: string) => name === 'api.list' ? { ok: rows } : { ok: [] });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('button.secondary')).not.toBeNull());
  (host.querySelector('button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement).disabled).toBe(false));
  const roles = host.querySelector('#roles') as HTMLTextAreaElement;
  roles.value = 'sorter'; roles.dispatchEvent(new Event('input', { bubbles: true }));
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.list').length).toBeGreaterThan(1));
  (host.querySelector('button.secondary') as HTMLButtonElement).click();
  expect((host.querySelector('#roles') as HTMLTextAreaElement).value).toBe('sorter');
  await vi.waitFor(() => expect((Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).disabled).toBe(false));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.govern', expect.objectContaining({ question: 'q1', roles: ['sorter'], judges: null, muted: null })));
  dispose();
});

it('ac1_ac2_199_govern_switch_drops_previous_lists_and_preserves_untouched_lists', async () => {
  const rows = ['Bikes', 'Library'].map((title, index) => ({ id: `q${index + 1}`, subject: `s${index + 1}`, title, roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }));
  const call = vi.fn(async (name: string) => name === 'api.list' ? { ok: rows } : { ok: [] });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelectorAll('button.secondary')).toHaveLength(2));
  const select = (index: number) => (Array.from(host.querySelectorAll('button')).filter(button => button.textContent === 'Inspect and govern')[index] as HTMLButtonElement).click();
  const edit = (id: string, value: string) => {
    const field = host.querySelector(`#${id}`) as HTMLTextAreaElement;
    field.value = value; field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  select(0);
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement).disabled).toBe(false));
  edit('roles', 'sorter'); edit('judges', 'caller:bike-judge'); edit('muted', 'agent:bikes-only');
  select(1);
  for (const id of ['roles', 'judges', 'muted']) expect((host.querySelector(`#${id}`) as HTMLTextAreaElement).value).toBe('');
  await vi.waitFor(() => expect((Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).disabled).toBe(false));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call.mock.calls.some(([name]) => name === 'api.govern')).toBe(true));
  expect(call).toHaveBeenCalledWith('api.govern', expect.objectContaining({ question: 'q2', roles: null, judges: null, muted: null }));
  dispose();
});

it.each([
  ['state_conflict', /^The space changed while your question was opening; try again\.$/, false],
  ['not_granted', /Approve Deliberation/, true],
])('ac1_ac2_196_p2_4_open_%s_gives_a_useful_action', async (code, wording, needsLink) => {
  history.replaceState(null, '', '?space=pool');
  window.watane = { call: vi.fn(async (name: string) => name === 'api.list' ? { ok: [] } : name === 'api.open' ? { err: code } : { ok: [] }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const input = host.querySelector('#question') as HTMLInputElement;
  input.value = 'Trees?'; input.dispatchEvent(new Event('input', { bubbles: true }));
  host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')?.textContent).toMatch(wording));
  const expectedHref = `${window.location.protocol}//attitudes.${window.location.host}/?space=pool`;
  expect(host.querySelector('[role=alert] a')?.getAttribute('href') ?? null).toBe(needsLink ? expectedHref : null);
  dispose();
});

it('p1_4_list_grant_refusal_links_to_attitudes', async () => {
  history.replaceState(null, '', '?space=pool');
  window.watane = { call: vi.fn(async () => ({ err: 'not_granted' })), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('[role=alert] a')?.getAttribute('href')).toBe(`${window.location.protocol}//attitudes.${window.location.host}/?space=pool`));
  dispose();
});

it.each(['role_disabled', 'role_missing'])('p1_4_govern_%s_links_to_attitudes', async code => {
  history.replaceState(null, '', '?space=pool');
  const call = vi.fn(async (name: string) => {
    if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's1', title: 'Trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] };
    if (name === 'api.govern') return { err: code };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('button.secondary')).not.toBeNull());
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Inspect and govern') as HTMLButtonElement).click();
  await vi.waitFor(() => expect((Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).disabled).toBe(false));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')?.textContent).toContain('Enable this role in Attitudes, then try again.'));
  await vi.waitFor(() => expect(host.querySelector('[role=alert] a')?.getAttribute('href')).toBe(`${window.location.protocol}//attitudes.${window.location.host}/?space=pool`));
  dispose();
});

it('F-PAG-5 ac1 keeps the demo map in the URL for Back from Attitudes', async () => {
  window.watane = { call: vi.fn(async (name: string, args: { space?: string }) => {
    if (name === 'api.run-demo') return { ok: 'q-demo' };
    if (name === 'api.list') return { ok: args.space === 'demo-preview' ? [{ id: 'q-demo', subject: 's', title: 'Shade trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] : [] };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  (Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.live-map')).not.toBeNull());
  const url = new URL(window.location.href);
  expect([url.searchParams.get('space'), url.searchParams.get('question')]).toEqual(['demo-preview', 'q-demo']);
});

it('regress_S586_preview_from_other_space_selects_its_question_after_changed_burst', async () => {
  let releaseDefault: (() => void) | undefined;
  const defaultReady = new Promise<void>(resolve => { releaseDefault = resolve; });
  const handlers: ((event: { type: string }) => void)[] = [];
  window.watane = { call: vi.fn(async (name: string, args: { space?: string }) => {
    if (name === 'api.run-demo') return { ok: 'q-demo' };
    if (name === 'api.list') {
      if (args.space === 'default') { await defaultReady; return { ok: [] }; }
      return { ok: [{ id: 'q-demo', subject: 's', title: 'Shade trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 60, rounds: 1 } }] };
    }
    return { ok: [] };
  }), on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('#space')).not.toBeNull());
  handlers.forEach(handler => { handler({ type: 'changed' }); handler({ type: 'changed' }); });
  releaseDefault?.();
  await vi.waitFor(() => expect(new URL(window.location.href).searchParams.get('question')).toBe('q-demo'));
  expect(new URL(window.location.href).searchParams.get('space')).toBe('demo-preview');
  dispose();
});

it('F-PAG-5 ac1 removes a stale question from the URL when refresh deselects it', async () => {
  history.replaceState(null, '', '?space=demo&question=q-demo');
  let listed = true;
  const handlers: ((event: { type: string }) => void)[] = [];
  window.watane = { call: vi.fn(async (name: string) => name === 'api.list' ? { ok: listed ? [{ id: 'q-demo', subject: 's', title: 'Shade trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] : [] } : { ok: [] }), on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('.live-map')).not.toBeNull());
  listed = false; handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(host.querySelector('.live-map')).toBeNull());
  expect(new URL(window.location.href).searchParams.get('question')).toBeNull();
});

it('F-PAG-5 ac1 restores the selected map from its URL after Attitudes Back', async () => {
  const before = window.location.href;
  history.replaceState(null, '', '?space=journey&question=q1');
  window.watane = { call: vi.fn(async (name: string) => name === 'api.list'
    ? { ok: [{ id: 'q1', subject: 's1', title: 'Trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] }
    : { ok: [] }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('.live-map')).not.toBeNull());
  expect(window.watane.call).toHaveBeenCalledWith('api.list', { space: 'journey' });
  expect(host.querySelector('#space')).toHaveProperty('value', 'journey');
  dispose(); history.replaceState(null, '', before);
});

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
  renderApp(host);
  await vi.waitFor(() => expect(host.textContent).toContain('Should we plant trees?'));
  expect(host.textContent).toContain('70%');
  expect(host.textContent).toContain('Open a deliberation');
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Inspect and govern') as HTMLButtonElement).click();
  expect(host.textContent).toContain('Pause');
  expect(host.textContent).toContain('Budget');
  expect(host.textContent).toContain('10 claims, 2 rounds');
  expect(calls).toContain('api.list');
  expect(calls).toContain('api.answer');
});

it('regress_S269_list_refreshes_on_real_and_reconnect_events_for_its_space', async () => {
  let count = 1;
  let handler: ((event: unknown) => void) | undefined;
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.list') return { ok: Array.from({ length: count }, (_, n) => ({ id: `q${n}`, subject: `s${n}`, title: `Question ${n}`, roots: [`r${n}`], creator: 'page', state: 'exploring', budget: { claims: 60, rounds: 1 } })) };
    if (name === 'api.answer') return { ok: [] };
    return { ok: null };
  }), on: vi.fn((h: (event: unknown) => void) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect(host.textContent).toContain('Question 0'));
  count = 2;
  handler?.({ type: 'event', function: 'changed', args: { space: 'default', question: 'q1' } });
  await vi.waitFor(() => expect(host.textContent).toContain('Question 1'));
  count = 3;
  handler?.({ type: 'changed' });
  await vi.waitFor(() => expect(host.textContent).toContain('Question 2'));
});

it('regress_S286_main_page_refusals_read_as_sentences', async () => {
  for (const code of ['not_granted', 'invalid_subject_id', 'unsupported_role:sorter', 'invalid_transition:exploring:exploring']) {
    window.watane = { call: vi.fn(async (name: string) => {
      if (name === 'api.list') return { ok: [] };
      if (name === 'api.open') return { err: code };
      return { ok: null };
    }), on: vi.fn() } as never;
    const host = document.createElement('div'); document.body.append(host);
    const dispose = renderApp(host);
    const input = host.querySelector('#question') as HTMLInputElement;
    input.value = 'Should we plant trees?'; input.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
    (host.querySelector('form') as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(host.querySelector('[role=alert]')).not.toBeNull());
    const message = host.querySelector('[role=alert]')?.textContent ?? '';
    expect(message, code).not.toContain('Error:');
    expect(message, code).not.toContain('_');
    expect(message, code).toMatch(/[.!]$/);
    dispose(); host.remove();
  }
});

it('ac4_commas_stay_inside_positions', async () => {
  const call = vi.fn(async (name: string) => name === 'api.list' || name === 'api.answer' ? { ok: [] } : { ok: 'q1' });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'Should we keep it closed?'; question.dispatchEvent(new Event('input', { bubbles: true }));
  const positions = host.querySelector('#positions') as HTMLTextAreaElement;
  positions.value = 'No, keep it closed\nYes'; positions.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.open', expect.objectContaining({ positions: ['No, keep it closed', 'Yes'] })));
});

it('F-DEL-6 F-PAG-2 ac1 opens readings through C4', async () => {
  const call = vi.fn(async (name: string) => name === 'api.list' || name === 'api.answer' ? { ok: [] } : { ok: 'q1' });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'What does access mean?'; question.dispatchEvent(new Event('input', { bubbles: true }));
  const readings = host.querySelector('#readings') as HTMLTextAreaElement;
  readings.value = 'Access to a building\nAccess to services'; readings.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.open-readings', expect.objectContaining({ readings: ['Access to a building', 'Access to services'] })));
});

it('F-DEL-6 ac2 refuses positions alongside readings before C4', async () => {
  const call = vi.fn(async (name: string) => name === 'api.list' || name === 'api.answer' ? { ok: [] } : { ok: 'q1' });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  for (const [selector, value] of [['#question', 'Meaning?'], ['#positions', 'Yes'], ['#readings', 'One\nTwo']]) {
    const field = host.querySelector(selector) as HTMLInputElement;
    field.value = value; field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  expect(host.querySelector('[role=alert]')?.textContent).toContain('positions or readings');
  expect(call.mock.calls.some(args => args[0] === 'api.open-readings')).toBe(false);
});

it('F-DEL-6 P1.3 refuses four readings and accepts one', async () => {
  const call = vi.fn(async (name: string) => name === 'api.list' || name === 'api.answer' ? { ok: [] } : { ok: 'q1' });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'Meaning?'; question.dispatchEvent(new Event('input', { bubbles: true }));
  const readings = host.querySelector('#readings') as HTMLTextAreaElement;
  readings.value = 'One\nTwo\nThree\nFour'; readings.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  expect(host.querySelector('[role=alert]')?.textContent).toContain('at most three readings');
  expect(call.mock.calls.some(args => args[0] === 'api.open-readings')).toBe(false);
  readings.value = 'One'; readings.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.open-readings', expect.objectContaining({ readings: ['One'] })));
});

it('F-DEL-6 S417 #139 P2.1 accepts three readings, the upper bound', async () => {
  const call = vi.fn(async (name: string) => name === 'api.list' || name === 'api.answer' ? { ok: [] } : { ok: 'q1' });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'Meaning?'; question.dispatchEvent(new Event('input', { bubbles: true }));
  const readings = host.querySelector('#readings') as HTMLTextAreaElement;
  readings.value = 'One\nTwo\nThree'; readings.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.open-readings', expect.objectContaining({ readings: ['One', 'Two', 'Three'] })));
  expect(host.querySelector('[role=alert]')).toBeNull();
});

it('F-PAG-2 P1.3 labels each reading answer in the opened map', async () => {
  let opened = false;
  const call = vi.fn(async (name: string) => {
    if (name === 'api.identity') return { ok: 'local/deliberation' };
    if (name === 'api.open-readings') { opened = true; return { ok: 'q-readings' }; }
    if (name === 'api.list') return { ok: opened ? [{ id: 'q-readings', subject: 's', title: 'Meaning?', roots: ['r1', 'r2'], creator: 'page', state: 'exploring', budget: { claims: 60, rounds: 1 } }] : [] };
    if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': 600, semantics: 'dfquad-1', settled: false, 'judge-disagrees': false }, { root: 'r2', 'per-mille': 300, semantics: 'dfquad-1', settled: false, 'judge-disagrees': false }] };
    if (name === 'api.map') return { ok: { question: 'q-readings', nodes: [{ id: 'r1', text: 'Access to a building', kind: 'claim', polarity: null, source: null, target: null, credence: 600, settled: false, raised: true }, { id: 'r2', text: 'Access to services', kind: 'claim', polarity: null, source: null, target: null, credence: 300, settled: false, raised: true }] } };
    if (['api.cruxes', 'api.worklist', 'api.research'].includes(name)) return { ok: [] };
    return { ok: null };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'Meaning?'; question.dispatchEvent(new Event('input', { bubbles: true }));
  const readings = host.querySelector('#readings') as HTMLTextAreaElement;
  readings.value = 'Access to a building\nAccess to services'; readings.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(host.querySelector('.map-answers')?.textContent).toContain('Access to a building'));
  const cards = Array.from(host.querySelectorAll('.map-answers article')).map(card => card.textContent ?? '');
  expect(cards).toEqual(expect.arrayContaining([expect.stringMatching(/Access to a building.*60.0%/), expect.stringMatching(/Access to services.*30.0%/)]));
});

it('ac2_rejects_out_of_range_govern_budget_before_rpc', async () => {
  const call = vi.fn(async (name: string) => name === 'api.list' || name === 'api.answer' ? { ok: name === 'api.list' ? [{ id: 'q1', subject: 's1', title: 'Trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] : [] } : { ok: null });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect(host.textContent).toContain('Trees?'));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Inspect and govern') as HTMLButtonElement).click();
  const claims = host.querySelector('#govern-claims') as HTMLInputElement;
  await vi.waitFor(() => expect(claims.disabled).toBe(false));
  claims.value = '4294967296'; claims.dispatchEvent(new Event('input', { bubbles: true }));
  await vi.waitFor(() => expect((Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).disabled).toBe(false));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).click();
  expect(host.querySelector('[role=alert]')?.textContent).toBe('Choose a valid claim and round budget.');
  expect(call.mock.calls.some(args => args[0] === 'api.govern')).toBe(false);
});

it('ac2_rejects_out_of_range_open_budget_before_rpc', async () => {
  const call = vi.fn(async (name: string) => name === 'api.list' || name === 'api.answer' ? { ok: [] } : { ok: 'q1' });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'Should we plant trees?'; question.dispatchEvent(new Event('input', { bubbles: true }));
  const claims = host.querySelector('#claims') as HTMLInputElement;
  claims.value = '100000000000'; claims.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  expect(host.querySelector('[role=alert]')?.textContent).toBe('Choose a valid claim and round budget.');
  expect(call.mock.calls.some(args => args[0] === 'api.open')).toBe(false);
});

it('s296_ac2_one_round_uses_singular_governance_label', async () => {
  window.watane = { call: vi.fn(async (name: string) => name === 'api.list' ? { ok: [{ id: 'q1', subject: 's1', title: 'Trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] } : { ok: [] }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect(host.textContent).toContain('Trees?'));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Inspect and govern') as HTMLButtonElement).click();
  expect(host.textContent).toContain('10 claims, 1 round');
  expect(host.textContent).not.toContain('1 rounds');
});

it('s300_ac2_creator_label_and_open_error_clear_on_edit', async () => {
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's1', title: 'Trees?', roots: [], creator: 'agent:preview', state: 'exploring', budget: { claims: 10, rounds: 1 } }] };
    if (name === 'api.answer') return { ok: [] };
    if (name === 'api.open') return { err: 'invalid_kind' };
    return { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect(host.textContent).toContain('agent (preview)'));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'Trees'; question.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('form') as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')).not.toBeNull());
  question.value = 'Better trees'; question.dispatchEvent(new Event('input', { bubbles: true }));
  expect(host.querySelector('[role=alert]')).toBeNull();
});

it('regress_S303_positions_and_budget_edits_clear_open_error', async () => {
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.list' || name === 'api.answer') return { ok: [] };
    if (name === 'api.open') return { err: 'invalid_kind' };
    return { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'Trees?'; question.dispatchEvent(new Event('input', { bubbles: true }));
  for (const selector of ['#positions', '#claims', '#rounds']) {
    (host.querySelector('form') as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(host.querySelector('[role=alert]')).not.toBeNull());
    const field = host.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
    field.value = selector === '#positions' ? 'Yes' : '2';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    expect(host.querySelector('[role=alert]')).toBeNull();
  }
});

it('regress_S303_subject_id_is_in_disclosure', async () => {
  window.watane = { call: vi.fn(async (name: string) => name === 'api.list' ? { ok: [{ id: 'q1', subject: 's1', title: 'Trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] } : { ok: [] }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('details summary')?.textContent).toBe('Question subject ID'));
  expect(host.querySelector('details .kit-subject')?.textContent).toContain('s1');
});

it('s300_ac2_creator_page_and_navigation_clear_stale_open_error', async () => {
  const call = vi.fn(async (name: string) => {
    if (name === 'api.list') return { ok: [{ id: 'q1', subject: 's1', title: 'Trees?', roots: [], creator: 'page', state: 'exploring', budget: { claims: 10, rounds: 1 } }] };
    if (name === 'api.answer') return { ok: [] };
    if (name === 'api.map') return { ok: { question: 'q1', nodes: [] } };
    if (name === 'api.cruxes' || name === 'api.worklist') return { ok: [] };
    if (name === 'api.open') return { err: 'invalid_kind' };
    return { ok: null };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  renderApp(host);
  await vi.waitFor(() => expect(host.textContent).toContain('Creator: you'));
  const question = host.querySelector('#question') as HTMLInputElement;
  question.value = 'Trees'; question.dispatchEvent(new Event('input', { bubbles: true }));
  const submit = async () => {
    (host.querySelector('form') as HTMLFormElement).requestSubmit();
    await vi.waitFor(() => expect(host.querySelector('[role=alert]')).not.toBeNull());
  };
  await submit();
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Inspect and govern') as HTMLButtonElement).click();
  expect(host.querySelector('[role=alert]')).toBeNull();
  await submit();
  const space = host.querySelector('#space') as HTMLInputElement;
  space.value = 'another'; space.dispatchEvent(new Event('input', { bubbles: true }));
  expect(host.querySelector('[role=alert]')).toBeNull();
  space.value = 'default'; space.dispatchEvent(new Event('input', { bubbles: true }));
  await submit();
  const subject = host.querySelector('#subject') as HTMLInputElement;
  subject.value = 's2'; subject.dispatchEvent(new Event('input', { bubbles: true }));
  expect(host.querySelector('[role=alert]')).toBeNull();
  await submit();
  const known = host.querySelector('#known-subject') as HTMLSelectElement;
  known.value = 's1'; known.dispatchEvent(new Event('change', { bubbles: true }));
  expect(host.querySelector('[role=alert]')).toBeNull();
});

it('s586_f_pag_3_selected_question_shows_saved_governance_and_saves_it', async () => {
  const rows = [
    { id: 'q1', subject: 's1', title: 'First?', roots: [], creator: 'page', state: 'paused', budget: { claims: 10, rounds: 2 } },
    { id: 'q2', subject: 's2', title: 'Second?', roots: [], creator: 'page', state: 'paused', budget: { claims: 7, rounds: 3 } },
  ];
  const saved = new Map([
    ['q1', { budget: rows[0].budget, roles: ['proposer'], judges: ['jev'], muted: [] }],
    ['q2', { budget: rows[1].budget, roles: ['sorter'], judges: ['caller:bob'], muted: ['agent:noise'] }],
  ]);
  const call = vi.fn(async (name: string, args: { question?: string }) => name === 'api.list' ? { ok: rows } : name === 'api.governance' ? { ok: saved.get(args.question ?? '') } : { ok: [] });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelectorAll('button.secondary')).toHaveLength(2));
  (host.querySelectorAll('button.secondary')[1] as HTMLButtonElement).click();
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement).value).toBe('sorter'));
  expect((host.querySelector('#govern-claims') as HTMLInputElement).value).toBe('7');
  expect((host.querySelector('#govern-rounds') as HTMLInputElement).value).toBe('3');
  expect((host.querySelector('#judges') as HTMLTextAreaElement).value).toBe('caller:bob');
  expect((host.querySelector('#muted') as HTMLTextAreaElement).value).toBe('agent:noise');
  expect((host.querySelector('#claims') as HTMLInputElement).value).toBe('60');
  expect((host.querySelector('#rounds') as HTMLInputElement).value).toBe('1');
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.govern', expect.objectContaining({ question: 'q2', budget: null, roles: null, judges: null, muted: null })));
  dispose();
});

it('s586_f_pag_3_deep_link_loads_governance_and_ignores_previous_question_read', async () => {
  history.replaceState(null, '', '?space=pool&question=q2');
  const rows = ['q1', 'q2'].map(id => ({ id, subject: `s-${id}`, title: id, roots: [], creator: 'page', state: 'paused', budget: { claims: 10, rounds: 2 } }));
  let releaseFirst: ((value: { ok: unknown }) => void) | undefined;
  const call = vi.fn(async (name: string, args: { question?: string }) => {
    if (name === 'api.list') return { ok: rows };
    if (name === 'api.governance' && args.question === 'q2') return { ok: { budget: { claims: 8, rounds: 4 }, roles: ['sorter'], judges: ['jev'], muted: [] } };
    if (name === 'api.governance') return await new Promise<{ ok: unknown }>(resolve => { releaseFirst = resolve; });
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement)?.value).toBe('sorter'));
  expect((host.querySelector('#govern-claims') as HTMLInputElement).value).toBe('8');
  (host.querySelectorAll('button.secondary')[0] as HTMLButtonElement).click();
  await vi.waitFor(() => expect(releaseFirst).toBeTypeOf('function'));
  (host.querySelectorAll('button.secondary')[1] as HTMLButtonElement).click();
  releaseFirst!({ ok: { budget: { claims: 99, rounds: 9 }, roles: ['proposer'], judges: [], muted: [] } });
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement).value).toBe('sorter'));
  expect((host.querySelector('#govern-claims') as HTMLInputElement).value).toBe('8');
  dispose();
});

it.each(['roles', 'judges', 'muted'])('s586_f_pag_3_clear_%s_is_visible_and_sends_empty_list', async field => {
  const row = { id: 'q1', subject: 's1', title: 'First?', roots: [], creator: 'page', state: 'paused', budget: { claims: 10, rounds: 2 } };
  const call = vi.fn(async (name: string) => name === 'api.list' ? { ok: [row] } : name === 'api.governance' ? { ok: { budget: row.budget, roles: ['proposer'], judges: ['jev'], muted: ['agent:noise'] } } : { ok: [] });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('button.secondary')).not.toBeNull());
  (host.querySelector('button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect((host.querySelector(`#${field}`) as HTMLTextAreaElement).value).not.toBe(''));
  (host.querySelector(`#clear-${field}`) as HTMLInputElement).click();
  expect((host.querySelector(`#${field}`) as HTMLTextAreaElement).value).toBe('');
  expect(host.querySelector('[aria-labelledby=govern-title]')?.textContent).toContain('Save will remove all');
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.govern', expect.objectContaining({ [field]: [] })));
  dispose();
});

it('s586_f_pag_3_offline_preview_uses_its_own_saved_governance', async () => {
  const original = { id: 'q1', subject: 's1', title: 'First?', roots: [], creator: 'page', state: 'paused', budget: { claims: 10, rounds: 2 } };
  const preview = { ...original, id: 'q-preview', title: 'Shade trees?', budget: { claims: 60, rounds: 1 } };
  const call = vi.fn(async (name: string, args: { space?: string; question?: string }) => {
    if (name === 'api.list') return { ok: args.space === 'demo-preview' ? [preview] : [original] };
    if (name === 'api.run-demo') return { ok: preview.id };
    if (name === 'api.governance') return { ok: { budget: args.question === preview.id ? preview.budget : original.budget, roles: args.question === preview.id ? ['proposer'] : ['sorter'], judges: ['jev'], muted: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect(host.querySelector('button.secondary')).not.toBeNull());
  (host.querySelector('button.secondary') as HTMLButtonElement).click();
  await vi.waitFor(() => expect((host.querySelector('#govern-claims') as HTMLInputElement).value).toBe('10'));
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Start offline preview') as HTMLButtonElement).click();
  await vi.waitFor(() => expect((host.querySelector('#roles') as HTMLTextAreaElement).value).toBe('proposer'));
  expect((host.querySelector('#govern-claims') as HTMLInputElement).value).toBe('60');
  expect((host.querySelector('#govern-rounds') as HTMLInputElement).value).toBe('1');
  expect((host.querySelector('#claims') as HTMLInputElement).value).toBe('60');
  (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.govern', expect.objectContaining({ space: 'demo-preview', question: preview.id, budget: null })));
  dispose();
});

it('s586_f_pag_2_conflict_alert_survives_changed_refresh', async () => {
  const handlers: ((event: { type: string }) => void)[] = [];
  const call = vi.fn(async (name: string) => name === 'api.list' ? { ok: [] } : name === 'api.open' ? { err: 'state_conflict' } : { ok: [] });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false));
  const input = host.querySelector('#question') as HTMLInputElement;
  input.value = 'Trees?'; input.dispatchEvent(new Event('input', { bubbles: true }));
  host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.querySelector('[role=alert]')?.textContent).toContain('try again'));
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(call.mock.calls.filter(([name]) => name === 'api.list').length).toBeGreaterThan(1));
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(host.querySelector('[role=alert]')?.textContent).toContain('try again');
  dispose();
});

it('regress_S586_govern_form_follows_outside_governance_change', async () => {
  history.replaceState(null, '', '/?space=default&question=q1');
  const handlers: ((event: { type: string }) => void)[] = [];
  const row = (claims: number) => ({ id: 'q1', subject: 's-q1', title: 'Cars', roots: [], creator: 'page', state: 'exploring', budget: { claims, rounds: 1 } });
  let saved = { budget: { claims: 11, rounds: 1 }, roles: ['proposer', 'sorter'], judges: ['jev'], muted: ['agent:noisy-bot'] };
  const call = vi.fn(async (name: string) => {
    if (name === 'api.list') return { ok: [row(saved.budget.claims)] };
    if (name === 'api.governance') return { ok: saved };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = renderApp(host);
  await vi.waitFor(() => expect((host.querySelector('#muted') as HTMLTextAreaElement | null)?.value).toBe('agent:noisy-bot'));
  saved = { budget: { claims: 15, rounds: 1 }, roles: ['proposer'], judges: ['jev'], muted: ['agent:other'] };
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(host.textContent).toContain('Budget: 15 claims'));
  await vi.waitFor(() => expect((host.querySelector('#govern-claims') as HTMLInputElement).value).toBe('15'));
  expect((host.querySelector('#muted') as HTMLTextAreaElement).value).toBe('agent:other');
  const save = () => (Array.from(host.querySelectorAll('button')).find(button => button.textContent === 'Save governance') as HTMLButtonElement);
  await vi.waitFor(() => expect(save().disabled).toBe(false));
  save().click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.govern', expect.objectContaining({ roles: null, judges: null, muted: null })));
  await vi.waitFor(() => expect(save().disabled).toBe(false));
  const muted = host.querySelector('#muted') as HTMLTextAreaElement;
  muted.value = 'agent:local'; muted.dispatchEvent(new Event('input', { bubbles: true }));
  saved = { budget: { claims: 20, rounds: 1 }, roles: ['sorter'], judges: ['jev'], muted: ['agent:remote'] };
  handlers.forEach(handler => handler({ type: 'changed' }));
  await vi.waitFor(() => expect(host.textContent).toContain('Saved governance changed while you were editing'));
  await vi.waitFor(() => expect(save().disabled).toBe(false));
  save().click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.govern', expect.objectContaining({ budget: null, roles: null, judges: null, muted: ['agent:local'] })));
  dispose();
});
