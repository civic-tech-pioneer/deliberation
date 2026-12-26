/** Shared refusal wording tests, owned by design/TECHNICAL.md section 6. */
import { expect, it } from 'vitest';
import { readableError } from './readableError';

it('regress_S589_page_call_limit_explains_retry', () => {
  expect(readableError('too many page calls')).toBe('Too many page calls at once. Wait a moment and try again.');
});

it('regress_S303_session_refused_does_not_blame_role', () => {
  const message = readableError('proposer skipped: session_refused');
  expect(message).not.toMatch(/role (permissions|access)|Attitudes/i);
  expect(message).toMatch(/agent session/i);
  expect(message).toMatch(/agent harness/i);
  expect(message).toMatch(/tries up to three times, then stops for this question/i);
  expect(message).not.toMatch(/retries automatically/i);
});

it('regress_S303_session_refused_promises_no_retry_it_cannot_keep', () => {
  expect(readableError('proposer skipped: session_refused')).not.toMatch(/retries automatically/i);
});

it('ac1_known_refusals_give_actions', () => {
  expect(readableError(new Error('not_granted'))).toContain('Approve Deliberation');
  expect(readableError(new Error('unsupported_judge:someone-else'))).toContain('Choose a supported judge.');
  expect(readableError('proposer skipped: claim_missing')).toContain('Check its role access');
});

it('S380 r1 P1.6 semantics_unavailable explains the cycle and gives a next step', () => {
  const message = readableError('semantics_unavailable');
  expect(message).toMatch(/cycle/i);
  expect(message).toMatch(/Choose|Open|Remove|Try/);
});

it('ac2_generic_and_judge_errors_are_sentences', () => {
  expect(readableError(new Error('claim_missing'))).toBe('Claim missing.');
  expect(readableError('page_raise_not_found')).toBe('Already taken back.');
  expect(readableError('page_stance_not_found')).toBe('Already taken back.');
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

it('s296_ac2_old_and_new_u32_errors_keep_budget_advice', () => {
  for (const message of ['value out of range for u32', 'WataneError: $.budget.claims: expected u32.']) {
    expect(readableError(message)).toBe('Choose a valid claim and round budget.');
  }
});

it('s296_ac3_every_known_refusal_offers_a_next_step', () => {
  for (const code of ['not_granted', 'invalid_subject_id', 'invalid_budget', 'not_creator', 'question_archived', 'invalid_kind', 'role_disabled', 'unknown_question', 'question_missing', 'node_missing', 'target_missing', 'edge_source_missing', 'edge_target_missing', 'subject_missing', 'unsupported_semantics', 'demo_item_requires_claim', 'unsupported_role:sorter', 'unsupported_judge:other', 'invalid_transition:paused:archived', 'judge not available']) {
    expect(readableError(code), code).toMatch(/\b(Approve|Enter|Choose|Ask|Open|Enable|Select|Refresh|Check|try again)\b/i);
  }
});

it('s300_ac2_logic_refusals_offer_next_steps', () => {
  for (const code of ['empty_claim', 'stance_out_of_range', 'invalid_polarity', 'target_and_polarity_required_together']) {
    expect(readableError(code)).toMatch(/Enter|Choose/);
    expect(readableError(code)).not.toContain('_');
  }
});

it('regress_S300_reachable_refusals_give_a_next_step', () => {
  for (const code of ['provide_exactly_one_subject_or_question', 'too_many_positions', 'node_wrong_space_or_kind', 'node_not_in_map']) {
    expect(readableError(code), code).toMatch(/Enter|Use|Select/);
  }
});

it('S414 P1.7 reading and position refusals give clear next steps', () => {
  for (const code of ['duplicate_positions', 'too_many_readings', 'too_few_readings', 'duplicate_readings', 'mixed_positions_and_readings']) {
    expect(readableError(code), code).toMatch(/Use|Enter|Choose/);
    expect(readableError(code), code).not.toContain('_');
  }
});

it('regress_S343_transcript_refusals_are_readable', () => {
  expect(readableError('transcript_agent_consent_changed')).toContain('different agent choice');
  expect(readableError('transcript_quote_consent_changed')).toContain('Quote permission changed');
  expect(readableError('extractor_failed:scripted')).toContain('Try importing again');
  expect(readableError('extractor_unavailable:Error::Refused([Refusal { field: "profile" }])')).toContain('agent is not available');
  expect(readableError('extractor_unavailable:Error::Refused([Refusal { field: "profile" }])')).not.toMatch(/Error::|Refusal \{/);
});

it('S417 F-EXP-8 #135 P2.1 a second proposer skip keeps its advice and names its proposer', () => {
  expect(readableError('proposer-2 skipped: invalid_response')).toBe('Proposer-2 skipped this argument. Check its role access or try again later.');
  expect(readableError('proposer skipped: invalid_response')).toBe('Proposer skipped this argument. Check its role access or try again later.');
  expect(readableError('proposer-2 skipped: session_refused')).toMatch(/^The proposer-2 could not start .*Check the proposer-2's agent/);
});
