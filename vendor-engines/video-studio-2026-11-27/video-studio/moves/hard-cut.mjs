// Transition: a straight cut. Nothing is added to either shot; it exists so a spec can name the cut explicitly.
export default {
  id: 'hard-cut',
  kind: 'transition',
  params: { window_s: 0 },
  out: () => ({ html: '', css: '', js: '' }),
  in: () => ({ html: '', css: '', js: '' }),
};
