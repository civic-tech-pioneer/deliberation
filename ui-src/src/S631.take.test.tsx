/** S631 take-back feedback for claims leaving the map (design/map/TECHNICAL.md section 6). @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import Map from './Map';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const claim = (id: string, text: string) => ({ id, text, kind: 'claim', polarity: null, source: null, target: null, credence: 500, settled: true, raised: true });
const edge = { id: 'e', text: '', kind: 'edge', polarity: 'support', source: 'a', target: 'r', credence: 500, settled: true, raised: true };
const entry = (kind: string, voice = 'self') => ({ author: voice, voice, kind: `local/deliberation#deliberation.${kind}`, 'per-mille': 720, basis: 'opinion', state: 'stated', provenance: `local/deliberation:demo:caller:page;operation:${kind === 'raise' ? 'raise-edge' : 'stance'}` });

it('S631 AC1 F-MAP-3 F-PAG-5 names a claim removed by retract and keeps its stance reachable', async () => {
  let retracted = false;
  const call = vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: retracted ? [claim('r', 'Plant shade trees')] : [claim('r', 'Plant shade trees'), claim('a', 'Shade cools the street'), edge] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 720, settled: true, semantics: 'dfquad-1', entries: args.node === 'e' ? [entry('raise')] : args.node === 'a' ? [entry('stance')] : [], arguments: [] } };
    if (name === 'api.retract') { retracted = true; return { ok: null }; }
    if (name === 'api.stance-target') return { ok: { subject: 'local/deliberation#claim:a', kind: 'local/deliberation#deliberation.stance' } };
    return { ok: [] };
  });
  window.watane = { call, on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card')).toHaveLength(2));
  await vi.waitFor(() => expect(host.querySelector('.map-edge-card button')).not.toBeNull());
  (host.querySelector('.map-edge-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  (Array.from(host.querySelectorAll('.map-detail button')).find(button => button.textContent === 'Retract raise') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card')).toHaveLength(1));
  const notice = host.querySelector('.map-removed-notice') as HTMLElement;
  expect(notice.querySelector('[role="status"]')?.textContent).toContain('“Shade cools the street”');
  expect(notice.textContent).toContain('Your stance on it is kept');
  expect(document.activeElement).toBe(notice);
  expect(host.querySelector('.map-detail')).toBeNull();
  (notice.querySelector('button') as HTMLButtonElement).click();
  expect(host.querySelector('.map-removed-detail')?.textContent).toContain('Your last stance seen on this page: 72.0%');
  expect(notice.querySelector('[role="status"]')?.contains(host.querySelector('.map-removed-detail'))).toBe(false);
  await vi.waitFor(() => expect(host.querySelector<HTMLAnchorElement>('.map-removed-detail a')?.href).toContain('subject=local%2Fdeliberation%23claim%3Aa'));
  expect(host.querySelector<HTMLAnchorElement>('.map-removed-detail a')?.href).toContain('kind=local%2Fdeliberation%23deliberation.stance');
});

it('S631 AC1 F-PAG-5 limits the notice to two names and a count', async () => {
  let retracted = false;
  const nodes = [claim('r', 'Root'), ...['Alpha', 'Beta', 'Gamma'].map((text, index) => claim(`c${index}`, text)), ...[0, 1, 2].map(index => ({ ...edge, id: `e${index}`, source: `c${index}` }))];
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: retracted ? [nodes[0]] : nodes } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: args.node === 'e0' ? [entry('raise')] : [], arguments: [] } };
    if (name === 'api.retract') { retracted = true; return { ok: null }; }
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelectorAll('.map-node-card')).toHaveLength(4));
  (host.querySelector('.map-edge-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  (Array.from(host.querySelectorAll('.map-detail button')).find(button => button.textContent === 'Retract raise') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-removed-notice')).not.toBeNull());
  const notice = host.querySelector('.map-removed-notice') as HTMLElement;
  expect(notice.querySelector('[role="status"]')?.textContent).toContain('“Alpha”, “Beta”');
  expect(notice.textContent).toContain('1 more');
  expect(notice.textContent).toContain('Any stance you gave on these claims is kept.');
  expect(notice.textContent).not.toContain('Gamma');
  (Array.from(notice.querySelectorAll('button')).find(button => button.textContent === 'View remaining claims') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('View Gamma'));
  (Array.from(notice.querySelectorAll('button')).find(button => button.textContent === 'View Gamma') as HTMLButtonElement).click();
  expect(notice.querySelector('.map-removed-detail')?.textContent).toContain('Gamma');
});

it('S631 F1.1 P1.1 leaves no also notice when only the retracted claim leaves', async () => {
  let retracted = false;
  window.watane = { call: vi.fn(async (name: string, args: { node?: string }) => {
    if (name === 'api.map') return { ok: { question: 'q', nodes: retracted ? [] : [claim('a', 'Lone claim')] } };
    if (name === 'api.inspect-question') return { ok: { id: args.node, base: 500, credence: 500, settled: true, semantics: 'dfquad-1', entries: [entry('raise')], arguments: [] } };
    if (name === 'api.retract') { retracted = true; return { ok: null }; }
    return { ok: [] };
  }), on: vi.fn() } as never;
  const host = document.createElement('div'); document.body.append(host);
  render(() => <Map identity="local/deliberation" space="demo" question="q" />, host);
  await vi.waitFor(() => expect(host.querySelector('.map-node-card button')).not.toBeNull());
  (host.querySelector('.map-node-card button') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).not.toBeNull());
  (Array.from(host.querySelectorAll('.map-detail button')).find(button => button.textContent === 'Retract raise') as HTMLButtonElement).click();
  await vi.waitFor(() => expect(host.querySelector('.map-detail')).toBeNull());
  expect(host.querySelector('.map-removed-notice')).toBeNull();
});
