/** Browser journey fixture using the real Map and C4 calls (design/TECHNICAL.md section 6). */
import { render } from 'solid-js/web';
import Map from '../../src/Map';
import '../../src/styles.css';

const root = { id: 'root', text: 'Plant shade trees?', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const imported = { id: 'claim-1', text: 'Shade cools the street', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: false };
let confirmed = localStorage.getItem('journey-confirmed') === 'yes';
let record: unknown = null;
const calls: { name: string; args: unknown }[] = [];
const listeners: ((event: { type: string }) => void)[] = [];
const entry = (state: string) => ({ author: 'self', voice: state === 'draft' ? 'agent:local/deliberation' : 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 700, basis: 'opinion', state, provenance: state === 'draft' ? 'local/deliberation:journey:caller:page;operation:stance' : 'agent-assisted:page' });
(window as unknown as { journey: unknown }).journey = {
  calls,
  confirm: () => { confirmed = true; localStorage.setItem('journey-confirmed', 'yes'); listeners.forEach(listener => listener({ type: 'changed' })); },
};
(window as unknown as { watane: unknown }).watane = {
  on: (listener: (event: { type: string }) => void) => listeners.push(listener),
  call: async (name: string, args: unknown) => {
    calls.push({ name, args });
    const node = (args as { node?: string }).node;
    if (name === 'api.map') return { ok: { question: 'q', nodes: [root, ...(record ? [imported] : [])] } };
    if (name === 'api.answer') return { ok: [{ root: 'root', 'per-mille': confirmed ? 700 : 500, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.worklist') return { ok: confirmed ? [] : [{ kind: 'confirm', node: 'root', priority: 1, detail: 'Confirm draft' }] };
    if (name === 'api.inspect') return { ok: { id: node, base: 500, credence: node === 'root' && confirmed ? 700 : 500, settled: true, semantics: 'dfquad-1', entries: node === 'root' ? [entry(confirmed ? 'stated' : 'draft')] : [{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:journey:caller:page;operation:transcript:t1;turn:1;speaker:Alice' }], arguments: [] } };
    if (name === 'api.import-transcript') { record = { id: 't1', lines: [{ turn: 1, speaker: 'Alice', text: null, claims: ['Shade cools the street'], nodes: ['claim-1'] }], rejected: [] }; return { ok: record }; }
    if (name === 'api.transcripts') return { ok: record ? [record] : [] };
    if (name === 'api.transcript-nodes') return { ok: record ? [{ id: 'claim-1', text: imported.text, kind: 'claim' }] : [] };
    return { ok: [] };
  },
};
render(() => <main><Map space="journey" question="q" /></main>, document.getElementById('root')!);
