/** Typed live demo and recorded offline preview, owned by design/TECHNICAL.md sections 5–6. */
import { createSignal, Show } from 'solid-js';
import { readableError } from './readableError';

const attitudesUrl = () => {
  const url = new URL(window.location.href);
  url.hostname = url.hostname.replace(/^deliberation\./, 'attitudes.');
  if (!url.hostname.startsWith('attitudes.')) url.hostname = `attitudes.${url.hostname}`;
  url.pathname = '/';
  url.search = '?space=demo';
  return url.toString();
};

export default function Demo(props: { space: string; onOpen: (space: string, question: string) => void }) {
  const [question, setQuestion] = createSignal('');
  const [liveBusy, setLiveBusy] = createSignal(false);
  const [liveStatus, setLiveStatus] = createSignal('');
  const [liveNeedsAttitudes, setLiveNeedsAttitudes] = createSignal(false);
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
  const start = async () => {
    setBusy(true);
    try {
      const result = await window.watane.call('api.run-demo', { space: 'demo' });
      if ('err' in result) throw new Error(result.err);
      setError('');
      setNeedsAttitudes(false);
      props.onOpen('demo', result.ok as string);
    } catch (reason) {
      const message = String(reason);
      setNeedsAttitudes(!message.includes('live_attitudes_present'));
      setError(message.includes('not_granted')
        ? 'Approve Deliberation for the demo space in Attitudes, then try again.'
        : message.includes('live_attitudes_present')
          ? 'This space already has live attitudes, so recorded replay cannot start here. Use an empty demo space.'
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
    <Show when={liveStatus()}><p role="status">{liveStatus()} <Show when={liveNeedsAttitudes()}><a href={attitudesUrl()}>Open Attitudes for this space</a></Show></p></Show>
  </section><section aria-label="Recorded demo" class="demo-preview">
    <h2>Offline preview</h2>
    <p>Start a question about shade trees in the demo space. Its proposer and judge answers are recorded; your current space stays separate.</p>
    <button class="primary" disabled={busy()} onClick={() => void start()}>Start demo</button>
    <Show when={busy()}><p role="status">Starting the demo…</p></Show>
    <Show when={error()}><p role="alert">{error()} <Show when={needsAttitudes()}><a href={attitudesUrl()}>Open Attitudes for this space</a></Show></p></Show>
  </section></>;
}
