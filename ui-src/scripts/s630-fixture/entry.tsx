/** S630 review screenshots use the real Map and production CSS with controlled C4 results (TECHNICAL 6). */
import { render } from 'solid-js/web';
import Map from '../../src/Map';
import '../../src/styles.css';

const scenario = new URLSearchParams(location.search).get('case') ?? 'stance';
const root = { id: 'r', text: 'Plant shade trees along Main Street', kind: 'claim', polarity: null, source: null, target: null, credence: ['stance', 'older-draft'].includes(scenario) ? 760 : 500, settled: true, raised: true };
const raised = { id: 'c', text: 'Shade trees cool the sidewalk', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true };
const kind = (suffix: string) => `local/deliberation#deliberation.${suffix}`;
const entry = (voice: string, suffix: string, value: number, state: string, source: string) => ({ author: 'self', voice, kind: kind(suffix), 'per-mille': value, basis: 'opinion', state, provenance: `local/deliberation:demo:${source}` });
const stance = entry('self', 'stance', 760, 'stated', 'caller:page;operation:stance');
const raise = entry('self', 'raise', 500, 'stated', 'caller:page;operation:raise-claim;question:q');
const oldRaise = entry('agent:local/deliberation', 'raise', 500, 'stated', 'caller:page;operation:raise-claim;question:q');
const oldPageDraft = entry('agent:local/deliberation', 'stance', 300, 'draft', 'caller:page;operation:stance');
const agentDraft = entry('agent:local/deliberation', 'stance', 300, 'draft', 'caller:agent:research;operation:stance');
const details: Record<string, unknown[]> = {
  r: ['stance', 'retract-stance'].includes(scenario) ? [stance] : scenario === 'draft' ? [agentDraft] : ['old-raise', 'retract-raise'].includes(scenario) ? [oldRaise] : scenario === 'older-draft' ? [stance, oldPageDraft] : [],
  c: [raise],
};
(window as unknown as { watane: unknown }).watane = {
  on: () => {},
  call: async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: scenario === 'raise' ? [root, raised] : [root] } };
    if (name === 'api.answer') return { ok: [{ root: 'r', 'per-mille': root.credence, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.cruxes') return { ok: [{ node: 'r', voi: 0.3, sway: 0.4 }] };
    if (name === 'api.worklist') return { ok: ['draft', 'older-draft'].includes(scenario) ? [{ kind: 'confirm', node: 'r', priority: 1, detail: 'Confirm this draft on the attitudes page' }] : [] };
    if (name === 'api.inspect-question' || name === 'api.inspect') return { ok: { id: args.node, base: ['stance', 'older-draft'].includes(scenario) ? 760 : 500, credence: args.node === 'r' ? root.credence : 500, settled: true, semantics: 'dfquad-1', entries: details[args.node ?? ''] ?? [], arguments: [] } };
    if (name === 'api.stance-target') return { ok: { subject: 'local/deliberation#deliberation.claim:1', kind: kind('stance') } };
    if (scenario === 'refused' && name === 'api.stance') return { err: 'self_state_not_granted' };
    if (scenario === 'retract-stance' && name === 'api.retract') return { err: 'page_stance_not_found' };
    if (scenario === 'retract-raise' && name === 'api.retract') return { err: 'page_raise_not_found' };
    return { ok: [] };
  },
};
render(() => <main><Map identity="local/deliberation" space={scenario === 'shared-draft' ? 'shared:demo' : 'demo'} question="q" /></main>, document.getElementById('root')!);
