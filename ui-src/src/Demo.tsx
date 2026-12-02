/** Read-only recorded demo handoff, owned by design/TECHNICAL.md section 6. */
import { createSignal } from 'solid-js';

const attitudesUrl = () => {
  const url = new URL(window.location.href);
  url.hostname = url.hostname.replace(/^deliberation\./, 'attitudes.');
  if (!url.hostname.startsWith('attitudes.')) url.hostname = `attitudes.${url.hostname}`;
  url.pathname = '/';
  return url.toString();
};

export default function Demo(props: { space: string; onOpen: (space: string, question: string) => void }) {
  const [demoSpace, setDemoSpace] = createSignal(props.space || 'demo');
  const [question, setQuestion] = createSignal('');
  return <section aria-label="Recorded demo" class="demo-preview">
    <h2>Try a recorded question</h2>
    <p>Use a separate demo space. Open a question in that space, then replay the shipped cassette on the Attitudes page. The owner marks the space as a demo there; recorded answers carry recorded provenance. The replay does not write into your current space.</p>
    <p>Choose <code>tests/demo.json</code> in Attitudes and enter the created claim item ID. The owner page replays one recorded role result for one item at a time.</p>
    <label for="demo-space">Demo space</label><input id="demo-space" value={demoSpace()} onInput={event => setDemoSpace(event.currentTarget.value)} />
    <a href={attitudesUrl()}>Open Attitudes to replay cassette</a>
    <p>After replay, return to see the live map, answer, and cruxes. A confirmed stance can move the answer.</p>
    <label for="demo-question">Demo question ID</label><input id="demo-question" aria-label="Demo question ID" value={question()} onInput={event => setQuestion(event.currentTarget.value)} />
    <button disabled={!demoSpace().trim() || !question().trim()} onClick={() => props.onOpen(demoSpace().trim(), question().trim())}>View live demo</button>
  </section>;
}
