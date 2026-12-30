/** Deliberation management page, owned by design/TECHNICAL.md section 6. */
import { createSignal, For, onMount, Show } from 'solid-js';
import { type Lens, Subject } from './kit';
import C4LensSwitch from './C4LensSwitch';
import Map from './Map';
import Demo, { attitudesUrl } from './Demo';
import { readableError } from './readableError';

type Result<T> = { ok: T } | { err: string };
type Watane = { call: (name: string, args: unknown) => Promise<Result<unknown>>; on: (handler: (event: { type: string; function?: string; args?: { space?: string; question?: string } }) => void) => void };
declare global { interface Window { watane: Watane } }
type Budget = { claims: number; rounds: number };
type Governance = { budget: Budget; roles: string[]; judges: string[]; muted: string[] };
type Record = { id: string; subject: string; title: string; roots: string[]; creator: string; state: string; budget: Budget };
type Answer = { root: string; 'per-mille': number; settled: boolean };
const openConflict = 'The space changed while your question was opening; try again.';
const call = async <T,>(name: string, args: unknown): Promise<T> => {
  const result = await window.watane.call(`api.${name}`, args);
  if ('err' in result) throw new Error(result.err);
  return result.ok as T;
};

export default function App() {
  const [installedIdentity, setInstalledIdentity] = createSignal('');
  const [identityError, setIdentityError] = createSignal('');
  const saved = new URLSearchParams(window.location.search);
  const [space, setSpace] = createSignal(saved.get('space') || 'default');
  const [loaded, setLoaded] = createSignal('');
  const [rows, setRows] = createSignal<Record[]>([]);
  const [answers, setAnswers] = createSignal<{ [id: string]: Answer[] }>({});
  const [selected, setSelected] = createSignal(saved.get('question') || '');
  const [lens, setLens] = createSignal<Lens>({ voices: 'both', basis: 'both' });
  const [question, setQuestion] = createSignal('');
  const [subject, setSubject] = createSignal('');
  const [positions, setPositions] = createSignal('');
  const [readings, setReadings] = createSignal('');
  const [claims, setClaims] = createSignal(60);
  const [rounds, setRounds] = createSignal(1);
  const [governClaims, setGovernClaims] = createSignal(60);
  const [governRounds, setGovernRounds] = createSignal(1);
  const [governLoading, setGovernLoading] = createSignal(false);
  const [governLoaded, setGovernLoaded] = createSignal(false);
  const [governError, setGovernError] = createSignal('');
  const [governChanged, setGovernChanged] = createSignal(false);
  const [editedClaims, setEditedClaims] = createSignal(false);
  const [editedRounds, setEditedRounds] = createSignal(false);
  const [editedRoles, setEditedRoles] = createSignal(false);
  const [editedJudges, setEditedJudges] = createSignal(false);
  const [editedMuted, setEditedMuted] = createSignal(false);
  const [roles, setRoles] = createSignal('');
  const [judges, setJudges] = createSignal('');
  const [muted, setMuted] = createSignal('');
  const [clearRoles, setClearRoles] = createSignal(false);
  const [clearJudges, setClearJudges] = createSignal(false);
  const [clearMuted, setClearMuted] = createSignal(false);
  const [error, setErrorSignal] = createSignal('');
  const [needsAttitudes, setNeedsAttitudes] = createSignal(false);
  const setError = (message: string, code = '') => {
    setErrorSignal(message);
    setNeedsAttitudes(['not_granted', 'role_disabled', 'role_missing'].some(refusal => code.includes(refusal)));
  };
  const [busy, setBusy] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const creatorLabel = (creator: string) => creator === 'page' || creator === 'self' ? 'you' : creator.startsWith('agent:') ? `agent (${creator.slice(6)})` : creator;
  const active = () => rows().find(row => row.id === selected());
  let governanceRequest = 0;
  let lastGovernance: Governance | null = null;
  const governDirty = () => editedClaims() || editedRounds() || editedRoles() || editedJudges() || editedMuted();
  const readGovernance = (id: string, target: string, changed = false) => {
    const request = ++governanceRequest;
    setGovernLoading(true);
    void call<Governance>('governance', { space: target, question: id }).then(value => {
      if (request !== governanceRequest || selected() !== id || space().trim() !== target) return;
      if (!value || !Array.isArray(value.roles) || !Array.isArray(value.judges) || !Array.isArray(value.muted)) return;
      setGovernLoaded(true);
      setGovernError('');
      if (governDirty()) {
        if (changed && lastGovernance !== null && JSON.stringify(value) !== JSON.stringify(lastGovernance)) {
          setGovernChanged(true);
        }
        if (!editedClaims()) setGovernClaims(value.budget.claims);
        if (!editedRounds()) setGovernRounds(value.budget.rounds);
        if (!editedRoles()) setRoles(value.roles.join('\n'));
        if (!editedJudges()) setJudges(value.judges.join('\n'));
        if (!editedMuted()) setMuted(value.muted.join('\n'));
        lastGovernance = value;
        return;
      }
      setGovernClaims(value.budget.claims); setGovernRounds(value.budget.rounds);
      setRoles(value.roles.join('\n')); setJudges(value.judges.join('\n')); setMuted(value.muted.join('\n'));
      lastGovernance = value;
      setGovernChanged(false);
    }).catch(reason => {
      if (request === governanceRequest && selected() === id) setGovernError(readableError(reason));
    }).finally(() => { if (request === governanceRequest) setGovernLoading(false); });
  };
  const select = (id: string, target = space().trim()) => {
    const changed = id !== selected() || target !== loaded();
    if (changed) {
      setRoles(''); setJudges(''); setMuted('');
      setClearRoles(false); setClearJudges(false); setClearMuted(false);
      setEditedClaims(false); setEditedRounds(false); setEditedRoles(false); setEditedJudges(false); setEditedMuted(false);
      setGovernChanged(false); setGovernError('');
      setGovernLoaded(false);
      lastGovernance = null;
      const row = rows().find(value => value.id === id);
      setGovernClaims(row?.budget.claims ?? 60); setGovernRounds(row?.budget.rounds ?? 1);
      ++governanceRequest;
      setGovernLoading(false);
    }
    setSelected(id);
    if (changed && id) readGovernance(id, target);
    const url = new URL(window.location.href);
    url.searchParams.set('space', target);
    if (id) url.searchParams.set('question', id);
    else url.searchParams.delete('question');
    history.replaceState(null, '', url);
  };
  const lensArg = () => ({ ...lens(), dropped: [] as string[] });
  const split = (value: string) => value.split(/\r?\n/).map(part => part.trim()).filter(Boolean);
  const validBudget = (budget: Budget) => [budget.claims, budget.rounds].every(value => Number.isInteger(value) && value >= 1 && value <= 0xffffffff);
  const refreshNow = async (target = space().trim(), pick = '') => {
    if (!target) { setError('Enter a space.'); return; }
    setLoading(true);
    try {
      const listed = await call<Record[]>('list', { space: target });
      if (target !== space().trim()) return;
      setRows(listed);
      select(listed.some(row => row.id === (pick || selected())) ? (pick || selected()) : '', target);
      setLoaded(target);
      const values: (readonly [string, Answer[]])[] = [];
      for (let index = 0; index < listed.length; index += 8) {
        values.push(...await Promise.all(listed.slice(index, index + 8).map(async row => [row.id, await call<Answer[]>('answer', { space: target, question: row.id, lens: lensArg(), semantics: null })] as const)));
      }
      if (target === space().trim()) setAnswers(Object.fromEntries(values));
      if (error() !== openConflict) setError('');
    } catch (reason) { setError(readableError(reason), String(reason)); }
    finally { setLoading(false); }
  };
  let refreshing: Promise<void> | null = null;
  let queued: { target: string; pick: string } | null = null;
  const refresh = (target = space().trim(), pick = ''): Promise<void> => {
    queued = { target, pick: pick || (queued?.target === target ? queued.pick : '') };
    if (!refreshing) {
      refreshing = (async () => {
        while (queued) {
          const next = queued;
          queued = null;
          await refreshNow(next.target, next.pick);
        }
      })().finally(() => { refreshing = null; });
    }
    return refreshing;
  };
  const act = async (name: string, args: object) => {
    if (name === 'govern' && (editedClaims() || editedRounds()) && !validBudget({ claims: governClaims(), rounds: governRounds() })) { setError('Choose a valid claim and round budget.'); return; }
    setBusy(true);
    try {
      await call(name, { space: loaded(), ...args });
      if (name === 'govern') {
        setEditedClaims(false); setEditedRounds(false); setEditedRoles(false); setEditedJudges(false); setEditedMuted(false);
        setClearRoles(false); setClearJudges(false); setClearMuted(false);
        setGovernChanged(false);
      }
      await refresh();
      if (name === 'govern' && selected()) readGovernance(selected(), loaded());
    }
    catch (reason) { setError(String(reason).includes('role_missing') ? 'Enable this role in Attitudes, then try again.' : readableError(reason), String(reason)); }
    finally { setBusy(false); }
  };
  const open = async (event: SubmitEvent) => {
    event.preventDefault();
    const typed = question().trim(); const picked = subject().trim();
    if ((!typed && !picked) || (typed && picked)) { setError('Enter a question or subject ID.'); return; }
    if (split(positions()).length > 5) { setError('Use at most five positions.'); return; }
    if (split(positions()).length && split(readings()).length) { setError('Choose positions or readings, not both.'); return; }
    if (split(readings()).length > 3) { setError('Use at most three readings.'); return; }
    if (!validBudget({ claims: claims(), rounds: rounds() })) { setError('Choose a valid claim and round budget.'); return; }
    setBusy(true);
    try {
      const id = split(readings()).length
        ? await call<string>('open-readings', { space: loaded(), subject: picked || null, question: typed || null, readings: split(readings()) })
        : await call<string>('open', { space: loaded(), subject: picked || null, question: typed || null, positions: split(positions()) });
      await call('govern', { space: loaded(), question: id, budget: { claims: claims(), rounds: rounds() }, roles: null, judges: null, muted: null });
      setQuestion(''); setSubject(''); setPositions(''); setReadings(''); await refresh(); select(id);
    } catch (reason) { setError(String(reason).includes('state_conflict') ? openConflict : readableError(reason), String(reason)); }
    finally { setBusy(false); }
  };
  onMount(() => { void call<string>('identity', {}).then(value => { if (typeof value !== 'string' || !value.trim()) throw new Error('invalid installed identity'); setInstalledIdentity(value); }).catch(reason => setIdentityError(readableError(reason))); void refresh(); window.watane.on(event => { if (event.type === 'changed' || (event.type === 'event' && event.function === 'changed' && event.args?.space === loaded())) void refresh().then(() => { if (selected()) readGovernance(selected(), loaded(), true); }); }); });
  return <main>
    <header><p class="eyebrow">Deliberation / argument maps</p><h1>Deliberations</h1><p>Open a question, follow its answer, and govern exploration.</p></header>
    <section class="controls"><label for="space">Space</label><input id="space" value={space()} onInput={event => { setSpace(event.currentTarget.value); setError(''); }} /><button onClick={() => { select(''); void refresh(); }}>Show deliberations</button></section>
    <Show when={error()}><p role="alert" class="error">{error()}<Show when={needsAttitudes()}>{' '}<a href={attitudesUrl(space().trim())}>Open Attitudes for this space</a>.</Show></p></Show>
    <Show when={identityError()}><p role="alert" class="error">Could not read Deliberation's installed identity: {identityError()}</p></Show>
    <Show when={loading()}><p role="status">Loading deliberations…</p></Show>
    <C4LensSwitch {...lens()} onChange={value => { setLens(value); void refresh(); }} />
    <Demo space={loaded()} onOpen={(demoSpace, id) => {
      setSpace(demoSpace);
      void refresh(demoSpace, id);
    }} />
    <section aria-labelledby="list-title"><h2 id="list-title">Questions in this space</h2><Show when={rows().length === 0 && !loading()}><p class="empty">No deliberations here yet.</p></Show><ul><For each={rows()}>{row => <li><article><h3>{row.title}</h3><details><summary>Question subject ID</summary><Subject id={row.subject} title={row.title} /></details><p>State: {row.state} · Creator: {creatorLabel(row.creator)}</p><p>Answer: {answers()[row.id]?.length ? answers()[row.id].map(answer => `${Math.round(answer['per-mille'] / 10)}%`).join(' · ') : 'Pending'}</p><button class="secondary" onClick={() => { setError(''); select(row.id); }}>Inspect and govern</button></article></li>}</For></ul></section>
    <section aria-labelledby="open-title"><h2 id="open-title">Open a deliberation</h2><form onSubmit={event => void open(event)}><p>Enter a typed question or a subject ID whose kind you approved for Deliberation in Attitudes.</p><label for="question">Question</label><input id="question" value={question()} onInput={event => { setQuestion(event.currentTarget.value); setError(''); }} /><label for="known-subject">Previously approved subjects</label><select id="known-subject" value={subject()} onChange={event => { setSubject(event.currentTarget.value); setError(''); }}><option value="">Choose a known subject</option><For each={rows()}>{row => <option value={row.subject}>{row.title}</option>}</For></select><label for="subject">Other approved subject ID</label><input id="subject" value={subject()} onInput={event => { setSubject(event.currentTarget.value); setError(''); }} /><label for="positions">Positions (one per line, up to five)</label><textarea id="positions" value={positions()} onInput={event => { setPositions(event.currentTarget.value); setError(''); }} /><label for="readings">Readings (one per line, up to three, instead of positions)</label><textarea id="readings" value={readings()} onInput={event => { setReadings(event.currentTarget.value); setError(''); }} /><fieldset><legend>Budget</legend><label for="claims">Claims</label><input id="claims" type="number" min="1" value={claims()} onInput={event => { setClaims(Number(event.currentTarget.value)); setError(''); }} /><label for="rounds">Rounds</label><input id="rounds" type="number" min="1" value={rounds()} onInput={event => { setRounds(Number(event.currentTarget.value)); setError(''); }} /></fieldset><button disabled={busy() || loaded() !== space().trim()} type="submit">Open question</button></form></section>
    <Show when={active()}>{row => <><section aria-labelledby="govern-title">
      <h2 id="govern-title">Govern {row().title}</h2>
      <Show when={governError()}><p role="alert" class="error">Could not load saved governance: {governError()}</p></Show>
      <Show when={governError() && !governLoaded()}><button class="secondary" onClick={() => readGovernance(row().id, loaded())}>Retry saved governance</button></Show>
      <Show when={governChanged()}><p role="alert">Saved governance changed while you were editing. Review your edits before saving.</p></Show>
      <p>State: {row().state} · Budget: {row().budget.claims} claims, {row().budget.rounds} {row().budget.rounds === 1 ? 'round' : 'rounds'}</p>
      <fieldset disabled={governLoading() && !governDirty()}><legend>Budget</legend><label for="govern-claims">Claims</label><input id="govern-claims" type="number" min="1" value={governClaims()} onInput={event => { setGovernClaims(Number(event.currentTarget.value)); setEditedClaims(true); }} /><label for="govern-rounds">Rounds</label><input id="govern-rounds" type="number" min="1" value={governRounds()} onInput={event => { setGovernRounds(Number(event.currentTarget.value)); setEditedRounds(true); }} /></fieldset>
      <p>Questions opened here start with proposer and Jev. Enable the judge-claim and judge-edge roles in Attitudes for this space to allow live judge impressions. For older spaces, save governance once before enabling; a missing declaration returns role_missing. Those roles let every outside caller listed as a judge relay under them. This form shows the saved roles, judges and muted voices for this question. An emptied box keeps its saved list unless you check Clear.</p>
      <p>Enter the complete replacement list, one entry per line. A filled box replaces the current list when you save.</p>
      <label for="roles">Roles (one per line)</label><textarea id="roles" disabled={governLoading() && !governDirty()} value={roles()} onInput={event => { setRoles(event.currentTarget.value); setEditedRoles(true); setClearRoles(false); }} />
      <label for="clear-roles"><input id="clear-roles" type="checkbox" disabled={governLoading() && !governDirty()} checked={clearRoles()} onChange={event => { setClearRoles(event.currentTarget.checked); setEditedRoles(true); if (event.currentTarget.checked) setRoles(''); }} /> Clear roles</label>
      <Show when={clearRoles()}><p>Save will remove all roles.</p></Show>
      <label for="judges">Judges (one per line)</label><textarea id="judges" disabled={governLoading() && !governDirty()} value={judges()} onInput={event => { setJudges(event.currentTarget.value); setEditedJudges(true); setClearJudges(false); }} />
      <label for="clear-judges"><input id="clear-judges" type="checkbox" disabled={governLoading() && !governDirty()} checked={clearJudges()} onChange={event => { setClearJudges(event.currentTarget.checked); setEditedJudges(true); if (event.currentTarget.checked) setJudges(''); }} /> Clear judges</label>
      <Show when={clearJudges()}><p>Save will remove all judges.</p></Show>
      <label for="muted">Muted voices (one per line)</label><textarea id="muted" disabled={governLoading() && !governDirty()} value={muted()} onInput={event => { setMuted(event.currentTarget.value); setEditedMuted(true); setClearMuted(false); }} />
      <label for="clear-muted"><input id="clear-muted" type="checkbox" disabled={governLoading() && !governDirty()} checked={clearMuted()} onChange={event => { setClearMuted(event.currentTarget.checked); setEditedMuted(true); if (event.currentTarget.checked) setMuted(''); }} /> Clear muted voices</label>
      <Show when={clearMuted()}><p>Save will remove all muted voices.</p></Show>
      <div class="actions"><button disabled={busy() || governLoading() || (!governLoaded() && Boolean(governError()))} onClick={() => void act('govern', { question: row().id, budget: editedClaims() || editedRounds() ? { claims: governClaims(), rounds: governRounds() } : null, roles: !editedRoles() ? null : clearRoles() ? [] : split(roles()).length ? split(roles()) : null, judges: !editedJudges() ? null : clearJudges() ? [] : split(judges()).length ? split(judges()) : null, muted: !editedMuted() ? null : clearMuted() ? [] : split(muted()).length ? split(muted()) : null })}>Save governance</button><button disabled={busy()} onClick={() => void act('pause', { question: row().id })}>Pause</button><button disabled={busy()} onClick={() => void act('resume', { question: row().id })}>Resume</button><button disabled={busy()} onClick={() => void act('stop', { question: row().id })}>Stop</button><button disabled={busy()} onClick={() => void act('archive', { question: row().id })}>Archive</button></div>
    </section><Show when={installedIdentity()} fallback={<Show when={!identityError()}><p role="status">Loading installed identity…</p></Show>}><Map space={loaded()} question={row().id} state={row().state} identity={installedIdentity()} /></Show></>}</Show>
  </main>;
}
