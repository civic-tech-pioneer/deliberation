/** S296 real Inspect entry regression, owned by design/TECHNICAL.md section 6. @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

const entry = (provenance: string, kind = 'local/deliberation#deliberation.impression') => ({
  author: 'self', voice: 'agent:local/deliberation', kind, 'per-mille': 500,
  basis: 'assessment', state: 'stated', provenance,
});

async function inspect(space: string, entries: unknown[]) {
  const nodes = [{ id: 'r1', text: 'Yes', kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true }];
  window.watane = { call: vi.fn(async (name: string) => {
    if (name === 'api.map') return { ok: { question: 'q1', nodes } };
    if (name === 'api.answer') return { ok: [{ root: 'r1', 'per-mille': 500, semantics: 'dfquad-1', settled: true, 'judge-disagrees': false }] };
    if (name === 'api.cruxes' || name === 'api.worklist') return { ok: [] };
    if ((name === 'api.inspect' || name === 'api.inspect-question')) return { ok: { id: 'r1', base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries, arguments: [] } };
    return { ok: null };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space={space} question="q1" />, host);
  const find = () => Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Inspect');
  await vi.waitFor(() => expect(find()).toBeDefined());
  (find() as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  return host.querySelector('.map-detail')?.textContent ?? '';
}

it('regress_S296_real_jev_judge_entry_gets_its_label', async () => {
  // F-JDG-3 (part): the assertions below pin this behavior.
  const text = await inspect('default', [entry('local/deliberation:default:judge:jev;request:d-3f16b7;participant:page')]);
  expect(text).toContain('Jev judged for a participant');
  expect(text).not.toContain('local/deliberation:default:judge:jev;');
});

it('regress_S296_capability_own_entry_named_as_capability', async () => {
  const text = await inspect('default', [entry('local/deliberation:default:caller:local/deliberation;operation:raise-claim', 'local/deliberation#deliberation.raise')]);
  expect(text).toContain('Deliberation (Capability)');
  expect(text).toContain('Raised by Deliberation (Capability)');
  expect(text).not.toContain('selfAgent voice');
});

it('s296_ac1_labels_read_the_source_after_capability_and_space', async () => {
  const text = await inspect('street-demo', [
    entry('local/deliberation:street-demo:recorded'),
    entry('local/deliberation:street-demo:judge:jev;request:r1;participant:page'),
    { ...entry('local/deliberation:street-demo:caller:alice;role-result:escaped%3Bjudge:jev%3Brecorded'), author: 'alice', voice: 'person:alice' },
  ]);
  expect(text).toContain('Recorded demo replay');
  expect(text).toContain('Jev judged for a participant');
  expect(text).toContain('Role result recorded by Deliberation');
  expect(text).not.toContain('judge (Jev) for participant');
});

it('s296_ac1_person_stance_in_capability_voice_is_not_named_as_capability', async () => {
  const text = await inspect('default', [entry('local/deliberation:default:caller:alice;operation:stance', 'local/deliberation#deliberation.stance')]);
  expect(text).not.toContain('Deliberation (Capability)');
  expect(text).toContain('aliceAgent voice');
});
