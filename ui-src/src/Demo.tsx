/** Typed live demo and recorded offline preview, owned by design/TECHNICAL.md sections 5–6. */
import { createSignal, Show } from 'solid-js';
import { readableError } from './readableError';

export const attitudesUrl = (space: string) => {
  const url = new URL(window.location.href);
  url.hostname = url.hostname.replace(/^deliberation\./, 'attitudes.');
  if (!url.hostname.startsWith('attitudes.')) url.hostname = `attitudes.${url.hostname}`;
  url.pathname = '/';
  url.search = `?space=${encodeURIComponent(space)}`;
  return url.toString();
};

export default function Demo(props: { space: string; onOpen: (space: string, question: string) => void }) {
  const [question, setQuestion] = createSignal('');
  const [liveBusy, setLiveBusy] = createSignal(false);
  const [liveStatus, setLiveStatus] = createSignal('');
  const [liveFailed, setLiveFailed] = createSignal(false);
  const [liveNeedsAttitudes, setLiveNeedsAttitudes] = createSignal(false);
  const startLive = async () => {
    setError(''); setNeedsAttitudes(false);
    const typed = (document.getElementById('demo-question') as HTMLInputElement | null)?.value.trim() || question().trim();
    if (!typed) { setLiveStatus('Type a question to explore.'); return; }
    setQuestion(typed);
    setLiveBusy(true);
    setLiveStatus('Opening your question in the demo space…');
    setLiveFailed(false);
    setLiveNeedsAttitudes(false);
    try {
      const opened = await window.watane.call('api.open', { space: 'demo', subject: null, question: typed, positions: [] });
      if ('err' in opened) throw new Error(opened.err);
      const id = opened.ok as string;
      setLiveStatus('Starting the proposers and Jev…');
      const governed = await window.watane.call('api.govern', { space: 'demo', question: id, budget: { claims: 4, rounds: 1 }, roles: ['proposer', 'proposer-2'], judges: ['jev'], muted: [] });
      if ('err' in governed) throw new Error(governed.err);
      props.onOpen('demo', id);
      setLiveStatus('');
    } catch (reason) {
      setLiveFailed(true);
      const message = String(reason);
      setLiveNeedsAttitudes(message.includes('not_granted') || message.includes('role_disabled') || message.includes('role_missing'));
      setLiveStatus(message.includes('not_granted') ? 'Approve Deliberation for the demo space in Attitudes, then try again.' : message.includes('role_disabled') || message.includes('role_missing') ? 'Enable both proposer roles in Attitudes, then try again.' : message.includes('state_conflict') ? 'The demo space changed while your question was opening; try again.' : `The live demo could not start: ${readableError(message)}`);
    } finally { setLiveBusy(false); }
  };
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const [needsAttitudes, setNeedsAttitudes] = createSignal(false);
  const [previewSpace, setPreviewSpace] = createSignal('demo-preview');
  const start = async () => {
    setLiveStatus(''); setLiveFailed(false); setLiveNeedsAttitudes(false);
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
      setNeedsAttitudes(message.includes('not_granted') || message.includes('role_disabled') || message.includes('role_missing'));
      setError(message.includes('not_granted')
        ? 'Approve Deliberation for the preview space in Attitudes, then try again.'
        : message.includes('state_conflict')
          ? 'Another preview was starting at the same time; try again.'
        : message.includes('live_attitudes_present')
          ? 'This space already has live attitudes, so recorded replay cannot start here. Enter a new empty preview space and try again.'
        : message.includes('role_disabled') || message.includes('role_missing')
          ? 'Enable proposer-claim and demo-judge-claim for this space in Attitudes, then try again.'
          : `The demo could not start: ${readableError(message)}`);
    } finally { setBusy(false); }
  };
  return <><section aria-label="Live demo" class="demo-preview">
    <h2>Explore your question live</h2>
    <p>Two proposers explore your question and Jev judges their claims. The small budget ends the run automatically.</p>
    <p>After starting, follow the Exploration and What needs attention sections in the map below.</p>
    <label for="demo-question">Your question</label><input id="demo-question" value={question()} onInput={event => setQuestion(event.currentTarget.value)} />
    <button class="primary" disabled={liveBusy() || !props.space} onClick={() => void startLive()}>Explore live</button>
    <Show when={liveStatus()}><p role={liveFailed() ? 'alert' : 'status'}>{liveStatus()}<Show when={liveNeedsAttitudes()}>{' '}<a href={attitudesUrl('demo')}>Open Attitudes for this space</a></Show></p></Show>
  </section><section aria-label="Offline preview" class="demo-preview">
    <h2>Offline preview</h2>
    <p>Start a question about shade trees in a separate preview space. Its proposer and judge answers are recorded; your live questions stay separate.</p>
    <label for="preview-space">Preview space</label><input id="preview-space" value={previewSpace()} onInput={event => setPreviewSpace(event.currentTarget.value)} />
    <button class="primary" disabled={busy()} onClick={() => void start()}>Start offline preview</button>
    <Show when={busy()}><p role="status">Starting the demo…</p></Show>
    <Show when={error()}><p role="alert">{error()} <Show when={needsAttitudes()}><a href={attitudesUrl(previewSpace())}>Open Attitudes for this space</a></Show></p></Show>
  </section></>;
}
