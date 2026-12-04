/** The node detail's "What proposals became" section: each proposal made on a node, its side and its outcome in words; owned by design/TECHNICAL.md section 6. */
import { createEffect, createSignal, For, Show } from 'solid-js';
import { readableError } from './readableError';

export type ProposalRecord = { round: number; proposer: string; text: string; polarity: 'support' | 'attack'; outcome: string; node: string | null; note: string };

const OUTCOMES: Record<string, string> = {
  add: 'added', duplicate: 'duplicate of', replace: 'replaced', merge: 'merged into', refine: 'refined',
  'other-side': 'added on the other side', undercut: 'undercuts', drop: 'dropped',
};
/** The outcome in words; an outcome this page does not know is shown as it came. */
export const outcomeWords = (outcome: string) => OUTCOMES[outcome] ?? outcome;
/** A governed role name in words: `proposer-2` is "Proposer 2". */
export const roleWords = (role: string) => role.replace(/^(\w)/, first => first.toUpperCase()).replace(/-(\d+)$/, ' $1');

export default function Proposals(props: { node: string; load: (node: string) => Promise<ProposalRecord[]>; present: (id: string) => string; onOpen: (node: string) => void }) {
  const [rows, setRows] = createSignal<ProposalRecord[] | null>(null);
  const [error, setError] = createSignal('');
  createEffect(() => {
    const node = props.node;
    setRows(null); setError('');
    props.load(node).then(
      value => { if (node === props.node) setRows(Array.isArray(value) ? value : []); },
      reason => { if (node === props.node) setError(readableError(reason)); },
    );
  });
  return <section class="map-proposals" aria-label="What proposals became"><h4>What proposals became</h4>
    <Show when={error()}><p role="alert">{error()}</p></Show>
    <Show when={!error() && rows() !== null && rows()!.length === 0}><p>No proposals were sorted here yet.</p></Show>
    <Show when={!error() && rows() && rows()!.length > 0}><ul class="map-proposal-list"><For each={rows()!}>{row => <li>
      <span class="map-proposal-who">{roleWords(row.proposer)} · {row.polarity === 'attack' ? 'against' : 'for'}</span> <q>{row.text}</q> <span class="map-proposal-outcome">→ {outcomeWords(row.outcome)}</span>
      <Show when={row.node}>{target => <> <button class="map-link" title={props.present(target())} onClick={() => props.onOpen(target())}>{props.present(target())}</button></>}</Show>
      <Show when={row.note}><small class="map-proposal-note"> {row.note}</small></Show>
    </li>}</For></ul></Show>
  </section>;
}
