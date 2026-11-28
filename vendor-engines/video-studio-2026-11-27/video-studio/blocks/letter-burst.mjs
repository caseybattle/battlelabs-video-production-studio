// Letter burst: the word's letters start piled at the centre and burst out to their slots on tiles, landing on a spring.
// Splitter idea adapted from the HyperFrames registry component bottom-up-letters; the scatter is seeded (ctx.rng).
export default {
  id: 'letter-burst',
  vars: {
    word: { type: 'string', required: true, maxLength: 12 },
    tiles: { type: 'boolean', default: true },
    position: { type: 'enum', options: ['center', 'upper'], default: 'center' },
  },
  render({ p, vars, look, m, W, u, rng, esc }) {
    const letters = Array.from(vars.word.toUpperCase().replace(/\s+/g, ''));
    const gap = Math.round(14 * u);
    const tile = Math.round(Math.min(190 * u, (0.84 * W - gap * (letters.length - 1)) / letters.length));
    const step = tile + gap, mid = (letters.length - 1) / 2;
    const { palette: c, fonts: f } = look;
    const from = letters.map((_, i) => [
      Math.round((mid - i) * step + (rng() - 0.5) * tile * 0.6),
      Math.round((rng() - 0.5) * tile * 0.8),
      Math.round((rng() - 0.5) * 80),
    ]);
    const tileCss = vars.tiles
      ? `background:${c.surface};border-radius:${Math.round(tile * 0.18)}px;box-shadow:0 ${Math.round(tile * 0.08)}px 0 ${c.mid};`
      : '';
    const upper = vars.position === 'upper';
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.8"><div class="${p}-row">${letters
        .map((ch, i) => `<span id="${p}-l${i}" class="${p}-l">${esc(ch)}</span>`).join('')}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${upper ? 'flex-start' : 'center'};padding-top:${upper ? '28%' : '0'}}
.${p}-row{display:flex;gap:${gap}px}
.${p}-l{display:flex;align-items:center;justify-content:center;width:${tile}px;height:${Math.round(tile * 1.08)}px;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(tile * 0.68)}px;color:${c.ink};${tileCss}}`,
      js: `${JSON.stringify(from)}.forEach(function(o,i){
  tl.fromTo("#${p}-l"+i,{opacity:0,x:o[0],y:o[1],rotation:o[2],scale:0.25},{opacity:1,x:0,y:0,rotation:0,scale:1,duration:${m.enter_s},ease:"${m.pop}"},0.1+i*${m.stagger});
});`,
    };
  },
};
