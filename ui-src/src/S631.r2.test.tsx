/** S631 r2 focus, independent inputs and refresh feedback. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const claim = (id: string) => ({ id, text: id, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const own = { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 720, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:stance' };
const findButton = (scope: ParentNode, name: string) => Array.from(scope.querySelectorAll('button')).find(row => row.textContent === name) as HTMLButtonElement;

it('S631 F2.1 focuses the parent card or map heading after a leaf take-back', async () => {
  for (const withParent of [true, false]) {
    let removed = false;
    const nodes = withParent ? [claim('r'), claim('a'), { ...claim('e'), kind: 'edge', source: 'a', target: 'r', polarity: 'support' }] : [claim('a')];
    window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
      if (name === 'api.map') return { ok: { question: 'q', nodes: removed ? nodes.filter(node => node.id === 'r') : nodes } };
      if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: args.node === 'a' ? [{ ...own, kind: 'local/deliberation#deliberation.raise', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim' }] : [], arguments: [] } };
      if (name === 'api.retract') removed = true;
      return { ok: [] };
    }), on: vi.fn() } as never;
    const host = document.createElement('div'); document.body.append(host);
    const dispose = render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
    await vi.waitFor(() => expect(host.querySelector('[data-node-id="a"] button')).not.toBeNull());
    (host.querySelector('[data-node-id="a"] button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
    const retract = findButton(host.querySelector('.map-detail')!, 'Retract raise');
    retract.focus(); retract.click();
    await vi.waitFor(() => expect(host.querySelector('.map-detail')).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(withParent ? host.querySelector('[data-node-id="r"]') : host.querySelector('.live-map header h2')));
    expect(host.querySelector('.map-removed-notice')).toBeNull();
    dispose(); host.remove();
  }
});

it('validator_form_value_survives_opening_a_detail: the form keeps its typed number through detail and refresh', async () => {
  let handler: (event: { type: string }) => void = () => {};
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [claim('r'), claim('a')] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn(h => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('[data-node-id="a"] button')).not.toBeNull());
  const formNode = host.querySelector<HTMLSelectElement>('#stance-node')!;
  formNode.value = 'r'; formNode.dispatchEvent(new Event('change', { bubbles: true }));
  const formValue = host.querySelector<HTMLInputElement>('#stance-value')!;
  formValue.value = '800'; formValue.dispatchEvent(new Event('input', { bubbles: true }));
  (host.querySelector('[data-node-id="a"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail h3')?.textContent).toContain('a'));
  handler({ type: 'changed' });
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  expect(formValue.value).toBe('800');
  const slider = host.querySelector<HTMLInputElement>('#detail-stance')!;
  expect(slider.value).toBe('500');
  findButton(host.querySelector('.map-detail')!, 'State your stance').click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.stance', expect.objectContaining({ node: 'a', 'per-mille': 500 })));
  await vi.waitFor(() => expect(findButton(host.querySelector('.map-detail')!, 'State your stance').getAttribute('aria-disabled')).toBe('false'));
  expect(formValue.value).toBe('800');
  formValue.form!.requestSubmit();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.stance', expect.objectContaining({ node: 'r', 'per-mille': 800 })));
});

it('S631 F2.2 a number typed in the form is not sent by the detail button', async () => {
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [claim('r'), claim('a')] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('[data-node-id="a"] button')).not.toBeNull());
  (host.querySelector('[data-node-id="a"] button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const formValue = host.querySelector<HTMLInputElement>('#stance-value')!;
  formValue.value = '650'; formValue.dispatchEvent(new Event('input', { bubbles: true }));
  expect(host.querySelector<HTMLInputElement>('#detail-stance')?.value).toBe('500');
  findButton(host.querySelector('.map-detail')!, 'State your stance').click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.stance', expect.objectContaining({ node: 'a', 'per-mille': 500 })));
  expect(call).not.toHaveBeenCalledWith('api.stance', expect.objectContaining({ node: 'a', 'per-mille': 650 }));
});

it('S631 P2.2 reports a detail refresh only when both reads fail', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let fail = false;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [claim('r')] } };
    if (name === 'api.inspect-question') return fail ? { err: 'read failed' } : { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [own], arguments: [] } };
    return { ok: [] };
  }), on: vi.fn(h => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  fail = true; handler({ type: 'changed' });
  await vi.waitFor(() => expect(host.querySelector('.map-detail [role="status"]')?.textContent).toContain('could not be updated'));
  fail = false; handler({ type: 'changed' });
  await vi.waitFor(() => expect(host.querySelector('.map-detail [role="status"]')).toBeNull());
});

it('S631 P2.4 resets a half-moved slider when its own stance is retracted', async () => {
  let stated = true;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [claim('r')] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: stated ? [own] : [], arguments: [] } };
    if (name === 'api.retract') stated = false;
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector<HTMLInputElement>('#detail-stance')?.value).toBe('720'));
  const slider = host.querySelector<HTMLInputElement>('#detail-stance')!;
  slider.value = '650'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  findButton(host.querySelector('.map-detail')!, 'Retract').click();
  await vi.waitFor(() => expect(slider.value).toBe('500'));
  expect(host.querySelector('.map-detail-attitudes')?.textContent).not.toContain('72.0%');
});

it('S631 F2.3 tells when a busy press is dropped, then clears the line', async () => {
  let release: (() => void) | undefined;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [claim('r')] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    if (name === 'api.stance') await new Promise<void>(resolve => { release = resolve; });
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const state = findButton(host.querySelector('.map-detail')!, 'State your stance');
  state.click();
  await vi.waitFor(() => expect(release).toBeDefined());
  expect(state.getAttribute('aria-disabled')).toBe('true');
  state.click();
  expect(host.querySelector('.live-map > [role="status"]')?.textContent).toBe('Still saving. Try again in a moment.');
  release!();
  await vi.waitFor(() => expect(host.querySelector('.live-map > [role="status"]')).toBeNull());
});
