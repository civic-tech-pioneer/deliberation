/** Human readable C4 refusals, owned by design/TECHNICAL.md sections 5–6. */
export function readableError(reason: unknown, subject?: string): string {
  const message = String(reason).replace(/^Error: /, '');
  if (message.includes('not_granted')) return 'Approve Deliberation in Attitudes to continue.';
  if (message.includes('transcript_mapping_changed')) return 'This transcript was already imported with a different speaker mapping. Its map was not changed.';
  if (message.includes('transcript_agent_consent_changed')) return 'This transcript was already imported with a different agent choice. Its map was not changed.';
  if (message.includes('transcript_quote_consent_changed')) return 'Quote permission changed. Stored quotes were removed if you turned it off; the map was not changed.';
  if (message.startsWith('extractor_failed:')) return 'The extractor failed. Try importing again after its agent is available.';
  if (message.startsWith('extractor_unavailable:')) return "The extractor's agent is not available. Import without agent extraction, or set it up and try again.";
  if (message.includes('provide_exactly_one_subject_or_question')) return 'Enter either a question or one approved subject ID.';
  if (message.includes('too_many_positions')) return 'Use at most five positions.';
  if (message.includes('node_wrong_space_or_kind')) return 'Select a node from this space and try again.';
  if (message.includes('node_not_in_map')) return 'Select a node from the current map and try again.';
  if (message.includes('empty_claim')) return 'Enter a claim before trying again.';
  if (message.includes('stance_out_of_range')) return 'Choose a stance from 0 to 1000, then try again.';
  if (message.includes('invalid_polarity')) return 'Choose support or attack, then try again.';
  if (message.includes('target_and_polarity_required_together')) return 'Choose both a target and a relation, or leave both blank.';
  if (message.includes('invalid_subject_id')) return 'Enter a valid approved subject ID.';
  if (message.includes('invalid_budget') || /out of range.*u32|u32.*out of range|invalid value.*u32|\$\.budget\b|expected u32/i.test(message)) return 'Choose a valid claim and round budget.';
  if (message.includes('not_creator')) return 'Only the person who opened this question can change it. Ask them to make this change.';
  if (message.includes('question_archived')) return 'This question is archived; open a new one to continue.';
  if (message.includes('invalid_kind')) return 'Attitudes refused this subject kind. Enter an approved subject ID.';
  if (message.includes('role_disabled')) return 'Enable this role in Attitudes, then try again.';
  if (message.includes('session_refused')) return "The proposer could not start an agent session. Deliberation tries up to three times, then stops for this question. Check the proposer's agent in the agent harness.";
  if (message.includes('unknown_question')) return 'Open a question from this space, then try again.';
  if (message.includes('question_missing')) return 'Open a question from this space, then try again.';
  if (message.includes('node_missing') || message.includes('target_missing') || message.includes('edge_source_missing') || message.includes('edge_target_missing')) return 'Select a claim from the current map, then try again.';
  if (message.includes('subject_missing')) return 'Choose a subject from this space, then try again.';
  if (message.includes('unsupported_semantics')) return 'Choose a supported answer method.';
  if (message.includes('demo_item_requires_claim')) return 'Select a claim for the demo replay.';
  if (message.startsWith('unsupported_role:')) return `The role ${message.slice('unsupported_role:'.length)} is not available here. Choose a supported role.`;
  if (message.startsWith('unsupported_judge:')) return `The judge ${message.slice('unsupported_judge:'.length)} is not available here. Choose a supported judge.`;
  if (message.startsWith('invalid_transition:')) return 'This deliberation cannot make that state change now. Refresh and check its current state.';
  if (message.includes('JudgeError')) return `The judge could not assess ${subject ?? 'this claim'}. Please try again later.`;
  if (message.startsWith('judge not available')) return `Judge not available for ${subject ?? 'this claim'}. Check its access in Attitudes or try again later.`;
  if (message.startsWith('proposer skipped:')) return 'Proposer skipped this argument. Check its role access or try again later.';
  const prose = message.replaceAll('_', ' ').replaceAll('-', ' ');
  return prose.charAt(0).toUpperCase() + prose.slice(1).replace(/[.: ]*$/, '') + '.';
}
