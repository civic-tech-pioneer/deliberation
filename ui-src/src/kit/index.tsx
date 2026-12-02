/** Shared capability presentation components, owned by design/TECHNICAL.md section 6. */
import { For, Show } from 'solid-js';
import './tokens.css';
import geistLicence from './fonts/Geist-OFL.txt?url';
import spaceMonoLicence from './fonts/SpaceMono-OFL.txt?url';

export type Lens = { voices: 'people' | 'agents' | 'both'; basis: 'opinion' | 'assessment' | 'both' };
export type WorkItem = { subject: string; need: string; reason: string; priority: number };
export type AttitudeRow = { subject: string; author: string; voice: string; basis: string; state: string; provenance: string; history?: string };
export type AggregateNode = { id: string; label: string; reads: string[] };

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
    <label>Voices <select aria-label="Voices" value={props.voices} onChange={event => props.onChange({ voices: event.currentTarget.value as Lens['voices'], basis: props.basis })}><option value="both">People and agents</option><option value="people">People</option><option value="agents">Agents</option></select></label>
    <label>Basis <select aria-label="Basis" value={props.basis} onChange={event => props.onChange({ voices: props.voices, basis: event.currentTarget.value as Lens['basis'] })}><option value="both">Opinions and assessments</option><option value="opinion">Opinions</option><option value="assessment">Assessments</option></select></label>
  </fieldset>;
}
export function Worklist(props: { items: WorkItem[]; onTake: (item: WorkItem) => void }) {
  return <aside class="kit-worklist" aria-label="Worklist"><h2>Worklist</h2><ul><For each={props.items}>{item => <li><strong>{item.subject}</strong> · {item.need}<p>{item.reason}</p><small>Priority {item.priority}</small> <button onClick={() => props.onTake(item)}>Take item</button></li>}</For></ul></aside>;
}
export function Provenance(props: { capability: string; source: string; voice?: string }) {
  return <details class="kit-provenance"><summary>Provenance</summary><p><Show when={props.voice}>{voice => <VoiceMark voice={voice()} />}</Show> <span>{props.capability}: {props.source}</span></p></details>;
}
export function AttitudeTable(props: { rows: AttitudeRow[] }) {
  return <div class="kit-table-scroll"><table><caption>Attitudes</caption><thead><tr><th>Subject</th><th>Author and voice</th><th>Basis</th><th>State</th><th>Provenance</th><th>History</th></tr></thead><tbody><For each={props.rows}>{row => <tr><td>{row.subject}</td><td><AuthorVoice author={row.author} voice={row.voice} /></td><td>{row.basis}</td><td>{row.state}</td><td>{row.provenance}</td><td>{row.history ?? '—'}</td></tr>}</For></tbody></table></div>;
}
export function InsideView(props: { nodes: AggregateNode[] }) {
  return <section class="kit-inside" aria-label="Inside view"><h2>Inside view</h2><ul><For each={props.nodes}>{node => <li><strong>{node.label}</strong><Show when={node.reads.length}> ← {node.reads.join(', ')}</Show></li>}</For></ul></section>;
}
export function FontCredits() {
  return <p class="kit-credits">Fonts: Geist (<a href={geistLicence}>SIL OFL</a>) and Space Mono (<a href={spaceMonoLicence}>SIL OFL</a>).</p>;
}
