/** Test mock guard for API argument names, owned by design/TECHNICAL.md section 5. */
import wit from '../../wit/deliberation.wit?raw';

const signatures = new Map<string, string[]>();
for (const match of wit.matchAll(/^\s*%?([\w-]+): (?:async )?func\(([^)]*)\)/gm)) {
  signatures.set(match[1], match[2].split(',').filter(Boolean).map(field => field.trim().split(':')[0]));
}

export function witChecked<T>(mock: (name: string, args: Record<string, unknown>) => T) {
  return (name: string, args: unknown): T => {
    const fields = signatures.get(name.replace(/^api\./, ''));
    if (!fields) throw new Error(`Unknown WIT call: ${name}`);
    if (args === null || typeof args !== 'object' || Array.isArray(args)) throw new Error(`${name} requires an argument record`);
    const actual = Object.keys(args).sort();
    const expected = [...fields].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(`${name} fields ${actual.join(',')} do not match WIT ${expected.join(',')}`);
    }
    return mock(name, args as Record<string, unknown>);
  };
}
