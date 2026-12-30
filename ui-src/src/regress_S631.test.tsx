/** S631 user-sim red tests: the detail and the take-back notice on the real page (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const claim = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const edge = (id: string, source: string, target: string) => ({ id, text: '', kind: 'edge', polarity: 'support', source, target, credence: 500, settled: true, raised: true });
const entry = (kind: string, perMille = 720) => ({ author: 'self', voice: 'self', kind: `local/deliberation#deliberation.${kind}`, 'per-mille': perMille, basis: 'opinion', state: 'stated', provenance: `local/deliberation:demo:caller:page;operation:${kind === 'raise' ? 'raise-claim' : 'stance'}` });
const button = (scope: ParentNode, text: string) => Array.from(scope.querySelectorAll('button')).find(row => row.textContent === text) as HTMLButtonElement;
const cardButton = (host: HTMLElement, text: string) => Array.from(host.querySelectorAll('.map-node-card')).find(card => card.querySelector(':scope > .map-card-heading > strong')?.textContent === text)!.querySelector(':scope > button') as HTMLButtonElement;

/** Root r; Lone (a) raised by you on r; Shade (b) on a; Bills (c) and Walk (d) on b; stance only on Bills. */
function takeBackWorld(stanceOn: string | null) {
  let retracted = false;
  const all = [claim('r', 'Plant shade trees'), claim('a', 'Lone claim'), claim('b', 'Shade cuts costs'), claim('c', 'Lower bills help families'), claim('d', 'Cooler streets invite walking'), edge('e1', 'a', 'r'), edge('e2', 'b', 'a'), edge('e3', 'c', 'b'), edge('e4', 'd', 'b')];
  return vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: retracted ? [all[0]] : all } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: args.node === 'a' ? [entry('raise')] : args.node === stanceOn ? [entry('stance')] : [], arguments: [] } };
    if (name === 'api.retract') { retracted = true; return { ok: null }; }
    return { ok: [] };
  });
}

async function retractLone(stanceOn: string | null) {
  window.watane = { call: takeBackWorld(stanceOn), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card').length).toBeGreaterThan(4));
  if (stanceOn) { cardButton(host, 'Lower bills help families').click(); await vi.waitFor(() => expect(host.querySelector('.map-detail')?.textContent).toContain('72.0%')); }
  cardButton(host, 'Lone claim').click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail h3')?.textContent).toContain('Lone claim'));
  const retract = button(host.querySelector('.map-detail')!, 'Retract raise');
  retract.focus(); retract.click();
  await vi.waitFor(() => expect(host.querySelector('.map-removed-notice')).not.toBeNull());
  return { host, notice: host.querySelector('.map-removed-notice') as HTMLElement };
}

it('regress_S631_also_names_the_retracted_claim: "This also took" never names the claim the person took back', async () => {
  const { notice } = await retractLone(null);
  expect(notice.querySelector('p')!.textContent).not.toContain('Lone claim');
});

it('regress_S631_stance_kept_names_its_claim: with several claims gone, the kept stance names the claim it is on', async () => {
  const { notice } = await retractLone('c');
  expect(notice.querySelector('p')!.textContent).toContain('Lower bills help families');
});

it('regress_S631_notice_where_acted: after Retract raise the notice is brought to the person (focus or scroll)', async () => {
  const scrolled: Element[] = [];
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this); };
  const { notice } = await retractLone('c');
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(notice.contains(document.activeElement) || scrolled.some(row => notice.contains(row) || row.contains(notice))).toBe(true);
});

it('regress_S631_focus_kept_after_stance: State your stance in the detail does not drop keyboard focus', async () => {
  let release: (() => void) | undefined;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [claim('r', 'Plant shade trees')] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    if (name === 'api.stance') { await new Promise<void>(resolve => { release = resolve; }); return { ok: 's1' }; }
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const state = button(host.querySelector('.map-detail')!, 'State your stance');
  state.focus(); state.click();
  await vi.waitFor(() => expect(release).toBeDefined());
  // A browser blurs a focused control that becomes disabled (jsdom does not).
  expect(document.activeElement === state && state.disabled).toBe(false);
  release!();
});

it('regress_S631_slider_follows_outside_stance: after your stance, a value stated elsewhere moves the untouched slider too', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let value: number | null = null;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string; 'per-mille'?: number }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [{ ...claim('r', 'Plant shade trees'), credence: value ?? 500 }] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: value ?? 500, credence: value ?? 500, settled: true, semantics: 'dfquad-1', entries: value === null ? [] : [entry('stance', value)], arguments: [] } };
    if (name === 'api.stance') { value = args['per-mille']!; return { ok: 's1' }; }
    return { ok: [] };
  }), on: vi.fn(h => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail') as HTMLElement;
  const slider = panel.querySelector('#detail-stance') as HTMLInputElement;
  slider.value = '700'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  button(panel, 'State your stance').click();
  await vi.waitFor(() => expect(panel.textContent).toContain('Your stance counts now'));
  value = 200; handler({ type: 'changed' });
  await vi.waitFor(() => expect(panel.textContent).toContain('20.0% · stance'));
  expect(slider.value).toBe('200');
});
