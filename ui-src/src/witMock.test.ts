/** Pins the WIT argument guard of the demo mocks, owned by design/TECHNICAL.md section 5. */
import { expect, it } from 'vitest';
import { witChecked } from './witMock';

it('s392_p3_6_wit_guard_refuses_missing_extra_and_unknown_fields', () => {
  const mock = witChecked(() => 'ok');
  expect(mock('api.worklist', { space: 's', question: 'q', lens: {} })).toBe('ok');
  expect(mock('api.run-demo', { space: 's' })).toBe('ok');
  expect(() => mock('api.worklist', { space: 's', question: 'q' })).toThrow(/do not match WIT/);
  expect(() => mock('api.list', { space: 's', lens: {} })).toThrow(/do not match WIT/);
  expect(() => mock('api.nope', {})).toThrow(/Unknown WIT call/);
  expect(() => mock('api.list', null)).toThrow(/argument record/);
  expect(() => mock('api.list', [])).toThrow(/argument record/); // S417 #135 P2.6
});
