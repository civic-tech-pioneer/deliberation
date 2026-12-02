/** S288 user-sim red test: known refusal codes tell the person what to do (#37), owned by design/TECHNICAL.md sections 5–6. */
import { describe, expect, it } from 'vitest';
import { readableError } from './readableError';

describe('regress_S288_refusal_advice', () => {
  it.each(['not_creator', 'question_archived', 'invalid_kind'])('%s is advice, not the code restated', code => {
    const text = readableError(new Error(code));
    expect(text.toLowerCase()).not.toBe(`${code.replaceAll('_', ' ')}.`);
  });
});
