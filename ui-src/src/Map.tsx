/** Live argument map and participation, owned by design/TECHNICAL.md sections 5–6. */
import { createEffect, createMemo, createSignal, For, Index, onCleanup, onMount, Show, untrack, type JSX } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import { AggregateValue, AuthorVoice, VoiceMark, Worklist, type AttitudeRow, type Lens, type WorkItem as KitItem } from './kit';
import C4LensSwitch from './C4LensSwitch';
import { readableError } from './readableError';
import Proposals, { type ProposalRecord } from './Proposals';
import Explore, { asExploration, type Exploration, type Steer } from './Explore';
import Transcript, { type TranscriptRecord } from './Transcript';
import './Map.css';

type Result<T> = { ok: T } | { err: string };
type Watane = { call: (name: string, args: unknown) => Promise<Result<unknown>>; on: (handler: (event: { type: string; function?: string; args?: { space?: string; question?: string } }) => void) => void };
type Polarity = 'support' | 'attack';
type Node = { id: string; text: string; kind: string; polarity: Polarity | null; source: string | null; target: string | null; credence: number; settled: boolean; raised: boolean };
type MapView = { question: string; nodes: Node[] };
type Root = { root: string; 'per-mille': number; semantics: string; settled: boolean; 'judge-disagrees': boolean };
type ResearchNode = { node: string; readings: { semantics: string; 'per-mille': number | null }[]; consensus: number | null; 'spread-low': number | null; 'spread-high': number | null };
type Crux = { node: string; voi: number; sway: number };
type Sway = { node: string; root: string; voi: number; 'if-true': number; 'if-false': number };
type WorkItem = { kind: string; node: string; priority: number; detail: string };
type RoundView = { id: string; number: number; state: string; steps: { name: string; state: string; failure: string | null }[]; drafts: { id: string; node: string; proposer: string; text: string; polarity: Polarity }[]; outcome: string | null };
const asRound = (value: unknown): RoundView | null => value !== null && typeof value === 'object' && !Array.isArray(value)
  && Array.isArray((value as RoundView).steps) && Array.isArray((value as RoundView).drafts) ? value as RoundView : null;
const roundFailure = (failure: string) => {
  const kind = failure.toLowerCase();
  const who = kind.startsWith('judge') ? 'The judge' : 'The role';
  if (kind.includes('over-budget')) return `${who} has spent its budget.`;
  if (kind.includes('basis-refused')) return `${who} refused the basis it was given.`;
  if (kind.includes('consent-refused')) return `${who} is not allowed: you have not given consent.`;
  if (kind.includes('no-account')) return `${who} has no account set up.`;
  if (kind.includes('no-app')) return `${who} app is not installed.`;
  if (kind.includes('destination')) return `${who} could not be reached.`;
  if (kind.includes('not-allowed')) return `${who} is not allowed for the question.`;
  if (kind.includes('refused')) return `${who} refused this turn.`;
  if (kind.includes('unavailable')) return `${who} is unavailable.`;
  if (kind.includes('unreadable')) return `${who} returned a response we could not read.`;
  if (kind.includes('failed')) return `${who} could not complete this turn.`;
  if (kind.includes('invalid')) return `${who} returned an invalid answer.`;
  if (kind.includes('timed-out')) return `${who} timed out.`;
  if (kind.includes('cancelled')) return `${who} was cancelled.`;
  return failure;
};
type Entry = { author: string; voice: string; kind: string; 'per-mille': number; basis: string; state: string; provenance: string };
type Argument = { edge: string; source: string; polarity: Polarity; weight: number };
type Detail = { id: string; base: number; credence: number; settled: boolean; semantics: string; entries: Entry[]; arguments: Argument[] };
type TranscriptNode = { id: string; text: string; kind: string };
const api = async <T,>(name: string, args: object): Promise<T> => {
  const result = await (window.watane as Watane).call(`api.${name}`, args);
  if ('err' in result) throw new Error(result.err);
  return result.ok as T;
};
const percent = (value: number) => `${(value / 10).toFixed(1)}%`;
const entrySourceFor = (entry: Entry, space: string, identity: string) => {
  const prefix = `${identity}:${space}:`;
  return entry.provenance.startsWith(prefix) ? entry.provenance.slice(prefix.length) : entry.provenance;
};
/** Outside caller's impression (design/TECHNICAL.md section 5): provenance `...;judge:caller:<caller>;participant:<p>;model:<m>[;outside-knowledge]`. */
const outsideJudge = (source: string) => {
  const caller = source.match(/(?:^|;)judge:caller:([^;]+)/)?.[1];
  if (!caller || !source.includes('operation:impression')) return null;
  const decode = (text: string) => { try { return decodeURIComponent(text); } catch { return text; } };
  const participant = source.match(/(?:^|;)participant:([^;]+)/)?.[1];
  return { caller: decode(caller), participant: participant ? decode(participant) : undefined, model: source.match(/(?:^|;)model:([^;]*)/)?.[1], outside: /(?:^|;)outside-knowledge(?:;|$)/.test(source) };
};
const forWhom = (participant: string | undefined) => participant === 'page' ? 'you' : participant === 'multiple-questions' ? 'participants in multiple questions' : participant?.startsWith('agent:') ? `agent (${participant.slice(6)})` : participant ?? 'participant';
const judgeLabelFor = (entry: Entry, space: string, identity: string) => {
  const source = entrySourceFor(entry, space, identity);
  if (source === 'recorded' && entry.kind.endsWith('deliberation.impression')) return 'recorded judge (Jev)';
  if (entry.kind.endsWith('deliberation.raise')) {
    if (source.includes(';operation:transcript:')) {
      if (entry.state === 'draft') return 'you (pending confirmation)';
      const speaker = source.match(/;speaker:([^;]+)/)?.[1]?.replaceAll('%3B', ';') ?? 'unknown speaker';
      const turn = source.match(/;turn:(\d+)/)?.[1] ?? '?';
      return `Extractor (said by ${speaker}, turn ${turn})`;
    }
    if (source === 'recorded') return 'proposer (recorded demo)';
    const caller = source.match(/^caller:([^;]+);/)?.[1];
    if (entry.voice === 'self') return 'you';
    if (entry.voice.startsWith('person:')) return entry.voice.slice(7);
    if (source.startsWith('session:')) return 'proposer (agent session)';
    if (entry.voice.startsWith('agent:') && entry.voice !== `agent:${identity}`) return `agent (${entry.voice.slice(6)})`;
    if (caller === 'page') return 'Deliberation (Capability)';
    if (caller === identity) return 'Deliberation (Capability)';
    if (caller?.startsWith('agent:')) return `agent (${caller.slice(6)})`;
    if (caller) return caller;
    if (entry.voice === `agent:${identity}`) return 'Deliberation (Capability)';
    return entry.author === 'self' ? 'unattributed raise' : entry.author;
  }
  const outside = outsideJudge(source);
  if (outside) return `judge (${outside.caller}) for ${forWhom(outside.participant)}`;
  if (source.startsWith('judge:jev;') || source.includes(';judge:jev;')) {
    const participant = source.match(/(?:^|;)participant:([^;]+)/)?.[1];
    return `judge (Jev) for ${forWhom(participant)}`;
  }
  if (entry.voice === `agent:${identity}` && source.startsWith(`caller:${identity};`)) return 'Deliberation (Capability)';
  if (entry.voice === 'self') return 'you';
  const caller = source.match(/^caller:([^;]+)/)?.[1];
  if (caller === 'page') return 'Deliberation (Capability)';
  if (caller?.startsWith('agent:')) return `agent (${caller.slice(6)})`;
  if (caller) return caller;
  if (entry.voice === `agent:${identity}`) return 'Deliberation (Capability)';
  return entry.author === 'self' ? 'unattributed entry' : entry.author;
};
const provenanceLabelFor = (entry: Entry, space: string, identity: string) => {
  const source = entrySourceFor(entry, space, identity);
  if (source === 'recorded') return 'Recorded demo replay';
  const outside = outsideJudge(source);
  if (outside) return `Judged by ${outside.caller} for a participant${outside.model ? ` · model ${decodeURIComponent(outside.model)}` : ''}${outside.outside ? ' · outside my knowledge (counts one half)' : ''}`;
  if (source.startsWith('judge:jev;') || source.includes(';judge:jev;')) return 'Jev judged for a participant';
  if (source.startsWith(`caller:${identity};`)) return 'Deliberation background task';
  if (source === 'self' && entry.voice === 'self') return 'Your own entry';
  if (source.startsWith('agent-assisted:')) return 'Agent-assisted draft confirmed in Attitudes';
  if (source.startsWith('caller:page;')) return entry.state === 'draft' ? 'Drafted from this page' : 'From this page';
  if (source.startsWith('caller:') && source.includes(';role-result:')) return 'Role result recorded by Deliberation';
  if (source.startsWith('caller:agent:')) return `From agent (${source.match(/^caller:agent:([^;]+)/)?.[1]})`;
  if (source.startsWith('caller:')) return `From ${source.match(/^caller:([^;]+)/)?.[1]}`;
  return 'Recorded by Deliberation';
};
const hasRecordedAndLiveJudgeFor = (entries: Entry[], space: string, identity: string) =>
  entries.some(entry => entry.kind.endsWith('deliberation.impression') && entrySourceFor(entry, space, identity) === 'recorded') &&
  entries.some(entry => entry.kind.endsWith('deliberation.impression') && (entrySourceFor(entry, space, identity).startsWith('judge:jev;') || entrySourceFor(entry, space, identity).includes(';judge:jev;')));
const attitudesUrl = (space: string, drafts = true) => {
  const url = new URL(window.location.href);
  url.hostname = url.hostname.replace(/^deliberation\./, 'attitudes.');
  if (!url.hostname.startsWith('attitudes.')) url.hostname = `attitudes.${url.hostname}`;
  url.pathname = '/';
  url.search = `?space=${encodeURIComponent(space)}`;
  url.hash = drafts ? '#drafts' : '';
  return url.toString();
};

/** The detail's attitudes (F-CRD-5): the kit table's markup and classes, each row with its own actions; the Actions column shows only when a row has one. */
function DetailAttitudes(props: { rows: (AttitudeRow & { actions?: JSX.Element })[] }) {
  const actions = () => props.rows.some(row => row.actions);
  return <div class="kit-table-scroll"><table><caption>Attitudes</caption><thead><tr><th>Value</th><th>Author and voice</th><th>Basis</th><th>State</th><th>Provenance</th><th>History</th><Show when={actions()}><th>Actions</th></Show></tr></thead>
    <tbody><For each={props.rows}>{row => <tr><td>{row.subject}</td><td><AuthorVoice author={row.author} voice={row.voice} /></td><td>{row.basis}</td><td>{row.state}</td><td>{row.provenance}</td><td>{row.history ?? '—'}</td><Show when={actions()}><td class="map-row-actions">{row.actions}</td></Show></tr>}</For></tbody></table></div>;
}
/** A per-mille value as a percentage that glides between readings (F-SHW-2); a component, so it persists while its value changes, and a remounted one glides from `previous`, the last reading. */
export function Glide(props: { value: number; previous?: number; label: string }) {
  return <AggregateValue value={props.value / 10} previous={props.previous === undefined ? undefined : props.previous / 10} label={props.label} format={shown => `${shown.toFixed(1)}%`} />;
}
export default function Map(props: { space: string; question: string; identity: string; state?: string }) {
  const entrySource = (entry: Entry, space: string) => entrySourceFor(entry, space, props.identity);
  const judgeLabel = (entry: Entry, space: string) => judgeLabelFor(entry, space, props.identity);
  const provenanceLabel = (entry: Entry, space: string) => provenanceLabelFor(entry, space, props.identity);
  const hasRecordedAndLiveJudge = (entries: Entry[], space: string) => hasRecordedAndLiveJudgeFor(entries, space, props.identity);
  const [lens, setLens] = createSignal<Lens>({ voices: 'both', basis: 'both' });
  const [refusedDrafts, setRefusedDrafts] = createSignal<string[]>([]);
  const [dropped, setDropped] = createSignal<string[]>([]);
  const [nodes, setNodes] = createStore<Node[]>([]);
  const [roots, setRoots] = createSignal<Root[]>([]);
  const [research, setResearch] = createSignal<ResearchNode[]>([]);
  const [researchFailed, setResearchFailed] = createSignal(false);
  const [cruxes, setCruxes] = createSignal<Crux[]>([]);
  const [failures, setFailures] = createSignal<WorkItem[]>([]);
  const [workItems, setWorkItems] = createSignal<WorkItem[]>([]);
  const [summaries, setSummaries] = createSignal<Record<string, Detail>>({});
  const [movers, setMovers] = createSignal<Record<string, number>>({});
  /** The last reading per node and per answer (`answer:<root>`), so a remounted value glides from it (F-SHW-2). */
  const [prior, setPrior] = createSignal<Record<string, number>>({});
  const [arrived, setArrived] = createSignal<Record<string, true>>({});
  const [detail, setDetail] = createSignal<Detail | null>(null);
  const [detailReadFailed, setDetailReadFailed] = createSignal(false);
  const [detailSliderDirty, setDetailSliderDirty] = createSignal(false);
  const [fromLine, setFromLine] = createSignal<string[]>([]);
  const [selectedLine, setSelectedLine] = createSignal<{ transcript: string; turn: number } | null>(null);
  const [sourceNode, setSourceNode] = createSignal<string | null>(null);
  const [transcripts, setTranscripts] = createSignal<TranscriptRecord[]>([]);
  const [transcriptNodes, setTranscriptNodes] = createSignal<TranscriptNode[]>([]);
  const [utterances, setUtterances] = createSignal<{ transcript: string; turn: number; speaker: string; quote: string | null }[]>([]);
  const showTranscriptLine = (line: { transcript: string; turn: number }) => {
    setSelectedLine({ transcript: line.transcript, turn: line.turn });
    queueMicrotask(() => {
      const target = document.getElementById(`transcript-line-${line.transcript}-${line.turn}`);
      target?.scrollIntoView?.({ block: 'center' });
      target?.focus();
    });
  };
  const [error, setError] = createSignal('');
  let writeError = false;
  let errorPanel: HTMLParagraphElement | undefined;
  const [busy, setBusy] = createSignal(false);
  const [busyPressDropped, setBusyPressDropped] = createSignal(false);
  const blockedWrite = () => { if (!busy()) return false; setBusyPressDropped(true); return true; };
  const [draftedNode, setDraftedNode] = createSignal('');
  const [stanceNoticeAt, setStanceNoticeAt] = createSignal<'detail' | 'taken' | 'form' | null>(null);
  const [removedClaims, setRemovedClaims] = createSignal<{ id: string; text: string; ownStance: number | null }[]>([]);
  const [removedOpen, setRemovedOpen] = createSignal<string | null>(null);
  const [removedExpanded, setRemovedExpanded] = createSignal(false);
  const [removedTarget, setRemovedTarget] = createSignal<{ id: string; subject: string; kind: string } | null>(null);
  const [claimText, setClaimText] = createSignal('');
  const [claimTarget, setClaimTarget] = createSignal('');
  const [claimPolarity, setClaimPolarity] = createSignal<Polarity>('support');
  const [edgeSource, setEdgeSource] = createSignal('');
  const [edgeTarget, setEdgeTarget] = createSignal('');
  const [edgePolarity, setEdgePolarity] = createSignal<Polarity>('support');
  const [stanceNode, setStanceNode] = createSignal('');
  const [stanceValue, setStanceValue] = createSignal(500);
  const [formValue, setFormValue] = createSignal(500);
  const [stanceBasis, setStanceBasis] = createSignal<'opinion' | 'assessment'>('opinion');
  const [sways, setSways] = createSignal<Record<string, Sway>>({});
  const [exploration, setExploration] = createSignal<Exploration | null>(null);
  const [round, setRound] = createSignal<RoundView | null>(null);
  const [swayShown, setSwayShown] = createSignal('');
  const [taken, setTaken] = createSignal<WorkItem | null>(null);
  const [takenValue, setTakenValue] = createSignal(500);
  const [takenDrafted, setTakenDrafted] = createSignal('');
  const lensArg = () => ({ ...lens(), dropped: dropped() });
  const questionKey = () => `${props.space}|${props.question}`;
  let request = 0;
  /** What moved (F-SHW-D1, F-SHW-2): new nodes and large movers keep a text mark for MARK_MS. */
  const MARK_MS = 8000;
  const markTimers = new Set<ReturnType<typeof setTimeout>>();
  let readFor = '';
  const clearStanceNotice = () => { setDraftedNode(''); setTakenDrafted(''); setStanceNoticeAt(null); };
  const ownStance = (row: Detail) => row.entries.find(entry => entry.kind.endsWith('deliberation.stance') && entry.voice === 'self' && entry.state === 'stated');
  const updateDetail = (row: Detail) => {
    setDetail(row);
    if (!detailSliderDirty()) setStanceValue(ownStance(row)?.['per-mille'] ?? 500);
    setDetailReadFailed(false);
  };
  const mark = <T,>(set: (update: (current: Record<string, T>) => Record<string, T>) => void, ids: [string, T][]) => {
    if (!ids.length) return;
    set(current => ({ ...current, ...Object.fromEntries(ids) }));
    const timer = setTimeout(() => { markTimers.delete(timer); set(current => { const next = { ...current }; for (const [id, value] of ids) if (next[id] === value) delete next[id]; return next; }); }, MARK_MS);
    markTimers.add(timer);
  };
  const refreshNow = async () => {
    const current = ++request;
    setResearchFailed(false);
    try {
      const args = { space: props.space, question: props.question, lens: lensArg() };
      const openId = untrack(() => detail()?.id ?? null);
      const [map, answer, crux, worklist, researchRows, openDetail] = await Promise.all([
        api<MapView>('map', args),
        api<Root[]>('answer', { ...args, semantics: null }),
        api<Crux[]>('cruxes', args),
        api<WorkItem[]>('worklist', args),
        api<ResearchNode[]>('research', args).catch(() => null),
        openId ? api<Detail>('inspect-question', { ...args, node: openId }).catch(() => null) : Promise.resolve(null),
      ]);
      if (current !== request) return;
      const previous = new globalThis.Map(nodes.map(node => [node.id, node.credence]));
      const key = `${props.space}|${props.question}`;
      const known = readFor === key;
      readFor = key;
      const moved = map.nodes.filter(node => previous.has(node.id) && Math.abs(node.credence - previous.get(node.id)!) >= 100).map(node => [node.id, node.credence - previous.get(node.id)!] as [string, number]);
      const fresh = known ? map.nodes.filter(node => !previous.has(node.id)).map(node => [node.id, true] as [string, true]) : [];
      setPrior(known ? { ...Object.fromEntries(previous), ...Object.fromEntries(roots().map(root => [`answer:${root.root}`, root['per-mille']])) } : {});
      setNodes(reconcile(map.nodes, { key: 'id' })); setRoots(answer); setCruxes(crux); setResearch(Array.isArray(researchRows) ? researchRows : []);
      setResearchFailed(researchRows === null);
      if (openId && detail()?.id === openId) {
        if (!liveNodes(map.nodes).some(node => node.id === openId) && !transcriptNodes().some(node => node.id === openId)) { setDetail(null); setDetailReadFailed(false); }
        else if (openDetail) updateDetail(openDetail);
      }
      setFailures(worklist.filter(item => item.kind === 'failure'));
      setWorkItems(worklist.filter(item => item.kind !== 'failure'));
      if (current !== request) return;
      mark(setMovers, moved); mark(setArrived, fresh);
      // S331: sway on every node and the exploration plan; a backend without them leaves the map as it was.
      const [swayRows, plan] = await Promise.all([
        api<Sway[]>('sways', args).catch(() => [] as Sway[]),
        api<unknown>('exploration', { space: props.space, question: props.question }).catch(() => null),
      ]);
      if (current !== request) return;
      setSways(Object.fromEntries((Array.isArray(swayRows) ? swayRows : []).map(row => [row.node, row])));
      setExploration(asExploration(plan));
      void api<RoundView | null>('round-progress', { space: props.space, question: props.question })
        .then(value => { if (current === request) setRound(asRound(value)); }, () => { if (current === request) setRound(null); });
      const [transcriptRows, importedNodes] = await Promise.all([
        api<TranscriptRecord[]>('transcripts', { space: props.space, question: props.question }).catch(() => []),
        api<TranscriptNode[]>('transcript-nodes', { space: props.space, question: props.question }).catch(() => []),
      ]);
      if (current !== request) return;
      setTranscripts(Array.isArray(transcriptRows) ? transcriptRows : []);
      setTranscriptNodes(Array.isArray(importedNodes) ? importedNodes : []);
      const details: (readonly [string, Detail] | null)[] = [];
      // A large map must also stay below the host's 32 calls per socket.
      for (let index = 0; index < map.nodes.length && current === request; index += 8) {
        details.push(...await Promise.all(map.nodes.slice(index, index + 8).map(async node => {
          if (node.id === openId && openDetail) return [node.id, openDetail] as const;
          try { return [node.id, await api<Detail>('inspect-question', { space: props.space, question: props.question, node: node.id, lens: lensArg() })] as const; }
          catch { return null; }
        })));
      }
      if (current === request) {
        const freshSummaries = Object.fromEntries(details.filter((row): row is readonly [string, Detail] => row !== null));
        setSummaries(freshSummaries);
        if (openId && detail()?.id === openId && !openDetail && freshSummaries[openId]) updateDetail(freshSummaries[openId]);
        else if (openId && detail()?.id === openId && !openDetail) setDetailReadFailed(true);
        if (!writeError) setError('');
      }
    } catch (reason) { if (current === request && !writeError) setError(readableError(reason)); }
  };
  let refreshing: Promise<void> | null = null;
  let refreshQueued = false;
  const refresh = (): Promise<void> => {
    refreshQueued = true;
    if (!refreshing) {
      refreshing = (async () => {
        while (refreshQueued) {
          refreshQueued = false;
          await refreshNow();
        }
      })().finally(() => { refreshing = null; });
    }
    return refreshing;
  };
  const inspect = async (id: string, preserveNotice = false) => {
    if (!preserveNotice) clearStanceNotice();
    const asked = questionKey();
    setSelectedLine(null);
    setSourceNode(null);
    try {
      const [nextDetail, lines] = await Promise.all([
        api<Detail>('inspect-question', { space: props.space, question: props.question, node: id, lens: lensArg() }),
        api<{ transcript: string; turn: number; speaker: string; quote: string | null }[]>('utterances', { space: props.space, node: id }).catch(() => []),
      ]);
      if (asked !== questionKey()) return;
      setDetailSliderDirty(false); updateDetail(nextDetail); setUtterances(lines);
      writeError = false; setError('');
    }
    catch (reason) { if (asked === questionKey()) setError(readableError(reason)); }
  };
  const write = async (name: string, args: object, noticeAt: 'detail' | 'taken' | 'form' = 'form') => {
    if (blockedWrite()) return;
    const asked = questionKey();
    const focusedControl = document.activeElement;
    const attachedTo = name === 'retract' && (args as { kind?: string }).kind === 'deliberation.raise'
      ? nodes.find(node => node.kind === 'edge' && node.source === (args as { node?: string }).node)?.target : null;
    const before = name === 'retract' && (args as { kind?: string }).kind === 'deliberation.raise'
      ? liveNodes().filter(node => node.kind === 'claim').map(node => ({ id: node.id, text: node.text, ownStance: summaries()[node.id]?.entries.find(entry => entry.kind.endsWith('deliberation.stance') && entry.voice === 'self' && entry.state === 'stated')?.['per-mille'] ?? null }))
      : [];
    clearStanceNotice();
    setRemovedClaims([]); setRemovedOpen(null); setRemovedExpanded(false); setRemovedTarget(null);
    writeError = false; setError('');
    setBusyPressDropped(false);
    setBusy(true);
    try {
      await api(name, { space: props.space, ...args });
      if (asked !== questionKey()) return;
      if (name === 'stance') {
        setDraftedNode((args as { node: string }).node); setStanceNoticeAt(noticeAt);
        if ((args as { node: string }).node === detail()?.id) setDetailSliderDirty(false);
      }
      if (name === 'retract' && (args as { kind?: string }).kind === 'deliberation.stance' && (args as { node?: string }).node === detail()?.id) setDetailSliderDirty(false);
      await refresh();
      if (asked !== questionKey()) return;
      let noticeAppeared = false;
      if (before.length) {
        const remaining = new Set(liveNodes().map(node => node.id));
        const removed = before.filter(node => node.id !== (args as { node?: string }).node && !remaining.has(node.id));
        setRemovedClaims(removed);
        noticeAppeared = removed.length > 0;
        if (noticeAppeared) queueMicrotask(() => { removedPanel?.scrollIntoView?.({ block: 'start' }); removedPanel?.focus({ preventScroll: true }); });
      }
      if (!noticeAppeared && focusedControl instanceof HTMLElement && !focusedControl.isConnected) queueMicrotask(() => {
        if (detail()) detailPanel?.focus({ preventScroll: true });
        else if (name === 'retract' && (args as { kind?: string }).kind === 'deliberation.raise') {
          const card = Array.from(document.querySelectorAll<HTMLElement>('.map-node-card')).find(row => row.dataset.nodeId === attachedTo);
          (card ?? mapHeading)?.focus({ preventScroll: true });
        }
      });
      if (asked === questionKey()) setError('');
    } catch (reason) { if (asked === questionKey()) { writeError = true; setError(readableError(reason)); queueMicrotask(() => errorPanel?.focus()); } }
    finally { if (asked === questionKey()) { setBusy(false); setBusyPressDropped(false); } }
  };
  const present = (id: string, seen = new Set<string>()): string => {
    if (seen.has(id)) return 'Unknown argument';
    const node = nodes.find(row => row.id === id);
    if (!node) return transcriptNodes().find(row => row.id === id)?.text ?? 'Unknown claim';
    if (node.kind !== 'edge') return node.text;
    const relation = node.polarity === 'attack' ? 'argues against' : 'supports';
    const path = new Set([...seen, id]);
    return `${presentPart(node.source ?? '', path)} ${relation} ${presentPart(node.target ?? '', path)}`;
  };
  const removedNames = () => {
    const names = removedClaims().slice(0, 2).map(row => `“${row.text}”`);
    if (removedClaims().length === 1) return names[0];
    if (removedClaims().length === 2) return `${names[0]} and ${names[1]}`;
    return `${names[0]}, ${names[1]} and ${removedClaims().length - 2} more`;
  };
  const removedStanceLine = () => removedClaims().length > 1
    ? ' Any stance you gave on these claims is kept.'
    : removedClaims()[0]?.ownStance !== null ? ' Your stance on it is kept.' : '';
  const openRemoved = async (id: string) => {
    const asked = questionKey();
    setRemovedOpen(id); setRemovedTarget(null);
    try {
      const target = await api<{ subject: string; kind: string }>('stance-target', { space: props.space, node: id });
      if (asked === questionKey() && removedOpen() === id) setRemovedTarget({ id, ...target });
    } catch { /* The saved claim title and value remain available in the notice. */ }
  };
  const removedStanceUrl = (target: { subject: string; kind: string }) => {
    const url = new URL(attitudesUrl(props.space, false));
    url.searchParams.set('subject', target.subject);
    url.searchParams.set('kind', target.kind);
    return url.toString();
  };
  /** One end of a link: a disputed link reads in brackets, "X argues against [Y supports Z]" (#88). */
  const presentPart = (id: string, seen = new Set<string>()): string => nodes.find(row => row.id === id)?.kind === 'edge' && !seen.has(id) ? `[${present(id, seen)}]` : present(id, seen);
  const disabledProposer = (item: WorkItem) => /(?:proposer|proposer-2) skipped: role_disabled/.test(item.detail);
  const disabledJudge = (item: WorkItem) => /^judge not available \[[^\]]+\]: impression_store:role_disabled$/.test(item.detail);
  const judgeRole = (id: string) => {
    const node = nodes.find(row => row.id === id);
    return node ? (node.kind === 'edge' ? 'judge-edge' : 'judge-claim') : 'judge';
  };
  const judgeWaitingText = (name: string) => {
    const id = name.match(/^judge \[([^\]]+)\]$/)?.[1];
    return id && nodes.some(row => row.id === id)
      ? `${judgeRole(id)}: Waiting for its role to be enabled for ${present(id)}.`
      : `${name}: Waiting for its role to be enabled.`;
  };
  const failureText = (item: WorkItem) => {
    if (disabledProposer(item)) {
      const proposer = item.detail.startsWith('proposer-2') ? 'proposer-2' : 'proposer';
      return props.state === 'stopped' || props.state === 'archived'
        ? `The ${proposer} was off when this question last tried. This question will not retry.`
        : `The ${proposer} was off when this question last tried. Enable ${proposer}-round in Attitudes; this question will retry.`;
    }
    if (disabledJudge(item)) {
      const id = item.detail.match(/\[([^\]]+)\]/)?.[1] ?? item.node;
      const role = judgeRole(id);
      return props.state === 'stopped' || props.state === 'archived'
        ? `The ${role} role was off when this question last tried. This question will not retry.`
        : `The ${role} role was off when this question last tried. Enable ${role} in Attitudes; this question will retry.`;
    }
    const node = item.detail.match(/\[([^\]]+)\]/)?.[1] ?? item.node;
    return readableError(item.detail.replace(/ ?\[[^\]]+\]/, ''), liveNodes().some(row => row.id === node) ? present(node) : 'this claim');
  };
  /** A row's own actions in the detail (F-CRD-5): drop a page draft or retract a self stance. */
  const canDrop = (entry: Entry) => entry.kind.endsWith('deliberation.stance') && entry.state === 'draft' && entrySource(entry, props.space).includes('caller:page;');
  const canOpen = (entry: Entry) => entry.kind.endsWith('deliberation.stance') && entry.voice === 'self';
  const canRetractRaise = (entry: Entry) => {
    const source = entrySource(entry, props.space);
    return entry.kind.endsWith('deliberation.raise')
      && (entry.voice === 'self' || entry.voice === `agent:${props.identity}`)
      && /^caller:page;operation:raise-(?:claim|edge)(?:;|$)/.test(source)
      && !source.includes(';role-result:') && !source.includes(';operation:transcript:');
  };
  const isCrux = (id: string) => cruxes().some(crux => crux.node === id);
  const isRaiser = (entry: Entry) => entry.kind.endsWith('deliberation.raise') && !entrySource(entry, props.space).includes(';role-result:') && !entry.voice.includes('/proposer-');
  const raisers = (id: string) => summaries()[id]?.entries.filter(isRaiser) ?? [];
  const liveNodes = (rows: Node[] = nodes) => {
    const byId = new globalThis.Map(rows.map(node => [node.id, node]));
    const sourceExists = (node: Node, seen = new Set<string>()): boolean => {
      if (node.kind !== 'edge') return true;
      if (!node.source || seen.has(node.id)) return false;
      const source = byId.get(node.source);
      const target = node.target ? byId.get(node.target) : undefined;
      return source !== undefined && target !== undefined && sourceExists(source, new Set([...seen, node.id])) && sourceExists(target, new Set([...seen, node.id]));
    };
    return rows.filter(node => sourceExists(node));
  };
  const missingDraftTarget = (id: string) => !liveNodes().some(node => node.id === id);
  const linkableNodes = () => [...liveNodes(), ...transcriptNodes().filter(row => !nodes.some(node => node.id === row.id))];
  const linkableLabel = (id: string) => `${present(id)}${nodes.some(node => node.id === id) ? '' : ' (from transcript)'}`;
  /** The worklist's needs in words (F-WLS-1); each item is taken in place (F-SHW-5). */
  const needLabel = (kind: string) => kind === 'crux' ? 'Crux without your stance' : kind === 'stance' ? 'Needs a stance' : kind === 'confirm' ? 'Draft to confirm' : 'Needs an impression';
  const openWork = () => workItems().filter(item => liveNodes().some(node => node.id === item.node));
  const hasPageDraftBesideStance = (node: string) => {
    const entries = summaries()[node]?.entries ?? [];
    return entries.some(entry => entry.kind.endsWith('deliberation.stance') && entry.state === 'draft' && entrySource(entry, props.space).startsWith('caller:page;'))
      && entries.some(entry => entry.kind.endsWith('deliberation.stance') && entry.voice === 'self' && entry.state === 'stated');
  };
  const kitRows = createMemo(() => openWork().map(item => [item, { id: `${questionKey()}:${item.kind}:${item.node}`, subject: present(item.node), need: needLabel(item.kind), reason: item.detail, priority: Math.round(item.priority * 100) / 100 }] as const));
  const kitItems = () => kitRows().map(([, row]) => row);
  let takenPanel: HTMLElement | undefined;
  let detailPanel: HTMLElement | undefined;
  let removedPanel: HTMLElement | undefined;
  let mapHeading: HTMLHeadingElement | undefined;
  const expandRemoved = () => {
    const first = removedClaims()[2]?.id;
    setRemovedExpanded(true);
    queueMicrotask(() => {
      const button = Array.from(removedPanel?.querySelectorAll<HTMLButtonElement>('[data-removed-id]') ?? []).find(row => row.dataset.removedId === first);
      button?.scrollIntoView?.({ block: 'nearest' }); button?.focus();
    });
  };
  const openTranscriptNode = async (id: string) => {
    await inspect(id);
    queueMicrotask(() => { if (detail()?.id === id) detailPanel?.focus(); });
  };
  const take = (picked: KitItem) => {
    const item = kitRows().find(([, row]) => row === picked)?.[0];
    if (!item) return;
    clearStanceNotice();
    if (item.kind === 'impression') { setTaken(null); void inspect(item.node); return; }
    setTaken(item); setTakenDrafted(''); setTakenValue(500);
    queueMicrotask(() => takenPanel?.focus());
  };
  const draftTaken = async (item: WorkItem) => {
    if (blockedWrite()) return;
    const asked = questionKey();
    await write('stance', { node: item.node, 'per-mille': takenValue(), basis: stanceBasis(), mode: 'own' }, 'taken');
    if (asked === questionKey() && !error()) setTakenDrafted(item.node);
  };
  const steer = async (node: string, mode: Steer) => {
    const asked = questionKey();
    clearStanceNotice();
    setBusy(true);
    try { await api('steer', { space: props.space, question: props.question, node, mode }); if (asked !== questionKey()) return; await refresh(); if (asked === questionKey()) { writeError = false; setError(''); } }
    catch (reason) { if (asked === questionKey()) setError(readableError(reason)); }
    finally { if (asked === questionKey()) setBusy(false); }
  };
  const confirmRoundDraft = async (draft: string) => {
    const asked = questionKey();
    clearStanceNotice();
    setBusy(true);
    try { await api('confirm-round-draft', { space: props.space, question: props.question, draft }); if (asked !== questionKey()) return; await refresh(); if (asked === questionKey()) { writeError = false; setError(''); } }
    catch (reason) {
      if (asked !== questionKey()) return;
      if (String(reason).includes('node_missing')) setRefusedDrafts(ids => [...ids, draft]);
      else setError(readableError(reason));
    }
    finally { if (asked === questionKey()) setBusy(false); }
  };
  const dismissRoundDraft = async (draft: string) => {
    const asked = questionKey();
    clearStanceNotice();
    setBusy(true);
    try { await api('dismiss-round-draft', { space: props.space, question: props.question, draft }); if (asked !== questionKey()) return; await refresh(); if (asked === questionKey()) { writeError = false; setError(''); } }
    catch (reason) { if (asked === questionKey()) setError(readableError(reason)); }
    finally { if (asked === questionKey()) setBusy(false); }
  };
  /** A node's sway on hover or focus (F-SHW-D4): the answer if it is true and if it is false, and the direction in words. */
  const swayHandlers = (id: string) => ({
    onMouseEnter: (event: MouseEvent) => { event.stopPropagation(); setSwayShown(id); },
    onMouseLeave: (event: MouseEvent) => { event.stopPropagation(); setSwayShown(current => current === id ? '' : current); },
    onFocusIn: (event: FocusEvent) => { event.stopPropagation(); setSwayShown(id); },
    onFocusOut: (event: FocusEvent) => { event.stopPropagation(); setSwayShown(current => current === id ? '' : current); },
  });
  const renderSway = (id: string) => <Show when={swayShown() === id && sways()[id]}>{row => {
    const up = () => row()['if-true'] > row()['if-false'];
    const flat = () => row()['if-true'] === row()['if-false'];
    return <p class="map-sway" role="note"><span aria-hidden="true">{flat() ? '→' : up() ? '↑' : '↓'}</span> Sway on {present(row().root)}: if true {percent(row()['if-true'])} · if false {percent(row()['if-false'])} · {flat() ? 'it does not move the answer' : up() ? 'true raises the answer' : 'true lowers the answer'}</p>;
  }}</Show>;
  const isMover = (id: string) => movers()[id] !== undefined;
  const cardClass = (base: string, id: string) => `${base}${fromLine().includes(id) ? ' map-card-from-line' : ''}${isMover(id) ? ' map-mover' : ''}${arrived()[id] ? ' map-new' : ''}`;
  const points = (delta: number) => `${delta > 0 ? '+' : '−'}${Math.round(Math.abs(delta) / 10)} pts`;
  const renderMarks = (id: string) => <><Show when={fromLine().includes(id)}><span class="map-change-mark map-line-mark">raised by the chosen line</span></Show><Show when={arrived()[id]}><span class="map-change-mark">New</span></Show><Show when={isMover(id)}><span class="map-change-mark">Moved {points(movers()[id])}</span></Show></>;
  const weight = (edge: Node) => summaries()[edge.target ?? '']?.arguments.find(argument => argument.edge === edge.id)?.weight ?? (edge.credence * nodes.find(node => node.id === edge.source)!.credence / 1_000_000);
  const argumentsFor = (id: string, polarity: Polarity) => liveNodes().filter(node => node.kind === 'edge' && node.target === id && node.polarity === polarity).sort((a, b) => weight(b) - weight(a) || a.id.localeCompare(b.id));
  /** "2 for, 1 against" above a target's two lists (#29); nothing when it has no arguments. */
  const renderCount = (id: string) => <p class="map-argument-count">{argumentsFor(id, 'support').length} for, {argumentsFor(id, 'attack').length} against</p>;
  const renderRaisers = (id: string) => <div class="map-raisers"><For each={raisers(id)}>{entry => <span><VoiceMark voice={entry.voice} /> Raised by {judgeLabel(entry, props.space)}</span>}</For></div>;
  const renderEdges = (id: string, polarity: Polarity, seen: Set<string>): JSX.Element => <Show when={argumentsFor(id, polarity).length}><div class={`map-argument-side map-${polarity}`}><h5>{polarity === 'support' ? 'For' : 'Against'}</h5><For each={argumentsFor(id, polarity)}>{edge => <article class={cardClass(`map-edge-card map-${polarity}`, edge.id)} {...swayHandlers(edge.id)}>
    <small>{polarity === 'support' ? 'For' : 'Against'} · Weight {weight(edge).toFixed(2)}</small>{renderMarks(edge.id)}
    <div class="map-connector"><span>{presentPart(edge.source ?? '')}</span><strong>{polarity === 'attack' ? 'argues against' : 'supports'}</strong><span>{presentPart(edge.target ?? '')}</span></div>
    {renderRaisers(edge.id)}{renderSway(edge.id)}<Show when={isCrux(edge.id)}><span class="map-crux-mark">Crux</span></Show>
    <div class="map-credence-track" role="meter" aria-label={`${present(edge.id)} credence`} aria-valuenow={edge.credence} aria-valuemin="0" aria-valuemax="1000"><span class="map-credence-fill" style={{ width: `${edge.credence / 10}%` }} /></div>
    <strong><Glide value={edge.credence} previous={prior()[edge.id]} label={`${present(edge.id)} credence`} /></strong> <button class="secondary" onClick={() => void inspect(edge.id)}>Inspect</button>
    <Show when={!seen.has(edge.id) && (argumentsFor(edge.id, 'support').length > 0 || argumentsFor(edge.id, 'attack').length > 0)}><div class="map-replies">{renderCount(edge.id)}{renderEdges(edge.id, 'support', new Set([...seen, edge.id]))}{renderEdges(edge.id, 'attack', new Set([...seen, edge.id]))}</div></Show>
  </article>}</For></div></Show>;
  let shownQuestion = '';
  createEffect(() => {
    const key = questionKey();
    lens(); dropped();
    request++; // Invalidate the in-flight response before its queued replacement starts.
    const changedQuestion = shownQuestion !== key;
    if (shownQuestion && shownQuestion !== key) {
      setNodes(reconcile([])); setRoots([]); setResearch([]); setCruxes([]);
      setFailures([]); setWorkItems([]); setSummaries({}); setSways({});
      setTranscripts([]); setTranscriptNodes([]); setExploration(null); setRound(null);
      setTaken(null); setTakenDrafted(''); setFromLine([]); setSelectedLine(null); setSourceNode(null);
      setDraftedNode(''); setRefusedDrafts([]); setUtterances([]);
      setRemovedClaims([]); setRemovedOpen(null); setRemovedExpanded(false); setRemovedTarget(null);
      setClaimText(''); setClaimTarget(''); setEdgeSource(''); setEdgeTarget(''); setStanceNode('');
      setClaimPolarity('support'); setEdgePolarity('support'); setStanceBasis('opinion'); setStanceValue(500); setFormValue(500); setTakenValue(500);
      setBusy(false); setBusyPressDropped(false); setSwayShown(''); setResearchFailed(false); setDetailReadFailed(false); setDetailSliderDirty(false);
      setPrior({}); setMovers({}); setArrived({}); writeError = false; setError('');
      markTimers.forEach(timer => clearTimeout(timer)); markTimers.clear();
      readFor = '';
    }
    shownQuestion = key;
    if (changedQuestion) setDetail(null);
    void refresh();
  });
  onMount(() => { (window.watane as Watane).on(event => { if (event.type === 'changed' || (event.type === 'event' && event.function === 'changed' && event.args?.space === props.space && event.args.question === props.question)) void refresh(); }); });
  onCleanup(() => { request++; markTimers.forEach(timer => clearTimeout(timer)); });
  return <section class="live-map" aria-label="Live argument map">
    <header><p class="eyebrow">Live argument map</p><h2 tabindex="-1" ref={mapHeading}>Answer and arguments</h2><p>Answers change as claims and stances arrive.</p></header>
    <Show when={error()}><p role="alert" class="error" tabindex="-1" ref={errorPanel}>{error()}<Show when={error().startsWith("Deliberation can't state as you yet.")}> <a href={attitudesUrl(props.space, false)}>Open Attitudes for this space</a></Show></p></Show>
    <Show when={busyPressDropped()}><p role="status">Still saving. Try again in a moment.</p></Show>
    <Show when={failures().length}><section class="map-failures" aria-label="Unavailable work"><h3>What needs attention</h3><ul><For each={failures()}>{item => <li>{failureText(item)} <Show when={disabledProposer(item) || disabledJudge(item)}><a href={attitudesUrl(props.space)}>Open Attitudes for this space</a></Show></li>}</For></ul></section></Show>
    <Show when={removedClaims().length}><section class="map-removed-notice" aria-label="Claims taken off the map" tabindex="-1" ref={removedPanel}>
      <p role="status">This also took {removedNames()} off the map.{removedStanceLine()}</p>
      <div class="actions"><For each={removedClaims().slice(0, removedExpanded() ? undefined : 2)}>{row => <button type="button" class="map-link" data-removed-id={row.id} onClick={() => void openRemoved(row.id)}>View {row.text}</button>}</For><Show when={removedClaims().length > 2 && !removedExpanded()}><button type="button" class="map-link" onClick={expandRemoved}>View remaining claims</button></Show></div>
      <Show when={removedClaims().find(row => row.id === removedOpen())}>{row => <section class="map-removed-detail" aria-label="Claim taken off the map"><h3>{row().text}</h3><p>This claim is off the map.</p><Show when={row().ownStance !== null}><p>Your last stance seen on this page: {percent(row().ownStance!)}</p></Show><Show when={removedTarget()?.id === row().id}><a href={removedStanceUrl(removedTarget()!)}>Open current stance in Attitudes</a></Show></section>}</Show>
    </section></Show>
    <Show when={round()}>{value => <section class="map-explore" aria-label="Question round" ><h3>Question round {value().number}</h3><p role="status">{value().state === 'done' ? 'Round finished' : value().state === 'waiting' ? 'Round waiting to resume' : value().state === 'running' ? 'Round in progress' : `Round ${value().state}`}</p>
      <Show when={value().outcome}><p>{value().outcome}</p></Show>
      <For each={value().steps.filter(step => step.failure)}>{step => <p role="alert">{step.name}: {roundFailure(step.failure!)}</p>}</For>
      <For each={value().steps.filter(step => step.state === 'waiting')}>{step => <p role="status">{judgeWaitingText(step.name)}</p>}</For>
      <Show when={value().drafts.length}><h4>Proposals waiting for your confirmation</h4><ul><For each={value().drafts}>{draft => <li><strong>{draft.proposer}</strong> · {draft.polarity === 'attack' ? 'against' : 'for'} {missingDraftTarget(draft.node) ? 'a claim no longer in this map' : present(draft.node)}: <q>{draft.text}</q> <Show when={refusedDrafts().includes(draft.id) || missingDraftTarget(draft.node)} fallback={<button disabled={busy()} onClick={() => void confirmRoundDraft(draft.id)}>Confirm proposal</button>}><Show when={!missingDraftTarget(draft.node)}><span>Target is no longer in this map</span> </Show><button disabled={busy()} onClick={() => void dismissRoundDraft(draft.id)}>Dismiss proposal</button></Show></li>}</For></ul></Show>
    </section>}</Show>
    <Show when={props.state === 'exploring' && !exploration()?.stopped && nodes.length > 0 && nodes.every(node => node.kind !== 'edge') && failures().length === 0}><p role="status">The proposer may be preparing an argument. New claims appear here when ready.</p></Show>
    <C4LensSwitch {...lens()} onChange={setLens} />
    <label for="map-dropped">Drop author or voice IDs from this lens (one per line)</label><textarea id="map-dropped" value={dropped().join('\n')} onChange={event => setDropped(event.currentTarget.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean))} />
    <section class="map-answers" aria-label="Answer"><h3>Answer</h3><Index each={roots()}>{root => <article><strong>{present(root().root)}</strong><span class="map-answer-value"><Glide value={root()['per-mille']} previous={prior()[`answer:${root().root}`]} label={`Answer for ${present(root().root)}`} /></span><small>{root().settled ? 'Settled' : 'Still changing'} · {root().semantics}</small><Show when={research().find(row => row.node === root().root)}>{row => <p class="map-consensus">Consensus {row().consensus === null ? 'unavailable' : percent(row().consensus!)} · Spread {row()['spread-low'] === null || row()['spread-high'] === null ? 'unavailable' : `${percent(row()['spread-low']!)}–${percent(row()['spread-high']!)}`}</p>}</Show><Show when={root()['judge-disagrees']}><p>Judge disagrees</p></Show></article>}</Index></section>
    <details class="map-research" aria-label="Research view" onToggle={event => { if (event.currentTarget.open) { event.currentTarget.scrollIntoView?.({ block: 'start' }); event.currentTarget.querySelector('summary')?.focus(); } }}><summary tabindex="0">Research view · compare semantics</summary>
      <p>These are readings under the current lens. Consensus combines WLO, JNB and WOE. Spread spans all eight methods.</p>
      <Show when={researchFailed()}><p role="status">Consensus unavailable: the research reading could not load.</p></Show>
      <Show when={research().some(row => row.readings.some(reading => reading.semantics !== 'dfquad-1' && reading['per-mille'] === null))}><p>On a map with a cycle, only DF-QuAD is defined.</p></Show>
      <For each={research().filter(row => roots().some(root => root.root === row.node) || detail()?.id === row.node).sort((a, b) => Number(b.node === detail()?.id) - Number(a.node === detail()?.id))}>{row => <article>
        <h4>{detail()?.id === row.node ? 'Selected node: ' : 'Answer root: '}{present(row.node)}</h4>
        <div class="map-research-table"><table><thead><tr><th scope="col">Semantics</th><th scope="col">Credence</th></tr></thead><tbody><For each={row.readings}>{reading => <tr><th scope="row">{{ 'dfquad-1': 'DF-QuAD', wlo: 'WLO', jnb: 'JNB', woe: 'WOE', glo: 'GLO', euler: 'Euler', qe: 'QE', mlp: 'MLP' }[reading.semantics] ?? reading.semantics}</th><td>{reading['per-mille'] === null ? 'Unavailable' : percent(reading['per-mille'])}</td></tr>}</For></tbody></table></div>
      </article>}</For>
    </details>
    <div class="map-board"><div class="map-side"><div class="map-worklist"><For each={[questionKey()]}>{() => <Worklist items={kitItems()} onTake={take} />}</For><Show when={kitItems().length === 0}><p class="map-empty">Nothing to do here.</p></Show>
      <For each={openWork().filter(item => item.kind === 'confirm' && hasPageDraftBesideStance(item.node))}>{item => <p class="map-draft-warning" role="status">Confirming the draft for {present(item.node)} will replace your current stance.</p>}</For>
      <Show when={openWork().some(item => item.kind === 'confirm')}><a href={attitudesUrl(props.space)}>Confirm pending drafts in Attitudes</a></Show>
      <Show when={taken()}>{item => <section class="map-taken" aria-label="Taken item" tabindex="-1" ref={takenPanel}><h3>{needLabel(item().kind)}: {present(item().node)}</h3>
        <Show when={item().kind === 'confirm'} fallback={<>
          <label for="taken-stance">Your credence: {percent(takenValue())}</label><input id="taken-stance" type="range" min="0" max="1000" step="10" value={takenValue()} onInput={event => setTakenValue(Number(event.currentTarget.value))} />
          <label for="taken-basis">Basis</label><select id="taken-basis" value={stanceBasis()} onChange={event => setStanceBasis(event.currentTarget.value as 'opinion' | 'assessment')}><option value="opinion">Opinion</option><option value="assessment">Assessment</option></select>
          <div class="actions"><button aria-disabled={busy()} onClick={() => void draftTaken(item())}>State your stance</button><button class="secondary" onClick={() => void inspect(item().node)}>Inspect</button><button class="secondary" onClick={() => setTaken(null)}>Close</button></div>
          <Show when={takenDrafted() === item().node}><p role="status">{props.space.startsWith('shared:') ? 'Your stance is pending confirmation in Attitudes.' : 'Your stance counts now.'}</p></Show>
        </>}><p>Drafts count only after you confirm them on the attitudes page.</p><Show when={hasPageDraftBesideStance(item().node)}><p class="map-draft-warning" role="status">Confirming the draft for {present(item().node)} will replace your current stance.</p></Show><a href={attitudesUrl(props.space)}>Confirm in Attitudes</a> <button class="secondary" onClick={() => setTaken(null)}>Close</button></Show>
      </section>}</Show></div>
      <Show when={exploration()}>{value => <Explore value={value()} present={present} busy={busy()} onSteer={(node, mode) => void steer(node, mode)} />}</Show>
    <For each={[questionKey()]}>{() => <Transcript records={transcripts()} mapNodes={nodes.map(node => node.id)} labels={Object.fromEntries(transcriptNodes().map(node => [node.id, present(node.id)]))} kinds={Object.fromEntries(transcriptNodes().map(node => [node.id, node.kind]))} selected={sourceNode() ?? detail()?.id} selectedLine={selectedLine()} onShow={ids => { setSelectedLine(null); setSourceNode(null); setDetail(null); setFromLine(ids); }} onOpen={id => void openTranscriptNode(id)} onImport={async (text, speakers, quotes, agent) => { try { await api('import-transcript', { space: props.space, question: props.question, text, speakers, quotes, agent }); } finally { void refresh(); } }} />}</For>
    </div>
    <section class="map-grid" aria-label="Claims"><h3>Claims and arguments</h3><For each={nodes.filter(node => node.kind !== 'edge')}>{node => <article class={cardClass('map-node-card', node.id)} data-node-id={node.id} tabindex="-1" {...swayHandlers(node.id)}>
      <div class="map-card-heading"><strong>{node.text}</strong><span class="map-marks">{renderMarks(node.id)}<Show when={isCrux(node.id)}><span class="map-crux-mark">Crux</span></Show></span></div>
      {renderRaisers(node.id)}{renderSway(node.id)}<small>{node.settled ? 'Settled' : 'Still changing'}</small>
      <div class="map-credence-track" role="meter" aria-label={`${node.text} credence`} aria-valuenow={node.credence} aria-valuemin="0" aria-valuemax="1000"><span class="map-credence-fill" style={{ width: `${node.credence / 10}%` }} /></div>
      <strong><Glide value={node.credence} previous={prior()[node.id]} label={`${node.text} credence`} /></strong> <button class="secondary" onClick={() => void inspect(node.id)}>Inspect</button>
      <Show when={transcripts().some(record => record.lines.some(line => line.nodes.includes(node.id)))}><button class="map-link" type="button" onClick={() => { const record = transcripts().find(record => record.lines.some(line => line.nodes.includes(node.id)))!; setSelectedLine(null); setSourceNode(node.id); queueMicrotask(() => { const first = record.lines.find(line => line.nodes.includes(node.id))!; const target = document.getElementById(`transcript-line-${record.id}-${first.turn}`); target?.scrollIntoView?.({ block: 'center' }); target?.focus(); }); }}>Show source lines</button></Show>
      <Show when={argumentsFor(node.id, 'support').length > 0 || argumentsFor(node.id, 'attack').length > 0}><div class="map-arguments">{renderCount(node.id)}{renderEdges(node.id, 'support', new Set([node.id]))}{renderEdges(node.id, 'attack', new Set([node.id]))}</div></Show>
    </article>}</For></section></div>
    <section aria-label="Cruxes"><h3>What would change the answer</h3><ol><For each={cruxes().filter(crux => liveNodes().some(node => node.id === crux.node))}>{crux => <li><button class="map-link map-crux-link" title={present(crux.node)} onClick={() => void inspect(crux.node)}><span class="map-clamp">{present(crux.node)}</span></button><span>Value of information {crux.voi.toFixed(2)} · Sway {crux.sway.toFixed(2)}</span></li>}</For></ol></section>
    <Show when={detail()}>{value => <section class="map-detail" aria-label="Node detail" tabindex="-1" ref={detailPanel}><h3>Inside {present(value().id)}</h3><button type="button" class="secondary" onClick={() => { clearStanceNotice(); setDetail(null); }}>Close detail</button><p>Base {percent(value().base)} · Credence {percent(value().credence)} · {value().settled ? 'Settled' : 'Still changing'} · {value().semantics}</p><Show when={detailReadFailed()}><p role="status">This detail could not be updated. Try again when the map changes.</p></Show><p>Current entries only. Earlier attitudes are not available here.</p>
      <Show when={hasRecordedAndLiveJudge(value().entries, props.space)}><p>Recorded demo and live judge assessments are separate current entries.</p></Show>
      <Show when={value().entries.some(entry => isRaiser(entry) && entrySource(entry, props.space).split(';').includes(`question:${props.question}`) === false && /(?:^|;)question:[^;]+/.test(entrySource(entry, props.space)))}><p>This claim was also raised from another question in this space.</p></Show>
      <ul class="map-raiser-values"><For each={value().entries.filter(isRaiser)}>{entry => <li><VoiceMark voice={entry.voice} /><span>Raised by {judgeLabel(entry, props.space)}</span></li>}</For></ul>
      <Show when={!nodes.some(node => node.id === value().id) && !value().entries.some(entry => entry.kind.endsWith('deliberation.impression'))}><p>This transcript claim is not connected to this question yet. Judge impressions appear here once it is connected.</p></Show>
      <div class="map-detail-attitudes"><DetailAttitudes rows={value().entries.filter(entry => !entry.kind.endsWith('deliberation.raise')).map(entry => ({ subject: `${percent(entry['per-mille'])} · ${entry.kind.endsWith('deliberation.impression') ? 'impression' : 'stance'}`, author: judgeLabel(entry, props.space), voice: entry.voice === 'self' ? '' : entry.voice, basis: entry.basis, state: entry.state, provenance: provenanceLabel(entry, props.space), history: 'Current only', actions: canDrop(entry) || canOpen(entry) ? <>
        <Show when={canDrop(entry) && value().entries.some(other => other.kind.endsWith('deliberation.stance') && other.voice === 'self' && other.state === 'stated')}><span>Confirming this draft will replace your current stance. </span></Show>
        <Show when={canDrop(entry)}><a href={attitudesUrl(props.space)}>Drop this draft in Attitudes</a></Show>
        <Show when={canOpen(entry)}><button type="button" class="secondary" aria-disabled={busy()} onClick={() => void write('retract', { node: value().id, kind: 'deliberation.stance', mode: 'own' })}>Retract</button></Show>
      </> : undefined }))} /></div>
      <Show when={utterances().length}><div class="map-detail-source"><h4>From the transcript · {utterances().length} source {utterances().length === 1 ? 'line' : 'lines'}</h4><ul><For each={utterances()}>{line => <li><button type="button" class="map-link" aria-current={selectedLine()?.transcript === line.transcript && selectedLine()?.turn === line.turn ? 'location' : undefined} onClick={() => showTranscriptLine(line)}>Transcript {line.transcript.slice(0, 12)}, turn {line.turn}, {line.speaker}</button><Show when={line.quote}>: “{line.quote}”</Show></li>}</For></ul></div></Show>
      <h4>Give a stance on {present(value().id)}</h4><label for="detail-stance">Your credence: {percent(stanceValue())}</label><input id="detail-stance" type="range" min="0" max="1000" step="10" value={stanceValue()} onInput={event => { setStanceValue(Number(event.currentTarget.value)); setDetailSliderDirty(true); }} /><button aria-disabled={busy()} onClick={() => void write('stance', { node: value().id, 'per-mille': stanceValue(), basis: stanceBasis(), mode: 'own' }, 'detail')}>State your stance</button><Show when={stanceNoticeAt() === 'detail' && draftedNode() === value().id}><p role="status">{props.space.startsWith('shared:') ? 'Your stance is pending confirmation in Attitudes.' : 'Your stance counts now.'}</p></Show>
      <Show when={value().entries.some(canRetractRaise)}><button class="secondary" aria-disabled={busy()} onClick={() => void write('retract', { node: value().id, kind: 'deliberation.raise', mode: 'own' })}>Retract raise</button></Show>
      <h4>Arguments and weights</h4><ul><For each={value().arguments}>{argument => <li>{presentPart(argument.source)} {argument.polarity === 'attack' ? 'argues against' : 'supports'} {presentPart(value().id)} · weight {argument.weight.toFixed(2)}</li>}</For></ul>
      <Proposals node={value().id} load={node => api<ProposalRecord[]>('proposals', { space: props.space, question: props.question, node })} present={present} onOpen={id => void inspect(id)} /></section>}</Show>
    <section class="map-participate" aria-label="Take part"><h3>Take part</h3><form onSubmit={event => { event.preventDefault(); if (blockedWrite()) return; if (!claimText().trim()) { writeError = true; setError('Enter a claim before raising it.'); return; } void write('raise-claim', { question: props.question, text: claimText().trim(), target: claimTarget() || null, polarity: claimTarget() ? claimPolarity() : null, mode: 'own' }); }}><h4>Raise a claim</h4><label for="claim-text">Claim</label><textarea id="claim-text" value={claimText()} onInput={event => setClaimText(event.currentTarget.value)} /><label for="claim-target">Target (optional)</label><select id="claim-target" value={claimTarget()} onChange={event => setClaimTarget(event.currentTarget.value)}><option value="">No target</option><For each={linkableNodes()}>{node => <option value={node.id}>{linkableLabel(node.id)}</option>}</For></select><label for="claim-polarity">Relation</label><select id="claim-polarity" value={claimPolarity()} onChange={event => setClaimPolarity(event.currentTarget.value as Polarity)}><option value="support">Supports</option><option value="attack">Attacks</option></select><button aria-disabled={busy()} type="submit">Raise claim</button></form>
    <form onSubmit={event => { event.preventDefault(); if (blockedWrite()) return; if (!edgeSource() || !edgeTarget()) return; void write('raise-edge', { question: props.question, polarity: edgePolarity(), source: edgeSource(), target: edgeTarget(), mode: 'own' }); }}><h4>Connect nodes</h4><label for="edge-source">Source</label><select id="edge-source" value={edgeSource()} onChange={event => setEdgeSource(event.currentTarget.value)}><option value="">Choose a node</option><For each={linkableNodes()}>{node => <option value={node.id}>{linkableLabel(node.id)}</option>}</For></select><label for="edge-target">Target</label><select id="edge-target" value={edgeTarget()} onChange={event => setEdgeTarget(event.currentTarget.value)}><option value="">Choose a node</option><For each={linkableNodes()}>{node => <option value={node.id}>{linkableLabel(node.id)}</option>}</For></select><label for="edge-polarity">Relation</label><select id="edge-polarity" value={edgePolarity()} onChange={event => setEdgePolarity(event.currentTarget.value as Polarity)}><option value="support">Supports</option><option value="attack">Attacks</option></select><button aria-disabled={busy()} type="submit">Raise edge</button></form>
    <form onSubmit={event => { event.preventDefault(); if (blockedWrite() || !stanceNode()) return; void write('stance', { node: stanceNode(), 'per-mille': formValue(), basis: stanceBasis(), mode: 'own' }); }}><h4>Give a stance</h4><Show when={draftedNode() && stanceNoticeAt() === 'form'}><p role="status">{props.space.startsWith('shared:') ? 'Your stance is pending confirmation in Attitudes.' : 'Your stance counts now. The answer and cruxes include it.'}</p></Show><label for="stance-node">Node</label><select id="stance-node" value={stanceNode()} onChange={event => { clearStanceNotice(); writeError = false; setError(''); setStanceNode(event.currentTarget.value); }}><option value="">Choose a node</option><For each={linkableNodes()}>{node => <option value={node.id}>{linkableLabel(node.id)}</option>}</For></select><label for="stance-value">Credence (per mille)</label><input id="stance-value" type="number" min="0" max="1000" value={formValue()} onInput={event => setFormValue(Number(event.currentTarget.value))} /><label for="stance-basis">Basis</label><select id="stance-basis" value={stanceBasis()} onChange={event => setStanceBasis(event.currentTarget.value as 'opinion' | 'assessment')}><option value="opinion">Opinion</option><option value="assessment">Assessment</option></select><button aria-disabled={busy()} type="submit">State your stance</button></form></section>
  </section>;
}
