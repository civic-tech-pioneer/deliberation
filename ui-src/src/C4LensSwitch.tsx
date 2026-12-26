/** The page's three C4 voice lenses using the shared kit style (TECHNICAL 6). */
import type { Lens } from './kit';

export default function C4LensSwitch(props: Lens & { onChange: (lens: Lens) => void }) {
  return <fieldset class="kit-lens"><legend>Lens</legend>
    <label>Voices <select aria-label="Voices" value={props.voices} onChange={event => props.onChange({ voices: event.currentTarget.value as Lens['voices'], basis: props.basis })}><option value="both">People and agents</option><option value="people">People</option><option value="agents">Agents</option></select></label>
    <label>Basis <select aria-label="Basis" value={props.basis} onChange={event => props.onChange({ voices: props.voices, basis: event.currentTarget.value as Lens['basis'] })}><option value="both">Opinions and assessments</option><option value="opinion">Opinions</option><option value="assessment">Assessments</option></select></label>
  </fieldset>;
}
