/** Typed live demo and recorded offline preview, owned by design/TECHNICAL.md sections 5–6. */
import { createEffect, createSignal, onCleanup, onMount, Show } from 'solid-js';
import { readableError } from './readableError';

const attitudesUrl = (space: string) => {
  const url = new URL(window.location.href);
  url.hostname = url.hostname.replace(/^deliberation\./, 'attitudes.');
  if (!url.hostname.startsWith('attitudes.')) url.hostname = `attitudes.${url.hostname}`;
  url.pathname = '/';
  url.search = `?space=${encodeURIComponent(space)}`;
  return url.toString();
};

export default function Demo(props: { space: string; activeQuestion?: string; onOpen: (space: string, question: string) => void }) {
  const [question, setQuestion] = createSignal('');
  const [liveBusy, setLiveBusy] = createSignal(false);
  const [liveStatus, setLiveStatus] = createSignal('');
  const [liveNeedsAttitudes, setLiveNeedsAttitudes] = createSignal(false);
  const [liveId, setLiveId] = createSignal('');
  const updateLive = async (id: string) => {
    const [plan, work] = await Promise.all([
      window.watane.call('api.exploration', { space: 'demo', question: id }),
      window.watane.call('api.worklist', { space: 'demo', question: id }),
    ]);
    if (id !== liveId()) return;
    const value = 'ok' in plan && plan.ok && typeof plan.ok === 'object' ? plan.ok as { stopped?: string | null; 'rounds-used'?: number; budget?: { rounds: number } } : null;
    const failures = 'ok' in work && Array.isArray(work.ok) ? work.ok as { kind: string; detail: string }[] : [];
    const off = failures.some(item => item.kind === 'failure' && item.detail.includes('proposer skipped: role_disabled'));
    const judge = failures.some(item => item.kind === 'failure' && item.detail.includes('judge not available'));
    setLiveNeedsAttitudes(off);
    if (value?.stopped === 'budget') setLiveStatus(`Exploration ended: budget spent (${value['rounds-used'] ?? 0} of ${value.budget?.rounds ?? 1} rounds).${off ? ' A proposer was off; enable it in Attitudes before another run.' : ''}${judge ? ' Jev was not available for a claim.' : ''}`);
    else if (value?.stopped) setLiveStatus(`Exploration ended: ${value.stopped}.${off ? ' A proposer was off; enable it in Attitudes.' : ''}${judge ? ' Jev was not available for a claim.' : ''}`);
    else if (off) setLiveStatus('A proposer is off. Enable it in Attitudes; this question will retry.');
    else if (judge) setLiveStatus('Jev is not available for a claim. The map shows what was explored.');
    else setLiveStatus('Waiting for the proposers to pick up the question. The map updates as claims arrive; Jev assesses them. Exploration ends after one round or four claims.');
  };
  onMount(() => {
    const timer = window.setInterval(() => { if (liveId()) void updateLive(liveId()); }, 1000);
    onCleanup(() => window.clearInterval(timer));
  });
  createEffect(() => {
    if (props.space === 'demo' && props.activeQuestion) { setLiveId(props.activeQuestion); void updateLive(props.activeQuestion); }
    else if (props.space !== 'demo') { setLiveId(''); setLiveStatus(''); }
  });
  const startLive = async () => {
    const typed = question().trim();
    if (!typed) { setLiveStatus('Type a question to explore.'); return; }
    setLiveBusy(true);
    setLiveStatus('Opening your question in the demo space…');
    setLiveNeedsAttitudes(false);
    try {
      const opened = await window.watane.call('api.open', { space: 'demo', subject: null, question: typed, positions: [] });
      if ('err' in opened) throw new Error(opened.err);
      const id = opened.ok as string;
      setLiveStatus('Starting the proposers and Jev…');
      const governed = await window.watane.call('api.govern', { space: 'demo', question: id, budget: { claims: 4, rounds: 1 }, roles: ['proposer', 'proposer-2'], judges: ['jev'], muted: [] });
      if ('err' in governed) throw new Error(governed.err);
      setLiveId(id);
      props.onOpen('demo', id);
      setLiveStatus('Waiting for the proposers to pick up the question. The map updates as claims arrive; Jev assesses them. Exploration ends after one round or four claims.');
    } catch (reason) {
      const message = String(reason);
      setLiveNeedsAttitudes(message.includes('not_granted') || message.includes('role_disabled') || message.includes('role_missing'));
      setLiveStatus(message.includes('not_granted') ? 'Approve Deliberation for the demo space in Attitudes, then try again.' : message.includes('role_disabled') || message.includes('role_missing') ? 'Enable both proposer roles in Attitudes, then try again.' : `The live demo could not start: ${readableError(message)}`);
    } finally { setLiveBusy(false); }
  };
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const [needsAttitudes, setNeedsAttitudes] = createSignal(false);
  const [previewSpace, setPreviewSpace] = createSignal('demo-preview');
  const start = async () => {
    setBusy(true);
    try {
      const target = previewSpace().trim();
      if (!target) { setError('Enter a preview space.'); return; }
      const result = await window.watane.call('api.run-demo', { space: target });
      if ('err' in result) throw new Error(result.err);
      setError('');
      setNeedsAttitudes(false);
      props.onOpen(target, result.ok as string);
    } catch (reason) {
      const message = String(reason);
      setNeedsAttitudes(!message.includes('live_attitudes_present'));
      setError(message.includes('not_granted')
        ? 'Approve Deliberation for the preview space in Attitudes, then try again.'
        : message.includes('live_attitudes_present')
          ? 'This space already has live attitudes, so recorded replay cannot start here. Enter a new empty preview space and try again.'
        : message.includes('role_disabled') || message.includes('role_missing')
          ? 'Enable the demo roles for this space in Attitudes, then try again.'
          : `The demo could not start: ${readableError(message)}`);
    } finally { setBusy(false); }
  };
  return <><section aria-label="Live demo" class="demo-preview">
    <h2>Explore your question live</h2>
    <p>Two proposers explore your question and Jev judges their claims. The small budget ends the run automatically.</p>
    <label for="demo-question">Your question</label><input id="demo-question" value={question()} onInput={event => setQuestion(event.currentTarget.value)} />
    <button class="primary" disabled={liveBusy() || !props.space} onClick={() => void startLive()}>Explore live</button>
    <Show when={liveStatus()}><p role="status">{liveStatus()} <Show when={liveNeedsAttitudes()}><a href={attitudesUrl('demo')}>Open Attitudes for this space</a></Show></p></Show>
  </section><section aria-label="Offline preview" class="demo-preview">
    <h2>Offline preview</h2>
    <p>Start a question about shade trees in a separate preview space. Its proposer and judge answers are recorded; your live questions stay separate.</p>
    <label for="preview-space">Preview space</label><input id="preview-space" value={previewSpace()} onInput={event => setPreviewSpace(event.currentTarget.value)} />
    <button class="primary" disabled={busy()} onClick={() => void start()}>Start offline preview</button>
    <Show when={busy()}><p role="status">Starting the demo…</p></Show>
    <Show when={error()}><p role="alert">{error()} <Show when={needsAttitudes()}><a href={attitudesUrl(previewSpace())}>Open Attitudes for this space</a></Show></p></Show>
  </section></>;
}
