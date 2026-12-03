/** One-click capability-owned recorded demo, owned by design/TECHNICAL.md sections 5–6. */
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
  return <section aria-label="Recorded demo" class="demo-preview">
    <h2>Try a recorded question</h2>
    <p>Start a question about shade trees in the demo space. Its proposer and judge answers are recorded; your current space stays separate.</p>
    <button class="primary" disabled={busy()} onClick={() => void start()}>Start demo</button>
    <Show when={busy()}><p role="status">Starting the demo…</p></Show>
    <Show when={error()}><p role="alert">{error()} <Show when={needsAttitudes()}><a href={attitudesUrl()}>Open Attitudes for this space</a></Show></p></Show>
  </section>;
}
