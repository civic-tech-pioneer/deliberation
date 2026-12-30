/** S331-6: what moved (design/TECHNICAL.md section 6, "What moved"). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import mapCss from './Map.css?raw';
import Map from './Map';

const claim = (id: string, text: string, credence = 500) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence, settled: true, raised: true });
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); vi.useRealTimers(); });
const mount = (initial: unknown[]) => {
  let handler: ((event: { type: string }) => void) | undefined;
  const state = { nodes: initial, answer: 500 };
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: state.nodes } };
    if (name === 'api.answer') return { ok: [{ root: 'r', 'per-mille': state.answer, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    return { ok: [] };
  }), on: vi.fn(callback => { handler = callback; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  return { host, state, change: () => handler?.({ type: 'changed' }) };
};
const card = (host: HTMLElement, text: string) => Array.from(host.querySelectorAll('.map-node-card')).find(node => node.querySelector('.map-card-heading')?.textContent?.includes(text)) as HTMLElement | undefined;
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

it('S331-6 ac1 F-SHW-D1 a node that arrives after the first read lands with a New mark for eight seconds', async () => {
  const { host, state, change } = mount([claim('r', 'Plant trees')]);
  await vi.waitFor(() => expect(card(host, 'Plant trees')).toBeDefined());
  expect(host.querySelector('.map-new')).toBeNull();
  expect(host.textContent).not.toContain('New');
  vi.useFakeTimers();
  state.nodes = [claim('r', 'Plant trees'), claim('c', 'Shade cools streets')];
  change(); await settle();
  expect(card(host, 'Shade cools streets')?.classList.contains('map-new')).toBe(true);
  expect(card(host, 'Shade cools streets')?.querySelector('.map-change-mark')?.textContent).toBe('New');
  expect(card(host, 'Plant trees')?.classList.contains('map-new')).toBe(false);
  await vi.advanceTimersByTimeAsync(7900);
  expect(card(host, 'Shade cools streets')?.classList.contains('map-new')).toBe(true);
  await vi.advanceTimersByTimeAsync(200);
  expect(host.querySelector('.map-new')).toBeNull();
  expect(mapCss).toMatch(/\.map-node-card\.map-new, \.map-edge-card\.map-new \{ animation: map-land/);
});

it('S331-6 ac2 F-SHW-2 a large mover keeps a Moved mark with its change for eight seconds', async () => {
  const { host, state, change } = mount([claim('r', 'Plant trees', 500), claim('c', 'Shade', 500)]);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card')).toHaveLength(2));
  vi.useFakeTimers();
  state.nodes = [claim('r', 'Plant trees', 380), claim('c', 'Shade', 550)];
  change(); await settle();
  expect(card(host, 'Plant trees')?.classList.contains('map-mover')).toBe(true);
  expect(card(host, 'Plant trees')?.querySelector('.map-change-mark')?.textContent).toBe('Moved −12 pts');
  expect(card(host, 'Shade')?.classList.contains('map-mover')).toBe(false);
  state.nodes = [claim('r', 'Plant trees', 380), claim('c', 'Shade', 700)];
  change(); await settle();
  expect(card(host, 'Shade')?.querySelector('.map-change-mark')?.textContent).toBe('Moved +15 pts');
  await vi.advanceTimersByTimeAsync(8000);
  expect(host.querySelector('.map-change-mark')).toBeNull();
});

it('S331-6 ac3 F-SHW-2 numbers glide through the kit value, and jump under reduced motion', async () => {
  const { host, state, change } = mount([claim('r', 'Plant trees', 500)]);
  await vi.waitFor(() => expect(host.querySelector('.map-answer-value .kit-value-number')?.textContent).toBe('50.0%'));
  expect(host.querySelector('.map-answer-value .kit-sr')?.textContent).toBe('Answer for Plant trees: 50.0%');
  expect(card(host, 'Plant trees')?.querySelector('.kit-value-number')?.textContent).toBe('50.0%');
  const seen: string[] = [];
  const number = host.querySelector('.map-answer-value .kit-value-number')!;
  const observer = new MutationObserver(() => seen.push(number.textContent ?? ''));
  observer.observe(number, { characterData: true, childList: true, subtree: true });
  state.answer = 900; state.nodes = [claim('r', 'Plant trees', 900)];
  change();
  await vi.waitFor(() => expect(host.querySelector('.map-answer-value .kit-sr')?.textContent).toBe('Answer for Plant trees: 90.0%'));
  await vi.waitFor(() => expect(number.textContent).toBe('90.0%'), { timeout: 10000 });
  observer.disconnect();
  // The number passes through values between the two readings: it glides.
  expect(seen.some(text => parseFloat(text) > 50 && parseFloat(text) < 90)).toBe(true);
  document.body.innerHTML = '';
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }) });
  try {
    const reduced = mount([claim('r', 'Plant trees', 500)]);
    await vi.waitFor(() => expect(reduced.host.querySelector('.map-answer-value .kit-value-number')?.textContent).toBe('50.0%'));
    reduced.state.answer = 900; reduced.change();
    await vi.waitFor(() => expect(reduced.host.querySelector('.map-answer-value .kit-sr')?.textContent).toBe('Answer for Plant trees: 90.0%'));
    expect(reduced.host.querySelector('.map-answer-value .kit-value-number')?.textContent).toBe('90.0%');
  } finally { delete (window as { matchMedia?: unknown }).matchMedia; }
  expect(/@media \(prefers-reduced-motion: reduce\) \{([^\n]*)\}/.exec(mapCss)?.[1]).toMatch(/\.map-node-card\.map-new, \.map-edge-card\.map-new \{ animation: none; \}/);
});
