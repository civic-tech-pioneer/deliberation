/** Browser journey fixture using the real Map and C4 calls (design/TECHNICAL.md section 6). */
import { render } from 'solid-js/web';
import App from '../../src/App';
import '../../src/styles.css';

const root = { id: 'root', text: 'Plant shade trees?', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const imported = { id: 'claim-1', text: 'Shade cools the street', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: false };
const confirmed = () => localStorage.getItem('journey-confirmed') === 'yes';
let record: unknown = null;
const calls: { name: string; args: unknown }[] = [];
const entry = (state: string) => ({ author: 'self', voice: state === 'draft' ? 'agent:local/deliberation' : 'self', kind: 'local/deliberation#deliberation.stance', 'per-mille': 700, basis: 'opinion', state, provenance: state === 'draft' ? 'local/deliberation:journey:caller:agent:research;operation:stance' : 'agent-assisted:research' });
(window as unknown as { journey: unknown }).journey = {
  calls,
};
(window as unknown as { watane: unknown }).watane = {
  on: () => {},
  call: async (name: string, args: unknown) => {
    calls.push({ name, args });
    const node = (args as { node?: string }).node;
    if (name === 'api.identity') return { ok: 'local/deliberation' };
    if (name === 'api.list') return { ok: [{ id: 'q', subject: 's', title: 'Plant shade trees?', roots: ['root'], creator: 'page', state: 'exploring', budget: { claims: 60, rounds: 1 } }] };
    if (name === 'api.map') return { ok: { question: 'q', nodes: [{ ...root, credence: confirmed() ? 700 : 500 }] } };
    if (name === 'api.answer') return { ok: [{ root: 'root', 'per-mille': confirmed() ? 700 : 500, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.worklist') return { ok: confirmed() ? [] : [{ kind: 'confirm', node: 'root', priority: 1, detail: 'Confirm draft' }] };
    if (name === 'api.inspect-question') return { ok: { id: node, base: 500, credence: node === 'root' && confirmed() ? 700 : 500, settled: true, semantics: 'dfquad-1', entries: node === 'root' ? [entry(confirmed() ? 'stated' : 'draft')] : [{ author: 'self', voice: 'agent:local/deliberation', kind: 'local/deliberation#deliberation.raise', 'per-mille': 500, basis: 'opinion', state: 'draft', provenance: 'local/deliberation:journey:caller:page;operation:transcript:t1;turn:1;speaker:Alice' }], arguments: [] } };
    if (name === 'api.import-transcript') { record = { id: 't1', lines: [{ turn: 1, speaker: 'Alice', text: null, claims: ['Shade cools the street'], nodes: ['claim-1'] }], rejected: [] }; return { ok: record }; }
    if (name === 'api.transcripts') return { ok: record ? [record] : [] };
    if (name === 'api.transcript-nodes') return { ok: record ? [{ id: 'claim-1', text: imported.text, kind: 'claim' }] : [] };
    return { ok: [] };
  },
};
render(() => <App />, document.getElementById('root')!);
