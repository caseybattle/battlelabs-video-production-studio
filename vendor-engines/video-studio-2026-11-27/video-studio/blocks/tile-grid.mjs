// Tile grid: generic letter tiles. Rows of letters drop in on a spring in diagonal order (top-left first), then one row
// can light up tile by tile in the accent. Rows are "WORD | PLAY"; a space leaves an empty slot. A board of letters,
// not any game's UI. Tile styling and spring landing follow the house block letter-burst (registry bottom-up-letters);
// no registry item does a generic letter board (catalog checked: wordmark-tiles, mk-placeholder-grid are different).
import { onAccent, list } from './_lib/legible.mjs';

export default {
  id: 'tile-grid',
  vars: {
    rows: { type: 'string', required: true, maxLength: 60 },
    lit_row: { type: 'number', default: 0 },
    position: { type: 'enum', options: ['center', 'upper'], default: 'center' },
    // left: shorter rows pad on the right (a board). center: each row is centered (a stacked logo, e.g. WORD over POP).
    align: { type: 'enum', options: ['left', 'center'], default: 'left' },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const rows = list('tile-grid', 'rows', vars.rows.toUpperCase(), 5).map((r) => Array.from(r));
    const cols = Math.max(...rows.map((r) => r.length));
    if (cols > 8) throw new Error('block tile-grid: rows are at most 8 letters');
    const lit = Math.round(vars.lit_row) - 1;
    if (lit >= rows.length) throw new Error(`block tile-grid: lit_row ${vars.lit_row} but only ${rows.length} rows`);
    const gap = Math.round(12 * u);
    const tile = Math.round(Math.min(170 * u, (0.86 * W - gap * (cols - 1)) / cols, (0.5 * H - gap * (rows.length - 1)) / rows.length));
    const upper = vars.position === 'upper';
    // W/H are the platform safe box: the drop starts no higher than the box top, so a falling tile never shows outside the
    // safe zone (2026-11-29: the WORD|POP end card flagged an "O" above the Reels top inset for 0.3 s mid-drop)
    const gridTop = upper ? 0.22 * W : (H - rows.length * Math.round(tile * 1.06) - gap * (rows.length - 1)) / 2;
    const drop = Math.max(0, Math.round(Math.min(0.6 * H, gridTop)));
    const centered = vars.align === 'center';
    // visual column of a tile, so the diagonal drop order follows what is on screen when rows are centered
    const col = (r, j) => (centered ? j + (cols - r.length) / 2 : j);
    const js = [];
    let last = 0;
    rows.forEach((r, i) => r.forEach((ch, j) => {
      if (ch === ' ') return;
      const t = 0.1 + (i + col(r, j)) * m.stagger * 1.5;
      last = Math.max(last, t);
      js.push(`tl.fromTo("#${p}-t${i}-${j}",{opacity:0,y:${-drop}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.pop}"},${t.toFixed(3)});`);
    }));
    if (lit >= 0) {
      const t = last + m.enter_s * 0.8;
      rows[lit].forEach((ch, j) => {
        if (ch === ' ') return;
        const tj = t + j * m.stagger * 1.5;
        js.push(`tl.fromTo("#${p}-t${lit}-${j}",{backgroundColor:"${c.surface}",color:"${c.ink}"},{backgroundColor:"${c.accent}",color:"${onAccent(c)}",duration:${m.ui_s},ease:"${m.enter}",immediateRender:false},${tj.toFixed(3)});
tl.fromTo("#${p}-t${lit}-${j}",{scale:1.14},{scale:1,duration:${m.ui_s * 2},ease:"${m.pop}",immediateRender:false},${tj.toFixed(3)});`);
      });
    }
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.8"><div class="${p}-grid">${rows.map((r, i) => `<div class="${p}-row">${Array.from({ length: centered ? r.length : cols }, (_, j) => {
        const ch = r[j] ?? ' ';
        return ch === ' ' ? `<span class="${p}-gap"></span>` : `<span id="${p}-t${i}-${j}" class="${p}-t">${esc(ch)}</span>`;
      }).join('')}</div>`).join('')}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${upper ? 'flex-start' : 'center'};padding-top:${upper ? '22%' : '0'}}
.${p}-grid{display:flex;flex-direction:column;gap:${gap}px}
.${p}-row{display:flex;gap:${gap}px;justify-content:${centered ? 'center' : 'flex-start'}}
.${p}-gap{width:${tile}px;height:${Math.round(tile * 1.06)}px}
.${p}-t{display:flex;align-items:center;justify-content:center;width:${tile}px;height:${Math.round(tile * 1.06)}px;border-radius:${Math.round(tile * 0.18)}px;background:${c.surface};color:${c.ink};box-shadow:0 ${Math.round(tile * 0.07)}px 0 ${c.mid},0 ${Math.round(tile * 0.12)}px ${Math.round(tile * 0.2)}px rgba(0,0,0,0.22);font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(tile * 0.62)}px}`,
      js: js.join('\n'),
    };
  },
};
