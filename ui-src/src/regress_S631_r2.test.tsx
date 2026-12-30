/** S631 r2 user-sim red tests: focus, the shared credence and busy presses on the map page (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const claim = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const edge = (id: string, source: string, target: string) => ({ id, text: '', kind: 'edge', polarity: 'support', source, target, credence: 500, settled: true, raised: true });
const raise = { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:raise-claim' };
const button = (scope: ParentNode, text: string) => Array.from(scope.querySelectorAll('button')).find(row => row.textContent === text) as HTMLButtonElement;
const cardButton = (host: HTMLElement, text: string) => Array.from(host.querySelectorAll('.map-node-card')).find(card => card.querySelector(':scope > .map-card-heading > strong')?.textContent === text)!.querySelector(':scope > button') as HTMLButtonElement;

/** Root r; Leaf (a) raised by you on r; nothing hangs from a. */
function world(onStance?: () => Promise<void>) {
  let retracted = false;
  const all = [claim('r', 'Plant shade trees'), claim('a', 'Trees need water'), edge('e1', 'a', 'r')];
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: retracted ? [all[0]] : all } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: args.node === 'a' ? [raise] : [], arguments: [] } };
    if (name === 'api.retract') { retracted = true; return { ok: null }; }
    if (name === 'api.stance' && onStance) { await onStance(); return { ok: 's1' }; }
    if (name === 'api.stance' || name === 'api.raise-claim') return { ok: 'x' };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  return { host, call };
}

it('regress_S631_focus_after_leaf_retract_raise: Retract raise that empties nothing else keeps focus off <body>', async () => {
  const { host } = world();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card').length).toBeGreaterThan(1));
  cardButton(host, 'Trees need water').click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail h3')?.textContent).toContain('Trees need water'));
  const retract = button(host.querySelector('.map-detail')!, 'Retract raise');
  retract.focus(); retract.click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).toBeNull());
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(document.activeElement).not.toBe(document.body);
});

it('regress_S631_detail_open_keeps_typed_form_credence: opening a detail does not change the number typed in Give a stance', async () => {
  const { host, call } = world();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card').length).toBeGreaterThan(1));
  const node = host.querySelector('#stance-node') as HTMLSelectElement;
  node.value = 'r'; node.dispatchEvent(new Event('change', { bubbles: true }));
  const value = host.querySelector('#stance-value') as HTMLInputElement;
  value.value = '800'; value.dispatchEvent(new Event('input', { bubbles: true }));
  cardButton(host, 'Trees need water').click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail h3')?.textContent).toContain('Trees need water'));
  (value.closest('form') as HTMLFormElement).requestSubmit();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.stance', expect.objectContaining({ node: 'r' })));
  expect(call).toHaveBeenCalledWith('api.stance', expect.objectContaining({ node: 'r', 'per-mille': 800 }));
});

it('regress_S631_busy_press_not_lost: Raise claim pressed while a stance is in flight is sent or the person is told', async () => {
  let release: (() => void) | undefined;
  const { host, call } = world(() => new Promise<void>(resolve => { release = resolve; }));
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card').length).toBeGreaterThan(1));
  cardButton(host, 'Trees need water').click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  button(host.querySelector('.map-detail')!, 'State your stance').click();
  await vi.waitFor(() => expect(release).toBeDefined());
  const text = host.querySelector('#claim-text') as HTMLTextAreaElement;
  text.value = 'Shade lowers heat deaths'; text.dispatchEvent(new Event('input', { bubbles: true }));
  const before = host.textContent;
  (text.closest('form') as HTMLFormElement).requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 20));
  const told = host.textContent !== before;
  release!();
  await new Promise(resolve => setTimeout(resolve, 100));
  expect(told || call.mock.calls.some(([name]) => name === 'api.raise-claim')).toBe(true);
});
