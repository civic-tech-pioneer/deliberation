/** Layout fixture: the real Map with the production CSS inside main, fed by a fake window.watane (design/TECHNICAL.md section 6). */
import { render } from 'solid-js/web';
import Map from '../../src/Map';
import '../../src/styles.css';

const claim = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const edge = (id: string, polarity: string, source: string, target: string) => ({ id, text: '', kind: 'edge', polarity, source, target, credence: 500, settled: true, raised: true });
const longCrux = 'Should the city plant shade trees along every main road, given the costs, the upkeep, the water they need and the consequences for everybody who lives, works and walks there? '.repeat(3).trim();
// Six reply levels nested in one claim card, as in regress_S331_r2.test.tsx.
const nodes = [claim('r', longCrux), ...['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => claim(id, `Level ${i + 1} claim`)),
  edge('e1', 'support', 'a', 'r'), edge('e2', 'attack', 'b', 'e1'), edge('e3', 'attack', 'c', 'e2'), edge('e4', 'support', 'd', 'e3'), edge('e5', 'attack', 'e', 'e4'), edge('e6', 'attack', 'f', 'e5')];
const answers: Record<string, unknown> = { 'api.map': { ok: { question: 'q', nodes } }, 'api.cruxes': { ok: [{ node: 'r', voi: 0.4, sway: 0.3 }] } };
(window as unknown as { watane: unknown }).watane = { call: async (name: string) => answers[name] ?? { ok: [] }, on: () => {} };
render(() => <main><Map identity="local/deliberation" space="s" question="q" /></main>, document.getElementById('root')!);
