/** Shared capability presentation components, owned by design/TECHNICAL.md section 6. */
import { createEffect, createMemo, createSignal, createUniqueId, For, on, onCleanup, onMount, Show, type JSX } from 'solid-js';
import './tokens.css';
import geistLicence from './fonts/Geist-OFL.txt?url';
import spaceMonoLicence from './fonts/SpaceMono-OFL.txt?url';

export type Lens = { voices: 'people' | 'agents' | 'both' | 'people-first'; basis: 'opinion' | 'assessment' | 'both' };
export type WorkItem = { id?: string; subject: string; need: string; reason: string; priority: number; claim?: { expires: number } };
export type AttitudeRow = { subject: string; author: string; voice: string; basis: string; state: string; provenance: string; history?: string };
export type AggregateNode = { id: string; label: string; reads: string[]; value?: number; previous?: number; note?: string };
export type Flow = { key: string; from: string; to: string };
export type LegendEntry = { term: string; meaning: string; mark?: JSX.Element };

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const nextFrame = (step: (now: number) => void) => typeof requestAnimationFrame === 'function' ? requestAnimationFrame(step) : window.setTimeout(() => step(performance.now()), 16);
const cancelFrame = (handle: number | undefined) => { if (handle === undefined) return; if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle); clearTimeout(handle); };
/** A number that glides to each new target in about 600 ms (ease-out), from `start` on first render; it jumps under reduced motion. */
function createTween(target: () => number, start: number | undefined, duration = 600): () => number {
  const [shown, setShown] = createSignal(start ?? target());
  let handle: number | undefined;
  createEffect(on(target, to => {
    cancelFrame(handle);
    const from = shown();
    if (reducedMotion() || from === to || !Number.isFinite(from)) { setShown(to); return; }
    const began = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - began) / duration));
      setShown(progress >= 1 ? to : from + (to - from) * (1 - (1 - progress) ** 3));
      if (progress < 1) handle = nextFrame(step);
    };
    handle = nextFrame(step);
  }));
  onCleanup(() => cancelFrame(handle));
  return shown;
}

export function Subject(props: { id: string; title: string }) {
  return <span class="kit-subject"><strong>{props.title}</strong> <small>{props.id}</small></span>;
}
export function VoiceMark(props: { voice: string; decorative?: boolean }) {
  const agent = () => props.voice.startsWith('agent:');
  return <span class={`kit-voice-mark ${agent() ? 'kit-voice-mark-agent' : 'kit-voice-mark-person'}`} role={props.decorative ? undefined : 'img'} aria-label={props.decorative ? undefined : agent() ? 'Agent voice' : 'Person voice'} aria-hidden={props.decorative ? 'true' : undefined} />;
}
export function AuthorVoice(props: { author: string; voice: string }) {
  return <span class="kit-voice"><VoiceMark voice={props.voice} decorative /><span><strong>{props.author}</strong><small>{props.voice.startsWith('agent:') ? 'Agent voice' : 'Person'}{props.voice ? ` · ${props.voice}` : ''}</small></span></span>;
}
export function LensSwitch(props: Lens & { onChange: (lens: Lens) => void }) {
  return <fieldset class="kit-lens"><legend>Lens</legend>
    <label>Voices <select aria-label="Voices" value={props.voices} onChange={event => props.onChange({ voices: event.currentTarget.value as Lens['voices'], basis: props.basis })}><option value="both">People and agents</option><option value="people">People</option><option value="agents">Agents</option><option value="people-first">People first</option></select></label>
    <label>Basis <select aria-label="Basis" value={props.basis} onChange={event => props.onChange({ voices: props.voices, basis: event.currentTarget.value as Lens['basis'] })}><option value="both">Opinions and assessments</option><option value="opinion">Opinions</option><option value="assessment">Assessments</option></select></label>
  </fieldset>;
}
export function Worklist(props: { items: WorkItem[]; onTake: (item: WorkItem) => void | Promise<void>; emptyMessage?: string }) {
  const [now, setNow] = createSignal(Date.now());
  const [pending, setPending] = createSignal<string | undefined>();
  const [taken, setTaken] = createSignal<string | undefined>();
  const [failure, setFailure] = createSignal<{ id: string; message: string } | undefined>();
  createEffect(() => {
    const expires = props.items.map(item => item.claim?.expires).filter((value): value is number => value !== undefined && value > now());
    if (!expires.length) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(1, Math.min(...expires) - now() + 1));
    onCleanup(() => clearTimeout(timer));
  });
  const key = (item: WorkItem) => item.id ?? item.subject;
  const take = async (item: WorkItem) => {
    const id = key(item);
    if (pending() || item.claim && item.claim.expires > now()) return;
    setPending(id); setFailure(undefined);
    try { await props.onTake(item); setTaken(id); }
    catch (error) { setFailure({ id, message: error instanceof Error ? error.message : String(error) }); }
    finally { setPending(undefined); }
  };
  return <aside class="kit-worklist" aria-label="Worklist"><h2>Worklist</h2><Show when={props.items.length === 0 && props.emptyMessage}><p>{props.emptyMessage}</p></Show><ul><For each={props.items}>{item => <li><strong>{item.subject}</strong> · {item.need}<p>{item.reason}</p><small>Priority {item.priority}</small> <button disabled={!!pending() || !!(item.claim && item.claim.expires > now())} onClick={() => void take(item)}>{item.claim && item.claim.expires > now() ? 'Taken' : pending() === key(item) ? 'Taking…' : 'Take item'}</button><Show when={taken() === key(item) && (!item.claim || item.claim.expires > now())}><span role="status">Taken</span></Show><Show when={failure()?.id === key(item)}><p role="alert">{failure()?.message}</p></Show></li>}</For></ul></aside>;
}
export function Provenance(props: { capability: string; source: string; voice?: string }) {
  return <details class="kit-provenance"><summary>Provenance</summary><p><Show when={props.voice}>{voice => <VoiceMark voice={voice()} />}</Show> <span>{props.capability}: {props.source}</span></p></details>;
}
export function AttitudeTable(props: { rows: AttitudeRow[]; sortable?: boolean; subjectHeading?: string }) {
  const [order, setOrder] = createSignal<'none' | 'ascending' | 'descending'>('none');
  const rows = createMemo(() => {
    if (!props.sortable || order() === 'none') return props.rows;
    const sorted = [...props.rows].sort((a, b) => a.author.localeCompare(b.author) || a.voice.localeCompare(b.voice));
    return order() === 'ascending' ? sorted : sorted.reverse();
  });
  return <div class="kit-table-scroll"><table><caption>Attitudes</caption><thead><tr><th>{props.subjectHeading ?? 'Subject'}</th>
    <th aria-sort={props.sortable ? order() : undefined}><Show when={props.sortable} fallback="Author and voice">
      <button type="button" class="kit-sort" onClick={() => setOrder(order() === 'ascending' ? 'descending' : 'ascending')}>Author and voice<span class="kit-sr">, sort by author</span><span aria-hidden="true">{order() === 'ascending' ? '↑' : order() === 'descending' ? '↓' : '↕'}</span></button>
    </Show></th><th>Basis</th><th>State</th><th>Provenance</th><th>History</th></tr></thead><tbody><For each={rows()}>{row => <tr><td>{row.subject}</td><td><AuthorVoice author={row.author} voice={row.voice} /></td><td>{row.basis}</td><td>{row.state}</td><td>{row.provenance}</td><td>{row.history ?? '—'}</td></tr>}</For></tbody></table></div>;
}
/** A number that glides from its previous reading (F-SHW-2) and, given rows, opens the attitudes behind it (F-SHW-3). */
export function AggregateValue(props: { value: number; previous?: number; label: string; rows?: AttitudeRow[]; format?: (value: number) => string }) {
  const shown = createTween(() => props.value, props.previous);
  const format = (value: number) => props.format ? props.format(value) : Number.isInteger(props.value) ? String(Math.round(value)) : value.toFixed(2);
  const [open, setOpen] = createSignal(false);
  const id = createUniqueId();
  const number = () => <><span class="kit-value-number" aria-hidden="true">{format(shown())}</span><span class="kit-sr">{props.label}: {format(props.value)}</span></>;
  return <Show when={props.rows} fallback={<span class="kit-value">{number()}</span>}>{rows => <span class="kit-value kit-value-open">
    <button type="button" class="kit-value-toggle" aria-expanded={open()} aria-controls={`kit-value-${id}`} onClick={() => setOpen(!open())}>{number()}<small>{rows().length === 1 ? '1 attitude' : `${rows().length} attitudes`}</small></button>
    <div id={`kit-value-${id}`} class="kit-value-detail" hidden={!open()}><Show when={open()}><AttitudeTable rows={rows()} /></Show></div>
  </span>}</Show>;
}
const legendEntries = (): LegendEntry[] => [
  { term: 'Person', meaning: 'A participant’s own attitude. Round mark.', mark: <VoiceMark voice="self" decorative /> },
  { term: 'Agent voice', meaning: 'An agent stating in its own labelled voice, with its participant behind it. Dashed square.', mark: <VoiceMark voice="agent:" decorative /> },
  { term: 'Opinion', meaning: 'What its author thinks or prefers.', mark: <span class="kit-tag">opinion</span> },
  { term: 'Assessment', meaning: 'A judgement made as a judge, of a fact or a quality.', mark: <span class="kit-tag">assessment</span> },
  { term: 'Draft', meaning: 'An agent’s proposal in its participant’s name. It counts only after the participant confirms it.', mark: <span class="kit-tag kit-tag-draft">draft</span> },
  { term: 'Stated', meaning: 'An attitude that counts in the aggregates.', mark: <span class="kit-tag">stated</span> },
];
/** A disclosure that explains the marks (F-SHW-7); Escape closes it. A capability appends its own entries. */
export function Legend(props: { entries?: LegendEntry[] }) {
  const [open, setOpen] = createSignal(false);
  const id = `kit-legend-${createUniqueId()}`;
  let toggle: HTMLButtonElement | undefined;
  return <div class="kit-legend" onKeyDown={event => { if (event.key === 'Escape' && open()) { event.stopPropagation(); setOpen(false); toggle?.focus(); } }}>
    <button ref={toggle} type="button" class="kit-legend-toggle" aria-expanded={open()} aria-controls={id} onClick={() => setOpen(!open())}>How to read this</button>
    <div id={id} class="kit-legend-panel" role="region" aria-label="How to read this" hidden={!open()}><dl>
      <For each={[...legendEntries(), ...(props.entries ?? [])]}>{entry => <div class="kit-legend-entry"><dt>{entry.mark}<span>{entry.term}</span></dt><dd>{entry.meaning}</dd></div>}</For>
    </dl></div>
  </div>;
}
type Point = { x: number; y: number };
const edgePath = (from: DOMRect, to: DOMRect, origin: DOMRect) => {
  const across = to.left >= from.right - 1;
  const a: Point = across ? { x: from.right - origin.left, y: from.top + from.height / 2 - origin.top } : { x: from.left + from.width / 2 - origin.left, y: from.bottom - origin.top };
  const b: Point = across ? { x: to.left - origin.left, y: to.top + to.height / 2 - origin.top } : { x: to.left + to.width / 2 - origin.left, y: to.top - origin.top };
  const bend = across ? (b.x - a.x) / 2 : (b.y - a.y) / 2;
  return across ? `M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${b.x - bend} ${b.y}, ${b.x} ${b.y}` : `M ${a.x} ${a.y} C ${a.x} ${a.y + bend}, ${b.x} ${b.y - bend}, ${b.x} ${b.y}`;
};
/** The aggregates as a graph (F-SHW-6): layers by read depth, the read ids that are not nodes as inputs, an edge per read.
    A new `flows` key sends a dot along its edge into its node; a selected node is `aria-pressed`. */
export function InsideView(props: { nodes: AggregateNode[]; selected?: string; onSelect?: (id: string) => void; flows?: Flow[]; inputLabel?: (id: string) => string }) {
  const byId = createMemo(() => new Map(props.nodes.map(node => [node.id, node])));
  const layers = createMemo(() => {
    const depth = new Map<string, number>();
    const visit = (id: string, path: Set<string>): number => {
      const node = byId().get(id);
      if (!node) return 0;
      const known = depth.get(id);
      if (known !== undefined) return known;
      if (path.has(id)) return 1;
      path.add(id);
      const value = 1 + Math.max(0, ...node.reads.map(read => visit(read, path)));
      path.delete(id);
      depth.set(id, value);
      return value;
    };
    props.nodes.forEach(node => visit(node.id, new Set()));
    const inputs = [...new Set(props.nodes.flatMap(node => node.reads.filter(read => !byId().has(read))))];
    const out: string[][] = [inputs];
    props.nodes.forEach(node => { const at = depth.get(node.id) ?? 1; while (out.length <= at) out.push([]); out[at].push(node.id); });
    return out.filter(layer => layer.length);
  });
  const edges = createMemo(() => props.nodes.flatMap(node => node.reads.map(read => `${read}->${node.id}`)));
  const label = (id: string) => byId().get(id)?.label ?? (props.inputLabel ? props.inputLabel(id) : id);
  const elements = new Map<string, HTMLElement>();
  let graph: HTMLDivElement | undefined;
  const [paths, setPaths] = createSignal<Record<string, string>>({});
  const measure = () => {
    if (!graph) return;
    const origin = graph.getBoundingClientRect();
    const next: Record<string, string> = {};
    for (const node of props.nodes) for (const read of node.reads) {
      const from = elements.get(read); const to = elements.get(node.id);
      if (from && to) next[`${read}->${node.id}`] = edgePath(from.getBoundingClientRect(), to.getBoundingClientRect(), origin);
    }
    setPaths(next);
  };
  createEffect(on(layers, () => queueMicrotask(measure)));
  onMount(() => {
    measure();
    if (typeof ResizeObserver === 'function' && graph) { const observer = new ResizeObserver(measure); observer.observe(graph); onCleanup(() => observer.disconnect()); }
    else { window.addEventListener('resize', measure); onCleanup(() => window.removeEventListener('resize', measure)); }
  });
  const [dots, setDots] = createSignal<{ key: string; edge: string }[]>([]);
  const [live, setLive] = createSignal<Record<string, number>>({});
  const [pulsing, setPulsing] = createSignal<Record<string, number>>({});
  const bump = (set: typeof setLive, key: string, by: number) => set(current => { const next = { ...current, [key]: (current[key] ?? 0) + by }; if (next[key] <= 0) delete next[key]; return next; });
  const timers = new Set<number>();
  onCleanup(() => timers.forEach(timer => clearTimeout(timer)));
  let seen: Set<string> | null = null;
  createEffect(on(() => props.flows, flows => {
    const list = flows ?? [];
    if (seen === null) { seen = new Set(list.map(flow => flow.key)); return; }
    const fresh = list.filter(flow => !seen?.has(flow.key));
    fresh.forEach(flow => seen?.add(flow.key));
    if (reducedMotion()) return;
    for (const flow of fresh) {
      const edge = `${flow.from}->${flow.to}`;
      setDots(current => [...current, { key: flow.key, edge }]);
      bump(setLive, edge, 1); bump(setPulsing, flow.to, 1);
      const timer = window.setTimeout(() => { timers.delete(timer); setDots(current => current.filter(dot => dot.key !== flow.key)); bump(setLive, edge, -1); bump(setPulsing, flow.to, -1); }, 1000);
      timers.add(timer);
    }
  }));
  const content = (node: AggregateNode) => <>
    <span class="kit-node-label" title={node.label}>{node.label}</span>
    <Show when={node.value !== undefined}><AggregateValue label={node.label} value={node.value ?? 0} previous={node.previous} /></Show>
    <Show when={node.note}><small class="kit-node-note" title={node.note}>{node.note}</small></Show>
    <small class="kit-node-reads" title={node.reads.join(', ')}>{node.reads.length ? `reads ${node.reads.map(label).join(', ')}` : 'reads nothing'}</small>
  </>;
  return <section class="kit-inside" aria-label="Inside view"><h2>Inside view</h2>
    <div class="kit-graph" ref={graph}>
      <svg class="kit-edges" aria-hidden="true"><For each={edges()}>{edge => <path data-edge={edge} d={paths()[edge] ?? ''} classList={{ 'kit-edge-live': !!live()[edge] }} />}</For></svg>
      <For each={layers()}>{layer => <div class="kit-layer"><For each={layer}>{id => <Show when={byId().get(id)} fallback={
        <span class="kit-input" data-node={id} title={id} ref={element => elements.set(id, element)}><span class="kit-input-mark" aria-hidden="true" /><span>{label(id)}</span></span>}>{node =>
        <Show when={props.onSelect} fallback={<div class="kit-node" data-node={id} title={id} ref={element => elements.set(id, element)} classList={{ 'kit-node-pulse': !!pulsing()[id] }}>{content(node())}</div>}>
          <button type="button" class="kit-node" data-node={id} title={id} ref={element => elements.set(id, element)} aria-pressed={props.selected === id} classList={{ 'kit-node-pulse': !!pulsing()[id] }} onClick={() => props.onSelect?.(id)}>{content(node())}</button>
        </Show>}</Show>}</For></div>}</For>
      <div class="kit-dots" aria-hidden="true"><For each={dots()}>{dot => <span class="kit-dot" style={{ 'offset-path': `path('${paths()[dot.edge] ?? 'M 0 0'}')` }} ref={element => queueMicrotask(() => element.animate?.([{ offsetDistance: '0%', opacity: 0 }, { opacity: 1, offset: .15 }, { offsetDistance: '100%', opacity: 1 }], { duration: 900, easing: 'ease-in-out', fill: 'forwards' }))} />}</For></div>
    </div>
  </section>;
}
export function FontCredits() {
  return <p class="kit-credits">Fonts: Geist (<a href={geistLicence}>SIL OFL</a>) and Space Mono (<a href={spaceMonoLicence}>SIL OFL</a>).</p>;
}
