/** S331-5: sway on any node and the exploration panel (design/TECHNICAL.md sections 3, 4, 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';
import { nowLine, type Exploration } from './Explore';

const claim = (id: string, text: string, credence = 500) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence, settled: true, raised: true });
const edge = (id: string, source: string, target: string) => ({ id, text: 'support', kind: 'edge', polarity: 'support', source, target, credence: 500, settled: true, raised: true });
const plan = (over: Partial<Exploration> = {}): Exploration => ({ state: 'exploring', now: null, next: 'c', queue: [
  { node: 'c', voi: 0.4, rounds: 0, priority: 0.4, steer: 'auto' },
  { node: 'r', voi: 0.9, rounds: 1, priority: 0.45, steer: 'stop' },
], stopped: null, 'claims-used': 1, 'rounds-used': 1, budget: { claims: 60, rounds: 3 }, threshold: 0.01, ...over });
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const mount = (exploration: unknown = plan()) => {
  const calls: { name: string; args: any }[] = [];
  let current = exploration;
  window.watane = { call: vi.fn(async (name: string, args: any) => {
    calls.push({ name, args });
    if (name === 'api.map') return { ok: { question: 'q', nodes: [claim('r', 'Plant trees'), claim('c', 'Shade cools streets'), edge('e', 'c', 'r')] } };
    if (name === 'api.sways') return { ok: [
      { node: 'c', root: 'r', voi: 0.4, 'if-true': 720, 'if-false': 410 },
      { node: 'e', root: 'r', voi: 0.2, 'if-true': 300, 'if-false': 600 },
      { node: 'r', root: 'r', voi: 1, 'if-true': 1000, 'if-false': 0 },
    ] };
    if (name === 'api.exploration') return { ok: current };
    if (name === 'api.steer') { current = plan({ queue: [{ node: 'c', voi: 0.4, rounds: 0, priority: 0.4, steer: args.mode }, plan().queue[1]] }); return { ok: null }; }
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  return { host, calls };
};
const card = (host: HTMLElement, text: string) => Array.from(host.querySelectorAll('.map-node-card')).find(node => node.querySelector('.map-card-heading')?.textContent?.includes(text)) as HTMLElement;

it('S331-5 ac1 F-SHW-D4 hovering or focusing any node shows its sway with its direction in words', async () => {
  const { host, calls } = mount();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card')).toHaveLength(2));
  await vi.waitFor(() => expect(calls.some(c => c.name === 'api.sways' && c.args.lens.voices === 'both')).toBe(true));
  const shade = card(host, 'Shade cools streets');
  expect(shade.querySelector('.map-sway')).toBeNull();
  shade.dispatchEvent(new MouseEvent('mouseenter'));
  await vi.waitFor(() => expect(shade.querySelector('.map-sway')?.textContent).toBe('↑ Sway on Plant trees: if true 72.0% · if false 41.0% · true raises the answer'));
  shade.dispatchEvent(new MouseEvent('mouseleave'));
  await vi.waitFor(() => expect(shade.querySelector('.map-sway')).toBeNull());
  const edgeCard = host.querySelector('.map-edge-card') as HTMLElement;
  (edgeCard.querySelector('button') as HTMLButtonElement).focus();
  edgeCard.querySelector('button')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  await vi.waitFor(() => expect(edgeCard.querySelector('.map-sway')?.textContent).toContain('↓ Sway on Plant trees: if true 30.0% · if false 60.0% · true lowers the answer'));
  expect(card(host, 'Plant trees').querySelector(':scope > .map-sway')).toBeNull();
});

it('S331-5 ac2 F-SHW-D5 F-EXP-7 F-DEL-3 the now line says what runs, what is next or why exploration stopped, with the budget used', async () => {
  const { host } = mount(plan({ now: 'c' }));
  await vi.waitFor(() => expect(host.querySelector('.map-explore .map-now')?.textContent).toBe('Now exploring Shade cools streets'));
  expect(host.querySelector('.map-explore .map-budget')?.textContent).toBe('Rounds 1 of 3 · Claims 1 of 60');
  const present = (id: string) => ({ c: 'Shade cools streets', r: 'Plant trees' } as Record<string, string>)[id];
  expect(nowLine(plan(), present)).toBe('Next: Shade cools streets');
  expect(nowLine(plan({ next: null, stopped: 'budget', 'rounds-used': 1, budget: { claims: 60, rounds: 1 } }), present)).toBe('Stopped: budget spent (1 of 1 round)');
  expect(nowLine(plan({ next: null, stopped: 'budget', 'claims-used': 60, 'rounds-used': 2, budget: { claims: 60, rounds: 5 } }), present)).toBe('Stopped: budget spent (60 of 60 claims)');
  expect(nowLine(plan({ next: null, stopped: 'threshold' }), present)).toBe('Stopped: nothing left above the threshold (value of information below 0.01)');
  expect(nowLine(plan({ stopped: 'creator', state: 'stopped' }), present)).toBe('Stopped by the creator');
  expect(nowLine(plan({ state: 'paused', next: null }), present)).toBe('Paused');
});

it('S331-5 ac3 F-SHW-D5 each queued node has Auto, Expand and Stop, and a choice steers it', async () => {
  const { host, calls } = mount();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-queue li')).toHaveLength(2));
  const first = host.querySelector('.map-queue li') as HTMLElement;
  expect(first.textContent).toContain('Shade cools streets');
  expect(first.textContent).toContain('VoI 0.40 · priority 0.40 · 0 rounds · next');
  expect(Array.from(first.querySelectorAll('label')).map(l => l.textContent)).toEqual(['Auto', 'Expand', 'Stop']);
  expect(first.querySelector('legend')?.textContent).toBe('Steer Shade cools streets');
  expect((first.querySelector('input[value="auto"]') as HTMLInputElement).checked).toBe(true);
  expect((host.querySelectorAll('.map-queue li')[1].querySelector('input[value="stop"]') as HTMLInputElement).checked).toBe(true);
  const expand = first.querySelector('input[value="expand"]') as HTMLInputElement;
  expand.checked = true; expand.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.waitFor(() => expect(calls.some(c => c.name === 'api.steer' && c.args.node === 'c' && c.args.mode === 'expand' && c.args.question === 'q')).toBe(true));
  await vi.waitFor(() => expect((host.querySelector('.map-queue li input[value="expand"]') as HTMLInputElement).checked).toBe(true));
});

it('S331-5 a backend without the exploration read shows no panel and keeps the map', async () => {
  const { host } = mount([]);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card')).toHaveLength(2));
  expect(host.querySelector('.map-explore')).toBeNull();
});
