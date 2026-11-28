// Shared by the hx-* blocks (heat-broadcast look, 2026-11-24): flat panels, the look's semantic colours,
// drawn icons and a 9-way placement. Original code. Not a block (build.mjs only loads blocks/*.mjs).
export const sem = (look) => {
  const c = look.palette, s = look.semantic || {};
  return { loss: s.loss || c.accent, ok: s.ok || '#2DBE6C', accent: c.accent, ink: c.ink, mid: c.mid, warn: s.warn || c.accent };
};
// kind -> colour: bad/loss = red, ok/kept = green, info/num/accent = brand orange, plain = mid grey
export const kindCol = (look, k) => { const x = sem(look); return ({ bad: x.loss, loss: x.loss, ok: x.ok, kept: x.ok, info: x.accent, num: x.accent, accent: x.accent, warn: x.warn, plain: x.mid, ink: x.ink })[k] || x.accent; };
export const ICON = {
  ok: '<path d="M6 12.5l4 4 8-9" />',
  bad: '<path d="M7 7l10 10M17 7L7 17" />',
  warn: '<path d="M12 6v8" /><path d="M12 17.6v0.4" />',
  info: '<path d="M6 12h11M13 7l5 5-5 5" />',
  plain: '<circle cx="12" cy="12" r="2.2" />',
  lock: '<rect x="6" y="11" width="12" height="9" rx="1.5" /><path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11" />',
};
// position -> flex alignment in the safe box
export const POS = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];
export const place = (pos) => {
  const [v, h] = pos === 'center' ? ['center', 'center'] : pos.includes('-') ? pos.split('-') : ['top', 'bottom'].includes(pos) ? [pos, 'center'] : ['center', pos];
  const map = { top: 'flex-start', bottom: 'flex-end', left: 'flex-start', right: 'flex-end', center: 'center' };
  return `align-items:${map[v]};justify-content:${map[h]}`;
};
export const split = (s) => String(s ?? '').split('|').map((x) => x.trim());
