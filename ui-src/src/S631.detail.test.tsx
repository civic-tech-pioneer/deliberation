/** S631 detail persistence and stance event order (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { createSignal } from 'solid-js';
import Map from './Map';
import App from './App';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const root = (credence: number) => ({ id: 'r', text: 'Plant shade trees', kind: 'claim', polarity: null, source: null, target: null, credence, settled: true, raised: true });
const stance = { author: 'self', voice: 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 720, basis: 'opinion', state: 'stated', provenance: 'local/deliberation:demo:caller:page;operation:stance' };
const events = [
  { type: 'event', function: 'changed', args: { space: 'demo', question: 'q' } },
  { type: 'event', function: 'changed', args: { space: 'demo', question: 'q' } },
  { type: 'changed' },
];
// The two mod events are equivalent; keep one test for each distinct order around the bare host event and reply.
const orders = [[0, 1, 2], [0, 2, 1], [2, 0, 1]];
const timelines = orders.flatMap(order => [0, 1, 2, 3].map(replyAt => ({ order, replyAt })));

it.each(timelines)('S631 AC1 F-PAG-4 F-PAG-5 keeps detail across event order $order and reply at $replyAt', async ({ order, replyAt }) => {
  let handler: (event: typeof events[number]) => void = () => {};
  let stated = false;
  let release: (() => void) | undefined;
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root(stated ? 720 : 500)] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: stated ? 720 : 500, settled: true, semantics: 'dfquad-1', entries: stated ? [stance] : [], arguments: [] } };
    if (name === 'api.stance') { stated = true; await new Promise<void>(resolve => { release = resolve; }); return { ok: 's1' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn((h: typeof handler) => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail') as HTMLElement;
  panel.scrollTop = 42;
  const slider = panel.querySelector('#detail-stance') as HTMLInputElement;
  slider.value = '720'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  const button = Array.from(panel.querySelectorAll('button')).find(row => row.textContent === 'State your stance') as HTMLButtonElement;
  button.click();
  await vi.waitFor(() => expect(release).toBeDefined());
  const timeline = order.map(index => events[index]) as (typeof events[number] | 'reply')[];
  timeline.splice(replyAt, 0, 'reply');
  for (const step of timeline) {
    if (step === 'reply') release!(); else handler(step);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  await vi.waitFor(() => expect(panel.textContent).toContain('Credence 72.0%'));
  expect(host.querySelector('.map-detail')).toBe(panel);
  expect(panel.querySelector('#detail-stance')).toBe(slider);
  expect(slider.value).toBe('720');
  expect(panel.scrollTop).toBe(42);
  expect(panel.textContent).toContain('Retract');
  expect(panel.textContent).toContain('Your stance counts now');
  expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
  dispose();
});

it('S631 AC2 F-PAG-4 closes detail by command, question change and disappearance', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let visible = true;
  const [question, setQuestion] = createSignal('q');
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => name === 'api.map' ? { ok: { question: question(), nodes: visible ? [root(500)] : [] } } : name === 'api.inspect-question' ? { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } } : { ok: [] }), on: vi.fn(h => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question={question()} />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  const open = async () => { (host.querySelector('.map-node-card button') as HTMLButtonElement).click(); await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull()); };
  await open();
  (Array.from(host.querySelectorAll('.map-detail button')).find(button => button.textContent === 'Close detail') as HTMLButtonElement).click();
  expect(host.querySelector('.map-detail')).toBeNull();
  await open();
  setQuestion('other');
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).toBeNull());
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  await open();
  visible = false; handler({ type: 'changed' });
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).toBeNull());
});

it('S631 AC1 F-PAG-4 refresh keeps a half-moved slider and focus', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let credence = 500;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => name === 'api.map' ? { ok: { question: 'q', nodes: [root(credence)] } } : name === 'api.inspect-question' ? { ok: { id: args.node, base: 500, credence, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } } : { ok: [] }), on: vi.fn(h => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail') as HTMLElement;
  const slider = panel.querySelector('#detail-stance') as HTMLInputElement;
  slider.focus(); slider.value = '630'; slider.dispatchEvent(new Event('input', { bubbles: true }));
  credence = 610; handler({ type: 'changed' });
  await vi.waitFor(() => expect(panel.textContent).toContain('Credence 61.0%'));
  expect(host.querySelector('.map-detail')).toBe(panel);
  expect(document.activeElement).toBe(slider);
  expect(slider.value).toBe('630');
});

it('S631 P1.6 keeps open detail through a lens change and closes it on a space change', async () => {
  const [space, setSpace] = createSignal('demo');
  const call = vi.fn(async (name: string, args: { node?: string; lens?: { voices: string } }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root(500)] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: args.lens?.voices === 'agents' ? 350 : 500, credence: args.lens?.voices === 'agents' ? 625 : 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space={space()} question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail');
  const voices = host.querySelector<HTMLSelectElement>('select[aria-label="Voices"]')!;
  voices.value = 'agents'; voices.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.waitFor(() => expect(panel?.textContent).toContain('Base 35.0% · Credence 62.5%'));
  expect(host.querySelector('.map-detail')).toBe(panel);
  setSpace('other');
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).toBeNull());
});

it('S631 P1.6 keeps detail open for raise and own-stance retract', async () => {
  let hasStance = true;
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root(500)] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: hasStance ? [stance] : [], arguments: [] } };
    if (name === 'api.retract') hasStance = false;
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail') as HTMLElement;
  const retract = Array.from(panel.querySelectorAll('button')).find(button => button.textContent === 'Retract') as HTMLButtonElement;
  retract.focus(); retract.click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.retract', { space: 'demo', node: 'r', kind: 'deliberation.stance', mode: 'own' }));
  await vi.waitFor(() => expect(panel.textContent).not.toContain('72.0% · stance'));
  expect(host.querySelector('.map-detail')).toBe(panel);
  expect(document.activeElement).toBe(panel);
  const claimText = host.querySelector<HTMLTextAreaElement>('#claim-text')!;
  claimText.value = 'A new claim'; claimText.dispatchEvent(new Event('input', { bubbles: true }));
  (claimText.closest('form')!.querySelector('button[type="submit"]') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('api.raise-claim', { space: 'demo', question: 'q', text: 'A new claim', target: null, polarity: null, mode: 'own' }));
  expect(host.querySelector('.map-detail')).toBe(panel);
});

it('S631 P1.6 shows the stance note once for taken work and for the form beside detail', async () => {
  let release: (() => void) | undefined;
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root(500)] } };
    if (name === 'api.worklist') return { ok: [{ kind: 'crux', node: 'r', priority: .8, detail: 'Needs your stance' }] };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    if (name === 'api.stance') { await new Promise<void>(resolve => { release = resolve; }); return { ok: 's1' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist button')).not.toBeNull());
  (host.querySelector('.map-worklist button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-taken button')).not.toBeNull());
  const takenButton = Array.from(host.querySelectorAll<HTMLButtonElement>('.map-taken button')).find(button => button.textContent === 'State your stance')!;
  takenButton.focus(); takenButton.click(); takenButton.click();
  await vi.waitFor(() => expect(release).toBeDefined());
  expect(call.mock.calls.filter(([name]) => name === 'api.stance')).toHaveLength(1);
  expect(document.activeElement).toBe(takenButton);
  release!();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-taken [role="status"]')).toHaveLength(1));
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const node = host.querySelector<HTMLSelectElement>('#stance-node')!;
  node.value = 'r'; node.dispatchEvent(new Event('change', { bubbles: true }));
  const formButton = node.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  release = undefined;
  formButton.focus(); formButton.click(); formButton.click();
  await vi.waitFor(() => expect(release).toBeDefined());
  expect(call.mock.calls.filter(([name]) => name === 'api.stance')).toHaveLength(2);
  expect(document.activeElement).toBe(formButton);
  release!();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-participate [role="status"]')).toHaveLength(1));
  expect(host.querySelectorAll('.map-detail [role="status"]')).toHaveLength(0);
});

it('S631 P1.3 falls back to this refresh summary when its first detail read fails', async () => {
  let handler: (event: { type: string }) => void = () => {};
  let changed = false;
  let readCount = 0;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root(changed ? 630 : 500)] } };
    if (name === 'api.inspect-question') {
      readCount++;
      if (changed && readCount === 3) return { err: 'temporary read failure' };
      return { ok: { id: args.node, base: 500, credence: changed ? 630 : 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] } };
    }
    return { ok: [] };
  }), on: vi.fn(h => { handler = h; }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail');
  changed = true; handler({ type: 'changed' });
  await vi.waitFor(() => expect(panel?.textContent).toContain('Credence 63.0%'));
  expect(panel?.textContent).not.toContain('could not be updated');
});

it('S631 AC1 F-PAG-4 keeps the detail mounted through the real App refresh path', async () => {
  history.replaceState(null, '', '/?space=demo&question=q');
  const handlers: ((event: typeof events[number]) => void)[] = [];
  let stated = false;
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.identity') return { ok: 'local/deliberation' };
    if (name === 'api.list') return { ok: [{ id: 'q', subject: 's1', title: 'Shade trees', roots: [], creator: 'page', state: 'exploring', budget: { claims: 4, rounds: 1 } }] };
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root(stated ? 720 : 500)] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: stated ? 720 : 500, settled: true, semantics: 'dfquad-1', entries: stated ? [stance] : [], arguments: [] } };
    if (name === 'api.stance') { stated = true; return { ok: 's1' }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn(handler => { handlers.push(handler); }) } as never;
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <App />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  const panel = host.querySelector('.map-detail');
  (Array.from(panel!.querySelectorAll('button')).find(row => row.textContent === 'State your stance') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(panel!.textContent).toContain('Your stance counts now'));
  for (const event of events) handlers.forEach(handler => handler(event));
  await vi.waitFor(() => expect(panel!.textContent).toContain('Credence 72.0%'));
  expect(host.querySelector('.map-detail')).toBe(panel);
  dispose();
  history.replaceState(null, '', '/');
});
