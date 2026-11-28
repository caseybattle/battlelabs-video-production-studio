// Shared by the text blocks (not a block: build.mjs only loads blocks/*.mjs, not subfolders).
// Legibility comes from the look, never from a fixed colour: a halo and a feathered scrim in the look's bg colour sit
// behind ink text. Light ink (noir-gold) gets a dark scrim, dark ink (candy, clean) a light one, so text holds over any plate.
const hexA = (hex, alpha) => hex + Math.round(alpha * 255).toString(16).padStart(2, '0');

// WCAG relative luminance and contrast ratio
const lin = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lum = (hex) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return 0.2126 * lin((n >> 16) / 255) + 0.7152 * lin(((n >> 8) & 255) / 255) + 0.0722 * lin((n & 255) / 255);
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Text colour to set on an accent fill: whichever of the look's bg and ink reads better on it.
export const onAccent = (c) => (contrast(c.bg, c.accent) >= contrast(c.ink, c.accent) ? c.bg : c.ink);

// Accent as a text colour only when it reads on the look's ground (3:1, large text); otherwise ink.
export const accentText = (c) => (contrast(c.accent, c.bg) >= 3 ? c.accent : c.ink);

// Vertical placement shared by the text blocks. Blocks sit in the compiler's platform safe box, so lower needs only a small gap.
export const place = (pos) => ({ lower: 'flex-end;padding-bottom:4%', center: 'center', upper: 'flex-start;padding-top:18%' })[pos];

// CSS declarations (no selector). halo goes on text, scrim on the element that wraps the text.
export const halo = (look, u) => {
  const bg = look.palette.bg;
  return `text-shadow:0 0 ${Math.round(3 * u)}px ${hexA(bg, 0.9)},0 0 ${Math.round(12 * u)}px ${hexA(bg, 0.75)},0 ${Math.round(4 * u)}px ${Math.round(28 * u)}px ${hexA(bg, 0.6)}`;
};
export const scrim = (look, u, alpha = 0.6) => {
  const bg = look.palette.bg;
  return `background:${hexA(bg, alpha)};box-shadow:0 0 ${Math.round(80 * u)}px ${Math.round(56 * u)}px ${hexA(bg, alpha)};border-radius:${Math.round(48 * u)}px`;
};

// Font size that fits `chars` characters of display type into `width` px (0.62 em per char is a safe average for the bundled fonts).
export const fit = (max, width, chars, em = 0.62) => Math.round(Math.min(max, width / (Math.max(1, chars) * em)));

// Split a "a | b | c" list var into trimmed non-empty items, with a readable error naming the block.
export const list = (id, name, s, max) => {
  const items = String(s).split('|').map((x) => x.trim()).filter(Boolean);
  if (!items.length || items.length > max) throw new Error(`block ${id}: var "${name}" needs 1-${max} items separated by "|" (got ${items.length})`);
  return items;
};

// Comma-separated number list ("12, 30.5, 18") -> numbers, with a readable error.
export const numbers = (id, name, s, n) => {
  const v = String(s).split(',').map((x) => Number(x.trim()));
  if (v.some((x) => !Number.isFinite(x)) || (n !== undefined && v.length !== n)) throw new Error(`block ${id}: var "${name}" must be ${n ?? 'some'} comma-separated numbers (got "${s}")`);
  return v;
};
