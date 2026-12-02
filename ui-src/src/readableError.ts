/** Human readable C4 refusals, owned by design/TECHNICAL.md sections 5–6. */
export function readableError(reason: unknown, subject?: string): string {
  const message = String(reason).replace(/^Error: /, '');
  if (message.includes('not_granted')) return 'Approve Deliberation in Attitudes to continue.';
  if (message.includes('invalid_subject_id')) return 'Enter a valid approved subject ID.';
  if (message.includes('invalid_budget')) return 'Choose a valid claim and round budget.';
  if (message.startsWith('unsupported_role:')) return `The role ${message.slice('unsupported_role:'.length)} is not available here. Choose a supported role.`;
  if (message.startsWith('unsupported_judge:')) return `The judge ${message.slice('unsupported_judge:'.length)} is not available here. Choose a supported judge.`;
  if (message.startsWith('invalid_transition:')) return 'This deliberation cannot make that state change now. Refresh and check its current state.';
  if (message.includes('JudgeError')) return `The judge could not assess ${subject ?? 'this claim'}. Please try again later.`;
  if (message.startsWith('judge not available')) return `Judge not available for ${subject ?? 'this claim'}. Check its access in Attitudes or try again later.`;
  if (message.startsWith('proposer skipped:')) return 'Proposer skipped this argument. Check its role access or try again later.';
  const prose = message.replaceAll('_', ' ').replaceAll('-', ' ');
  return prose.charAt(0).toUpperCase() + prose.slice(1).replace(/[.: ]*$/, '') + '.';
}
