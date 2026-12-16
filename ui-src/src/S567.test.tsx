/** S567 question switch regressions, owned by design/map/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

const node = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const detail = (id: string) => ({ id, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [], arguments: [] });

it('ac1_196_p2_1_drops_late_inspect_after_question_switch', async () => {
  let aReads = 0;
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const call = vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: args.question === 'qa' ? [node('a', 'Alpha claim')] : [node('b', 'Beta claim')] } };
    if (name === 'api.inspect') { if (args.node === 'a' && ++aReads === 2) await held; return { ok: detail(args.node!) }; }
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.textContent).toContain('Alpha claim'));
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(aReads).toBe(2));
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  release();
  await new Promise(resolve => setTimeout(resolve, 20));
  expect(host.querySelector('.map-detail')).toBeNull();
  dispose();
});

it('ac2_196_p2_2_clears_taken_work_after_question_switch', async () => {
  window.watane = { call: vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', args.question === 'qa' ? 'Alpha claim' : 'Beta claim')] } };
    if (name === 'api.worklist') return { ok: args.question === 'qa' ? [{ kind: 'crux', node: 'a', priority: 1, detail: 'Check' }] : [] };
    if (name === 'api.inspect') return { ok: detail(args.node!) };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-worklist button')).not.toBeNull());
  (host.querySelector('.map-worklist button') as HTMLButtonElement).click();
  expect(host.querySelector('.map-taken')).not.toBeNull();
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  expect(host.querySelector('.map-taken')).toBeNull();
  dispose();
});

it('ac2_196_p2_2_clears_transcript_selection_after_question_switch', async () => {
  window.watane = { call: vi.fn(async (name: string, args: { question?: string; node?: string }) => {
    if (name === 'api.map') return { ok: { question: args.question, nodes: [node(args.question === 'qa' ? 'a' : 'b', args.question === 'qa' ? 'Alpha claim' : 'Beta claim')] } };
    if (name === 'api.transcripts') return { ok: args.question === 'qa' ? [{ id: 'ta', lines: [{ turn: 1, speaker: 'Alice', text: 'Alpha', claims: ['a'], nodes: ['a'] }], rejected: [] }] : [] };
    if (name === 'api.inspect') return { ok: detail(args.node!) };
    return { ok: [] };
  }), on: vi.fn() } as never;
  const [question, setQuestion] = createSignal('qa');
  const host = document.createElement('div'); document.body.append(host);
  const dispose = render(() => <Map space="pool" question={question()} />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-transcript button[aria-pressed]')).not.toBeNull());
  (host.querySelector('.map-transcript button[aria-pressed]') as HTMLButtonElement).click();
  expect(host.querySelector('.map-transcript button[aria-pressed=true]')).not.toBeNull();
  setQuestion('qb');
  await vi.waitFor(() => expect(host.textContent).toContain('Beta claim'));
  setQuestion('qa');
  await vi.waitFor(() => expect(host.querySelector('.map-transcript button[aria-pressed]')).not.toBeNull());
  expect(host.querySelector('.map-transcript button[aria-pressed=true]')).toBeNull();
  dispose();
});
