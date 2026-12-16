/** Transcript import and source lines beside the map (design/TECHNICAL.md sections 4–6). */
import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import { readableError } from './readableError';

export type TranscriptRecord = { id: string; lines: { turn: number; speaker: string; text: string | null; claims: string[]; nodes: string[] }[]; rejected: { turn: number; reason: string }[] };
type Mapping = { speaker: string; target: string };
const speakersIn = (text: string) => [...new Set(text.split(/\r?\n/).filter(Boolean).map(line => {
  if (line.trimStart().startsWith('{')) { try { return String(JSON.parse(line).speaker ?? ''); } catch { return ''; } }
  return line.split(':', 1)[0].trim();
}).filter(Boolean))];
export default function Transcript(props: { records: TranscriptRecord[]; onImport: (text: string, speakers: Mapping[], quotes: boolean, agent: boolean) => Promise<void>; onOpen: (node: string) => void; onShow?: (nodes: string[]) => void; selected?: string; selectedLine?: { transcript: string; turn: number } | null; selectionScope?: string; mapNodes?: string[]; labels?: Record<string, string>; kinds?: Record<string, string> }) {
  let panel!: HTMLElement;
  const [text, setText] = createSignal('');
  const [mapping, setMapping] = createSignal<Record<string, string>>({});
  const [quotes, setQuotes] = createSignal(false);
  const [agent, setAgent] = createSignal(false);
  const [chosen, setChosen] = createSignal('');
  let shownScope = props.selectionScope;
  createEffect(() => { if (shownScope !== props.selectionScope) { shownScope = props.selectionScope; setChosen(''); } });
  const choose = (key: string, nodes: string[]) => { const next = chosen() === key ? '' : key; setChosen(next); props.onShow?.(next ? nodes : []); };
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const [status, setStatus] = createSignal('');
  const isSelected = (recordId: string, line: TranscriptRecord['lines'][number]) => {
    if (props.selectedLine) return props.selectedLine.transcript === recordId && props.selectedLine.turn === line.turn;
    const node = props.selected;
    return !!node && line.nodes.includes(node);
  };
  const submit = async (event: SubmitEvent) => {
    event.preventDefault(); setBusy(true);
    try { await props.onImport(text(), speakersIn(text()).map(speaker => ({ speaker, target: mapping()[speaker] ?? 'nobody' })), quotes(), agent()); setError(''); setStatus('Transcript imported.'); setText(''); setMapping({}); panel.scrollTop = 0; }
    catch (reason) { setError(readableError(reason)); }
    finally { setBusy(false); }
  };
  return <section ref={panel} class="map-transcript" aria-label="Transcript"><h3>Transcript</h3>
    <details class="map-transcript-import" open={props.records.length === 0}><summary>Import a transcript</summary><form onSubmit={event => void submit(event)}><label for="transcript-text">Paste a meeting transcript</label><textarea id="transcript-text" value={text()} onInput={event => { setText(event.currentTarget.value); setStatus(''); }} placeholder="Alice: We should ship because tests are green." />
      <label for="transcript-file">Or open a text or JSONL file</label><input id="transcript-file" type="file" accept=".txt,.jsonl,text/plain,application/json" onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void file.text().then(setText); }} />
      <For each={speakersIn(text())}>{speaker => <label>{speaker}<select aria-label={`Map ${speaker}`} value={mapping()[speaker] ?? 'nobody'} onChange={event => setMapping({ ...mapping(), [speaker]: event.currentTarget.value })}><option value="nobody">Nobody</option><option value="self">Me</option></select></label>}</For>
      <label><input type="checkbox" checked={quotes()} onChange={event => setQuotes(event.currentTarget.checked)} /> Allow quotes on map nodes</label>
      <label><input type="checkbox" checked={agent()} onChange={event => setAgent(event.currentTarget.checked)} /> Allow agent extraction</label>
      <button disabled={busy() || !text().trim()} type="submit">Import transcript</button></form></details>
    <Show when={error()}><p role="alert">{error()}</p></Show>
    <Show when={status()}><p role="status">{status()}</p></Show>
    <For each={props.records}>{record => <article><h4>Transcript {record.id.slice(0, 12)}</h4><ol><For each={record.lines}>{line => {
      const selected = createMemo(() => isSelected(record.id, line));
      return <li id={`transcript-line-${record.id}-${line.turn}`} tabindex="-1" aria-current={selected() ? 'location' : undefined} classList={{ 'map-transcript-selected': selected() }}><strong>{line.speaker}, turn {line.turn}</strong><Show when={selected()}><span class="map-transcript-selection">{props.selectedLine ? 'Selected transcript line' : 'Source line for selected claim'}</span></Show><Show when={line.text}><span> “{line.text}”</span></Show><Show when={line.nodes.length}><div class="map-transcript-claims"><span>Linked claims and arguments</span><ul><For each={line.nodes}>{node => <li><button type="button" class="map-link" onClick={() => props.onOpen(node)}>{props.kinds?.[node] === 'edge' ? `Open argument: ${props.labels?.[node] ?? 'unnamed link'}` : `Open ${props.labels?.[node] ?? 'node'}`}</button></li>}</For></ul></div></Show><Show when={props.onShow}><button type="button" class="map-link" aria-pressed={chosen() === `${record.id}:${line.turn}`} onClick={() => choose(`${record.id}:${line.turn}`, line.nodes)}>Show on map</button></Show><Show when={props.mapNodes && line.nodes.some(node => !props.mapNodes!.includes(node))}><small> Not linked to the question yet; use Connect nodes below.</small></Show></li>;
    }}</For></ol><Show when={record.rejected.length}><h5>Rejected items</h5><ul><For each={record.rejected}>{row => <li>Turn {row.turn}: {row.reason}</li>}</For></ul></Show></article>}</For>
  </section>;
}
