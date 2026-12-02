/** Shared refusal wording tests, owned by design/TECHNICAL.md section 6. */
import { expect, it } from 'vitest';
import { readableError } from './readableError';

it('ac1_known_refusals_give_actions', () => {
  expect(readableError(new Error('not_granted'))).toContain('Approve Deliberation');
  expect(readableError(new Error('unsupported_judge:someone-else'))).toContain('Choose a supported judge.');
  expect(readableError('proposer skipped: claim_missing')).toContain('Check its role access');
});

it('ac2_generic_and_judge_errors_are_sentences', () => {
  expect(readableError(new Error('claim_missing'))).toBe('Claim missing.');
  expect(readableError(new Error('JudgeError'), 'Trees give shade')).toBe('The judge could not assess Trees give shade. Please try again later.');
});

it('ac3_each_known_refusal_gives_a_next_step', () => {
  for (const code of ['role_disabled', 'unknown_question', 'node_missing', 'unsupported_semantics', 'demo_item_requires_claim']) {
    expect(readableError(code), code).toMatch(/\b(Choose|Open|Select|Enable|Refresh)\b/);
  }
});

it('ac4_host_budget_error_is_human_readable', () => {
  expect(readableError('WataneError: $.budget.claims: expected u32.')).toBe('Choose a valid claim and round budget.');
  expect(readableError('proposer skipped: role_disabled')).toBe('Enable this role in Attitudes, then try again.');
});
