/** S630 page self statements and refusals (design/map/TECHNICAL.md sections 5–6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = { id: 'r', text: 'Plant shade trees', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };

it('S630-3 ac3 F-PAG-5 refusal keeps the entered claim and stance and shows the grant link', async () => {
  let releaseStance = () => {};
  const call = vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if (name === 'api.stance') await new Promise<void>(resolve => { releaseStance = resolve; });
    if (name === 'api.stance' || name === 'api.raise-claim') return { err: 'self_state_not_granted' };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#stance-node option[value="r"]')).not.toBeNull());
  expect(host.querySelector('[aria-label="Voices"] option[value="people-first"]')).toBeNull();
  const claim = host.querySelector('#claim-text') as HTMLTextAreaElement;
  claim.value = 'Trees lower summer heat'; claim.dispatchEvent(new Event('input', { bubbles: true }));
  claim.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain("Deliberation can't state as you yet. Allow it on Attitudes, then try again."));
  expect(claim.value).toBe('Trees lower summer heat');
  const grant = host.querySelector('[role="alert"] a') as HTMLAnchorElement;
  expect(grant.textContent).toBe('Open Attitudes for this space');
  expect(new URL(grant.href).hostname).toMatch(/^attitudes\./);
  expect(new URL(grant.href).searchParams.get('space')).toBe('demo');
  expect(host.querySelectorAll('.map-node-card')).toHaveLength(1);
  const selected = host.querySelector('#stance-node') as HTMLSelectElement;
  selected.value = 'r'; selected.dispatchEvent(new Event('change', { bubbles: true }));
  const amount = host.querySelector('#stance-value') as HTMLInputElement;
  amount.value = '720'; amount.dispatchEvent(new Event('input', { bubbles: true }));
  selected.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.stance', { space: 'demo', node: 'r', 'per-mille': 720, basis: 'opinion', mode: 'own' }));
  expect(host.querySelector('[role="alert"]')).toBeNull();
  releaseStance();
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain("Deliberation can't state as you yet."));
  expect(document.activeElement).toBe(host.querySelector('[role="alert"]'));
  expect(amount.value).toBe('720');
  expect(host.textContent).not.toContain('Your stance counts now');
  expect(host.querySelectorAll('.map-node-card')).toHaveLength(1);
});

it('S630-3 ac1 F-PAG-5 F-STN-1 self stance has Retract and moves the answer', async () => {
  let stated = false;
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [{ ...root, credence: stated ? 720 : 500 }] } };
    if (name === 'api.answer') return { ok: [{ root: 'r', 'per-mille': stated ? 720 : 500, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: stated ? 720 : 500, credence: stated ? 720 : 500, settled: true, semantics: 'dfquad-1', entries: stated ? [{ author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 720, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:stance' }] : [], arguments: [] } };
    if (name === 'api.stance') { stated = true; return { ok: 's1' }; }
    if (name === 'api.retract') { stated = false; return { ok: null }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const slider = host.querySelector('#detail-stance') as HTMLInputElement;
  slider.value = '720'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  (Array.from(host.querySelectorAll('.map-detail button')).find(button => button.textContent === 'State your stance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail-attitudes button')?.textContent).toBe('Retract'));
  expect(host.querySelector('.map-answer-value')?.textContent).toContain('72.0%');
  expect(call).toHaveBeenCalledWith('api.stance', { space: 'demo', node: 'r', 'per-mille': 720, basis: 'opinion', mode: 'own' });
  (host.querySelector('.map-detail-attitudes button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.retract', { space: 'demo', node: 'r', kind: 'deliberation.stance', mode: 'own' }));
});

it('S630-3 ac2 F-PAG-5 F-STN-2 page claim is raised by the person without a stance', async () => {
  let raised = false;
  const claim = { ...root, id: 'c', text: 'Shade trees cool the sidewalk' };
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: raised ? [root, claim] : [root] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: args.node === 'c' ? [{ author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim;question:q' }] : [], arguments: [] } };
    if (name === 'api.raise-claim') { raised = true; return { ok: 'c' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('#claim-text')).not.toBeNull());
  const input = host.querySelector('#claim-text') as HTMLTextAreaElement;
  input.value = claim.text; input.dispatchEvent(new Event('input', { bubbles: true }));
  input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(host.textContent).toContain('Raised by you'));
  expect(call).toHaveBeenCalledWith('api.raise-claim', { space: 'demo', question: 'q', text: claim.text, target: null, polarity: null, mode: 'own' });
  expect(call.mock.calls.some(([name]) => name === 'api.stance')).toBe(false);
});

it.each([
  ['self', 'caller:page;operation:raise-claim;question:q', true],
  ['agent:local/deliberation', 'caller:page;operation:raise-claim;question:q', true],
  ['agent:local/deliberation', 'caller:page;operation:raise-claim;role-result:r;question:q', false],
  ['agent:local/other', 'caller:page;operation:raise-claim;question:q', false],
  ['self', 'caller:page;operation:transcript:t;turn:1', false],
])('S630 r1 F1.2 P1.6 Retract raise eligibility: %s %s', async (voice, source, expected) => {
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [{ author: 'self', voice, kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: `local/deliberation:demo:${source}` }], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(Array.from(host.querySelectorAll('.map-detail button')).some(button => button.textContent === 'Retract raise')).toBe(expected);
});

it.each(['draft first', 'stance first'])('S630 D2.2 pending draft beside current stance, %s', async order => {
  const stance = { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 730, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:stance' };
  const draft = { author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.stance', 'per-mille': 620, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:demo:caller:page;operation:stance' };
  // C4 entries expose no timestamp or order field; either chronology must get truthful copy.
  const entries = order === 'draft first' ? [draft, stance] : [stance, draft];
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root] } };
    if (name === 'api.worklist') return { ok: [{ kind: 'confirm', node: 'r', priority: 1, detail: 'Confirm this draft in Attitudes' }] };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 730, credence: 730, settled: true, semantics: 'dfquad-1', entries, arguments: [] } };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  await vi.waitFor(() => expect(host.querySelector('.map-draft-warning')?.textContent).toContain('Confirming the draft for Plant shade trees will replace your current stance.'));
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(host.querySelector('#detail-stance')?.previousElementSibling?.textContent).toContain('73.0%');
  expect((host.querySelector('#detail-stance') as HTMLInputElement).value).toBe('730');
  expect(host.querySelector('.map-detail-attitudes')?.textContent).toContain('Confirming this draft will replace your current stance.');
});
