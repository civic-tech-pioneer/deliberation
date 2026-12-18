/** S331 r1 review regressions: every queued node keeps its steer (design/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Explore, { type Exploration } from './Explore';
import { Glide } from './Map';

afterEach(() => { document.body.innerHTML = ''; });

it('regress_S331_eleventh_auto_node_keeps_its_steer (F1.1, F-SHW-D5)', () => {
  const queue = Array.from({ length: 11 }, (_, i) => ({ node: `n${i}`, voi: 0.5 - i * 0.01, rounds: 0, priority: 0.5 - i * 0.01, steer: 'auto' as const }));
  const value: Exploration = { state: 'exploring', now: null, next: 'n0', queue, stopped: null, 'claims-used': 11, 'rounds-used': 1, budget: { claims: 60, rounds: 3 }, threshold: 0.01 };
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Explore value={value} present={id => `Claim ${id}`} busy={false} onSteer={() => {}} />, host);
  const groups = Array.from(host.querySelectorAll('.map-queue fieldset.map-steer'));
  expect(groups.map(group => group.querySelector('legend')?.textContent)).toEqual(queue.map(item => `Steer Claim ${item.node}`));
  for (const group of groups) expect(Array.from(group.querySelectorAll('input')).map(input => input.value)).toEqual(['auto', 'expand', 'stop']);
});

it('regress_S331_remounted_value_glides_from_its_last_reading (P1.1, F-SHW-2)', async () => {
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Glide value={900} previous={500} label="Answer" />, host);
  const number = host.querySelector('.kit-value-number')!;
  expect(number.textContent).toBe('50.0%');
  expect(host.querySelector('.kit-sr')?.textContent).toBe('Answer: 90.0%');
  await vi.waitFor(() => expect(number.textContent).toBe('90.0%'), { timeout: 10000 });
});
