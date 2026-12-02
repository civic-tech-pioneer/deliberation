/** Recorded preview of one question, owned by design/TECHNICAL.md section 6. */
import { createSignal, For, Show } from 'solid-js';

type Result<T> = { ok: T } | { err: string };
type Watane = { call: (name: string, args: unknown) => Promise<Result<unknown>> };
const cassette = [
  { answer: 500, caption: 'Question opened', cards: ['Should our street plant shade trees?'] },
  { answer: 640, caption: 'An argument arrives', cards: ['Should our street plant shade trees?', 'Shade trees can cool the walking route.'] },
  { answer: 720, caption: 'A stance is drafted', cards: ['Should our street plant shade trees?', 'Shade trees can cool the walking route.'] },
] as const;
const call = async <T,>(name: string, args: object): Promise<T> => {
  const result = await (window.watane as Watane).call(`api.${name}`, args);
  if ('err' in result) throw new Error(result.err);
  return result.ok as T;
};

export default function Demo(props: { space: string; onOpen: (question: string) => void }) {
  const [step, setStep] = createSignal(-1);
  const [questionId, setQuestionId] = createSignal('');
  const [claimId, setClaimId] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  const advance = async () => {
    setBusy(true);
    try {
      if (step() === -1) {
        const id = await call<string>('open', { space: props.space, subject: null, question: cassette[0].cards[0], positions: [] });
        setQuestionId(id); props.onOpen(id);
      } else if (step() === 0) {
        const id = await call<string>('raise-claim', { space: props.space, question: questionId(), text: cassette[1].cards[1], target: null, polarity: null, mode: 'own' });
        setClaimId(id);
      } else if (step() === 1) {
        await call('stance', { space: props.space, node: claimId(), 'per-mille': 800, basis: 'opinion', mode: 'draft' });
      }
      setStep(value => value + 1);
      setError('');
    } catch (reason) { setError(String(reason)); }
    finally { setBusy(false); }
  };
  return <section aria-label="Recorded demo" class="demo-preview">
    <h2>Try a recorded question</h2>
    <p>Recorded preview in this demo space. The answer values below are from a local cassette and illustrate how a map can grow. The live C4 answer may differ.</p>
    <Show when={error()}><p role="alert" class="error">{error()}</p></Show>
    <Show when={step() < 0}><button disabled={busy()} onClick={() => void advance()}>Start demo</button></Show>
    <Show when={step() >= 0}><p class="eyebrow">Recorded preview · {cassette[Math.min(step(), 2)].caption}</p><p class="demo-preview-answer">{cassette[Math.min(step(), 2)].answer / 10}%</p><div class="demo-preview-cards"><For each={[...cassette[Math.min(step(), 2)].cards]}>{card => <article>{card}</article>}</For></div><Show when={step() === 2}><p>The stance is a draft awaiting confirmation; it has not changed the live answer. Confirm it on the attitudes page to include it in the persisted map.</p></Show><Show when={step() < 2}><button disabled={busy()} onClick={() => void advance()}>Next recorded step</button></Show></Show>
    <style>{`.demo-preview { margin: 2rem 0; padding: 1.5rem; border: 1px solid var(--kit-border); border-radius: 14px; background: var(--kit-surface); } .demo-preview-answer { font: 600 clamp(2.5rem, 8vw, 4rem)/1 var(--kit-font-heading); color: var(--kit-accent); } .demo-preview-cards { display: flex; flex-wrap: wrap; gap: .75rem; margin: 1rem 0; } .demo-preview-cards article { flex: 1 1 180px; }`}</style>
  </section>;
}
