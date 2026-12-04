/** The exploration panel: the "now" line, the queue with a steer per node, why exploration stopped and the budget used; owned by design/TECHNICAL.md sections 4 and 6. */
import { createUniqueId, For, Show } from 'solid-js';

export type Steer = 'auto' | 'expand' | 'stop';
export type QueueItem = { node: string; voi: number; rounds: number; priority: number; steer: Steer };
export type Exploration = { state: string; now: string | null; next: string | null; queue: QueueItem[]; stopped: string | null; 'claims-used': number; 'rounds-used': number; budget: { claims: number; rounds: number }; threshold: number };

/** A plain `exploration` record, or null for anything else (an older backend, a test double). */
export const asExploration = (value: unknown): Exploration | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && Array.isArray((value as Exploration).queue) && typeof (value as Exploration).budget === 'object' ? value as Exploration : null;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** The one line that says what exploration does now, or why it stopped (F-SHW-D5, F-EXP-7). */
export const nowLine = (value: Exploration, present: (id: string) => string): string => {
  if (value.now) return `Now exploring ${present(value.now)}`;
  if (value.stopped === 'creator') return 'Stopped by the creator';
  if (value.stopped === 'budget') return value['rounds-used'] >= value.budget.rounds
    ? `Stopped: budget spent (${value['rounds-used']} of ${plural(value.budget.rounds, 'round', 'rounds')})`
    : `Stopped: budget spent (${value['claims-used']} of ${plural(value.budget.claims, 'claim', 'claims')})`;
  if (value.stopped === 'threshold') return `Stopped: nothing left above the threshold (value of information below ${value.threshold})`;
  if (value.state === 'paused') return 'Paused';
  if (value.next) return `Next: ${present(value.next)}`;
  return 'Waiting for the next round';
};

const SHOWN = 10;
export default function Explore(props: { value: Exploration; present: (id: string) => string; busy: boolean; onSteer: (node: string, mode: Steer) => void }) {
  const id = createUniqueId();
  const shown = () => props.value.queue.filter((item, index) => index < SHOWN || item.steer !== 'auto');
  return <section class="map-explore" aria-labelledby={`explore-${id}`}><h3 id={`explore-${id}`}>Exploration</h3>
    <p class="map-now" role="status">{nowLine(props.value, props.present)}</p>
    <p class="map-budget">Rounds {props.value['rounds-used']} of {props.value.budget.rounds} · Claims {props.value['claims-used']} of {props.value.budget.claims}</p>
    <Show when={props.value.queue.length} fallback={<p class="map-empty">No claims to explore yet.</p>}>
      <h4>Queue, by value of information</h4>
      <ol class="map-queue"><For each={shown()}>{item => <li classList={{ 'map-queue-next': item.node === props.value.next, 'map-queue-now': item.node === props.value.now }}>
        <span class="map-clamp" title={props.present(item.node)}>{props.present(item.node)}</span>
        <small>VoI {item.voi.toFixed(2)} · priority {item.priority.toFixed(2)} · {plural(item.rounds, 'round', 'rounds')}{item.node === props.value.now ? ' · now' : item.node === props.value.next ? ' · next' : ''}</small>
        <fieldset class="map-steer" disabled={props.busy}><legend class="kit-sr">Steer {props.present(item.node)}</legend>
          <For each={['auto', 'expand', 'stop'] as Steer[]}>{mode => <label><input type="radio" name={`steer-${id}-${item.node}`} value={mode} checked={item.steer === mode} onChange={() => props.onSteer(item.node, mode)} />{mode === 'auto' ? 'Auto' : mode === 'expand' ? 'Expand' : 'Stop'}</label>}</For>
        </fieldset>
      </li>}</For></ol>
      <Show when={props.value.queue.length > shown().length}><p class="map-empty">and {props.value.queue.length - shown().length} more below the line</p></Show>
    </Show>
  </section>;
}
