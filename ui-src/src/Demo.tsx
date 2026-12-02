/** Dedicated-space recorded demo handoff, owned by design/TECHNICAL.md section 6. */
import { createSignal, Show } from 'solid-js';

const attitudesUrl = () => {
  const url = new URL(window.location.href);
  url.hostname = url.hostname.replace(/^deliberation\./, 'attitudes.');
  if (!url.hostname.startsWith('attitudes.')) url.hostname = `attitudes.${url.hostname}`;
  url.pathname = '/';
  return url.toString();
};

export default function Demo(props: { space: string; onOpen: (space: string, question: string) => void }) {
  const demoSpace = () => 'demo';
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const start = async () => {
    const space = demoSpace().trim();
    if (!space || space === props.space) { setError('Choose a separate demo space.'); return; }
    setBusy(true);
    try {
      const result = await window.watane.call('api.open', { space, subject: null, question: 'Should our street plant shade trees?', positions: [] });
      if ('err' in result) throw new Error(result.err);
      const id = result.ok as string;
      setQuestion(id); props.onOpen(space, id);
      const lens = { voices: 'both', basis: 'both', dropped: [] };
      const map = await window.watane.call('api.map', { space, question: id, lens });
      if ('err' in map) throw new Error(map.err);
      const root = (map.ok as { nodes: { id: string }[] }).nodes[0]?.id;
      if (!root) throw new Error('Demo question has no claim item.');
      const physical = await window.watane.call('api.demo-item', { space, node: root });
      if ('err' in physical) throw new Error(physical.err);
      setItem(physical.ok as string); setError('');
    } catch (reason) {
      const message = String(reason);
      setError(message.includes('not_granted')
        ? 'Approve Deliberation for the demo space in Attitudes, then start again.'
        : message.includes('JudgeError')
          ? 'The judge could not complete the demo. Please try again later.'
          : `The demo could not start: ${message.replace(/^Error: /, '').replaceAll('_', ' ').replaceAll('-', ' ')}.`);
    }
    finally { setBusy(false); }
  };
  const [question, setQuestion] = createSignal('');
  const [item, setItem] = createSignal('');
  return <section aria-label="Recorded demo" class="demo-preview">
    <h2>Try a recorded question</h2>
    <p>Start a question in a separate demo space, then replay the shipped cassettes on the Attitudes page. The owner marks the space as a demo there; recorded answers carry recorded provenance. The replay does not write into your current space.</p>
    <p>Download <a href="/demo/cassette.json" download="cassette.json">demo/cassette.json</a> for the proposer and <a href="/demo/judge.json" download="judge.json">demo/judge.json</a> for the judge. In Attitudes, mark the demo space, then replay each file against the claim item ID. Each replay records one role result with recorded provenance.</p>
    <label for="demo-space">Demo space</label><input id="demo-space" value={demoSpace()} readOnly /><button disabled={busy() || !demoSpace().trim() || demoSpace().trim() === props.space} onClick={() => void start()}>Start demo</button><Show when={error()}><p role="alert">{error()}</p></Show>
    <Show when={item()}><p role="status">Claim item ID for both replays: <code>{item()}</code></p></Show><a href={attitudesUrl()}>Open Attitudes to replay cassette</a>
    <p>After replay, return to see the live map, answer, and cruxes. A confirmed stance can move the answer.</p>
    <label for="demo-question">Demo question ID</label><input id="demo-question" aria-label="Demo question ID" value={question()} onInput={event => setQuestion(event.currentTarget.value)} />
    <button disabled={!demoSpace().trim() || !question().trim()} onClick={() => props.onOpen(demoSpace().trim(), question().trim())}>View live demo</button>
  </section>;
}
