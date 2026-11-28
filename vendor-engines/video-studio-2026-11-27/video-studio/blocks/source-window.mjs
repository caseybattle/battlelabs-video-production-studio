// Source window: a browser window rebuilt from text (never a screenshot): a chrome bar with the page URL, the site
// name, the page's real headline and date, then the paragraph with the sentence that backs the spoken line. A marker
// sweeps across that sentence at `sweep_at`. Optional `note` lands under the window as one short line (e.g. what the
// guide could not confirm). Copy must be the page's own words, verbatim; the spec owns sourcing.
// Marker sweep adapted from the HyperFrames registry components marker-highlight / inline-highlight (as
// callout-highlight); window rise and 3D settle adapted from the AI Revolution "source window + highlight sweep" shot.
const hexA = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

export default {
  id: 'source-window',
  vars: {
    site: { type: 'string', required: true, maxLength: 32 },
    url: { type: 'string', required: true, maxLength: 90 },
    headline: { type: 'string', required: true, maxLength: 90 },
    date: { type: 'string', default: '', maxLength: 40 },
    lead: { type: 'string', default: '', maxLength: 200 },
    quote: { type: 'string', required: true, maxLength: 200 },
    tail: { type: 'string', default: '', maxLength: 200 },
    sweep_at: { type: 'number', default: 1.0 },
    note: { type: 'string', default: '', maxLength: 48 },
    note_at: { type: 'number', default: 2.0 },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const page = c.ink, text = c.bg; // light page, dark type: reads as a real web page, from the look's own pair
    const ww = Math.round(Math.min(W * 0.9, 1320 * u));
    const hs = Math.round(52 * u), bs = Math.round(36 * u), ss = Math.round(28 * u);
    const pad = Math.round(48 * u);
    const sweep = Math.max(0.3, vars.sweep_at);
    const note = vars.note ? `<div id="${p}-note" class="${p}-note"><span class="${p}-nbar"></span><span>${esc(vars.note)}</span></div>` : '';
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-col" class="${p}-col"><div id="${p}-win" class="${p}-win">
<div class="${p}-bar"><i></i><i></i><i></i><span class="${p}-url">${esc(vars.url)}</span></div>
<div class="${p}-page"><div class="${p}-site">${esc(vars.site)}</div><h1 class="${p}-h">${esc(vars.headline)}</h1>${vars.date ? `<div class="${p}-date">${esc(vars.date)}</div>` : ''}
<p class="${p}-body">${vars.lead ? esc(vars.lead) + ' ' : ''}<span id="${p}-q" class="${p}-q">${esc(vars.quote)}</span>${vars.tail ? ' ' + esc(vars.tail) : ''}</p></div>
</div>${note}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;perspective:${Math.round(2400 * u)}px}
.${p}-col{display:flex;flex-direction:column;align-items:flex-start;gap:${Math.round(26 * u)}px}
.${p}-win{width:${ww}px;border-radius:${Math.round(18 * u)}px;overflow:hidden;background:${page};box-shadow:0 ${Math.round(40 * u)}px ${Math.round(120 * u)}px ${hexA(c.bg, 0.85)},0 0 0 ${Math.max(1, Math.round(1.5 * u))}px ${hexA(c.mid, 0.4)}}
.${p}-bar{height:${Math.round(58 * u)}px;background:${c.surface};display:flex;align-items:center;gap:${Math.round(12 * u)}px;padding:0 ${Math.round(24 * u)}px}
.${p}-bar i{width:${Math.round(15 * u)}px;height:${Math.round(15 * u)}px;border-radius:50%;background:${hexA(c.mid, 0.55)}}
.${p}-url{margin-left:${Math.round(18 * u)}px;flex:1;height:${Math.round(42 * u)}px;line-height:${Math.round(42 * u)}px;border-radius:${Math.round(18 * u)}px;background:${hexA(c.bg, 0.65)};color:${c.mid};font-family:'${f.body.family}';font-weight:600;font-size:${Math.round(28 * u)}px;padding:0 ${Math.round(20 * u)}px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.${p}-page{padding:${Math.round(pad * 0.8)}px ${pad}px ${pad}px}
.${p}-site{font-family:'${f.body.family}';font-weight:800;font-size:${ss}px;letter-spacing:.02em;color:${hexA(text, 0.65)};margin-bottom:${Math.round(10 * u)}px}
.${p}-h{margin:0;font-family:'${f.body.family}';font-weight:800;font-size:${hs}px;line-height:1.12;color:${text}}
.${p}-date{margin-top:${Math.round(12 * u)}px;font-family:'${f.body.family}';font-weight:600;font-size:${ss}px;color:${hexA(text, 0.55)}}
.${p}-body{margin:${Math.round(30 * u)}px 0 0;font-family:'${f.body.family}';font-weight:500;font-size:${bs}px;line-height:1.5;color:${hexA(text, 0.82)}}
.${p}-q{color:${text};font-weight:700;background-image:linear-gradient(${hexA(c.accent, 0.42)},${hexA(c.accent, 0.42)});background-repeat:no-repeat;background-position:0 88%;background-size:0% 70%;-webkit-box-decoration-break:clone;box-decoration-break:clone;padding:0 ${Math.round(4 * u)}px}
.${p}-note{display:flex;align-items:center;gap:${Math.round(18 * u)}px;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(look.type_scale.h2 * 0.72 * u)}px;color:${c.ink};text-shadow:0 ${Math.round(4 * u)}px ${Math.round(24 * u)}px ${hexA(c.bg, 0.9)}}
.${p}-nbar{display:block;width:${Math.round(8 * u)}px;align-self:stretch;background:${c.accent};border-radius:${Math.round(4 * u)}px}`,
      js: `tl.fromTo("#${p}-win",{opacity:0,y:${Math.round(90 * u)},rotationX:10,scale:0.94},{opacity:1,y:0,rotationX:2,scale:1,duration:${m.enter_s},ease:"${m.enter}"},0.05);
tl.fromTo("#${p}-q",{backgroundSize:"0% 70%"},{backgroundSize:"100% 70%",duration:${Math.max(m.enter_s, 0.9)},ease:"${m.enter}"},${sweep.toFixed(3)});${vars.note ? `
tl.fromTo("#${p}-note",{opacity:0,y:${Math.round(30 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${Math.max(0.3, vars.note_at).toFixed(3)});` : ''}`,
    };
  },
};
