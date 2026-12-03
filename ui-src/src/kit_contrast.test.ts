/// <reference types="vite/client" />
/** Kit token contrast at WCAG 2.2 AA in light and dark, owned by design/TECHNICAL.md section 6 ("Look: Drift"). */
import { expect, test } from 'vitest';
import css from './kit/tokens.css?raw';
import pageCss from './styles.css?raw';
import mapCss from './Map.css?raw';

type Theme = Record<string, string>;
type Check = { fg: string; bg: string; min: number; what: string };

/** The `--kit-*` hex tokens of the light `:root` and of the dark `prefers-color-scheme` block. */
export function themes(source: string): { light: Theme; dark: Theme } {
  const read = (block: string): Theme => Object.fromEntries([...block.matchAll(/--kit-([\w-]+):\s*(#[0-9a-fA-F]{6}|\d+%)/g)].map(m => [m[1], m[2]]));
  const darkAt = source.indexOf('@media (prefers-color-scheme: dark)');
  if (darkAt < 0) throw new Error('no dark theme');
  const lightBlock = /:root\s*\{([^}]*)\}/.exec(source.slice(0, darkAt))?.[1] ?? '';
  const darkBlock = /:root\s*\{([^}]*)\}/.exec(source.slice(darkAt))?.[1] ?? '';
  const light = read(lightBlock);
  return { light, dark: { ...light, ...read(darkBlock) } };
}

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
const linear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (hex: string) => 0.2126 * linear(channel(hex, 0)) + 0.7152 * linear(channel(hex, 1)) + 0.0722 * linear(channel(hex, 2));
export const ratio = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** The glass card: the surface at `alpha` over what lies behind it, as the compositor blends it. */
const over = (top: string, alpha: number, under: string) => '#' + [0, 1, 2].map(i => Math.round(channel(top, i) * alpha + channel(under, i) * (1 - alpha)).toString(16).padStart(2, '0')).join('');

/** Every pair the kit and the page draw: text 4.5:1, control edges and voice marks 3:1. */
export function checks(t: Theme): Check[] {
  const need = (name: string) => { const v = t[name]; if (!v?.startsWith('#')) throw new Error(`--kit-${name} missing`); return v; };
  const alpha = parseFloat(t['glass-a'] ?? '100') / 100;
  const grounds: [string, string][] = [['paper', need('paper')], ['aur-1', need('aur-1')], ['aur-2', need('aur-2')], ['aur-3', need('aur-3')]];
  const cards: [string, string][] = [['surface', need('surface')], ['surface-2', need('surface-2')],
    ...grounds.map(([n, c]): [string, string] => [`glass over ${n}`, over(need('surface'), alpha, c)])];
  const out: Check[] = [];
  const text = (fg: string, bgs: [string, string][]) => bgs.forEach(([n, bg]) => out.push({ fg: need(fg), bg, min: 4.5, what: `text ${fg} on ${n}` }));
  const edge = (fg: string, bgs: [string, string][]) => bgs.forEach(([n, bg]) => out.push({ fg: need(fg), bg, min: 3, what: `edge ${fg} on ${n}` }));
  text('ink', [...grounds, ...cards]);
  text('muted', [...grounds, ...cards]);
  text('accent', [['paper', need('paper')], ...cards]);
  text('danger', [['paper', need('paper')], ['surface', need('surface')]]);
  text('accent-ink', [['accent', need('accent')]]);
  text('hl-ink', [['hl', need('hl')]]);
  text('agent', [['agent-paper', need('agent-paper')], ['surface', need('surface')]]);
  text('split-ink', [['split-paper', need('split-paper')]]);
  edge('control-border', [['paper', need('paper')], ...cards]);
  edge('accent', [['paper', need('paper')], ...cards]);
  edge('agent', [['agent-paper', need('agent-paper')], ...cards]);
  return out;
}

export const failures = (source: string) => Object.entries(themes(source)).flatMap(([theme, t]) =>
  checks(t).filter(c => ratio(c.fg, c.bg) < c.min).map(c => `${theme}: ${c.what} ${ratio(c.fg, c.bg).toFixed(2)} < ${c.min}`));

test('kit tokens pass WCAG 2.2 AA in light and dark', () => {
  expect(failures(css)).toEqual([]);
  expect(checks(themes(css).dark).length).toBeGreaterThan(40);
});

test('the dark theme sets its own values, not the light ones', () => {
  const { light, dark } = themes(css);
  for (const name of ['paper', 'surface', 'ink', 'muted', 'accent', 'agent', 'agent-paper', 'split-ink', 'split-paper', 'control-border']) expect(dark[name]).not.toBe(light[name]);
});

test('a value that drops fails the check', () => {
  const swap = (name: string, value: string) => css.replace(new RegExp(`(--kit-${name}:\\s*)#[0-9a-fA-F]{6}`), `$1${value}`);
  expect(failures(swap('muted', '#B8BCC8')).join()).toContain('light: text muted on');
  expect(failures(swap('agent', '#FFB08F')).join()).toContain('light: edge agent on agent-paper');
  expect(failures(swap('split-ink', '#ADA2F5')).join()).toContain('light: text split-ink on split-paper');
  expect(failures(swap('control-border', '#C9CCD6')).join()).toContain('light: edge control-border on surface');
  const darkMuted = css.replace(/(@media \(prefers-color-scheme: dark\)[\s\S]*?--kit-muted:\s*)#[0-9a-fA-F]{6}/, '$1#3A3F55');
  expect(failures(darkMuted).join()).toContain('dark: text muted on');
});

test('the page and the kit draw only kit colours, never the consent look', () => {
  const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const source of [css, pageCss, mapCss].map(code)) {
    expect(source).not.toMatch(/\bdouble\b/);
    expect(source).not.toMatch(/https?:|\/\//);
  }
  expect(code(pageCss)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  expect(code(pageCss)).not.toMatch(/\b(?:rgba?|hsla?|oklch|oklab)\(/);
  expect(code(mapCss)).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/);
  expect(code(mapCss)).not.toMatch(/\bcolor-mix\(|\b(?:white(?!-space)|black|red|green|blue|gray|grey|orange|purple|yellow|pink|cyan|magenta)\b/i);
});

test('page and map remove motion and the mover ring for reduced motion', () => {
  expect(pageCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[^{]*\{[^}]*animation-duration:\s*0\.01ms !important;[^}]*transition-duration:\s*0\.01ms !important/);
  expect(mapCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.map-node-card, \.map-edge-card \{ animation: none; \}/);
  expect(mapCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.map-credence-fill \{ transition: none; \}/);
  expect(mapCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.map-mover \{ box-shadow: none; \}/);
});

// The badge must remain one word on narrow claim and edge cards.
test('s320_ac1_crux_badge_never_wraps', () => {
  const rule = /\.map-crux-mark\s*\{([^}]*)\}/.exec(mapCss)?.[1] ?? '';
  expect(rule).toMatch(/white-space:\s*nowrap/);
  expect(rule).toMatch(/flex:\s*0 0 auto/);
});
