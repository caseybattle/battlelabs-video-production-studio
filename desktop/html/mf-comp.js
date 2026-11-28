/* Motion Foundry HTML layer helper.
   Load after gsap.min.js, build ONE GSAP master timeline, then:

     MF.register(tl, { duration: 6.0, fps: 30 });

   That pauses the timeline and exposes the capture contract:

     window.__mf = { duration, fps, ready: Promise, seek(tSeconds) }

   seek(t) is synchronous and puts every tween at exactly time t. Rules for authors:
   - Everything that moves must live on the master timeline (or be driven from MF.onSeek).
     No CSS animations/transitions, no setTimeout, no Date.now, no free-running tweens.
   - Page background must stay transparent (html, body { background: transparent }).
   - will-change and translateZ(0) hacks are not needed: frames are captured one at a time on the CPU.
   - Fonts and images load from local files by relative path. No network.

   Options:  duration (s, defaults to the timeline's), fps (default 30),
             ready (extra Promise or array of Promises to wait for, e.g. image decodes).
   Extras:   MF.onSeek(fn)   fn(t, frame) runs after every seek (canvas drawing, counters ...)
             MF.frame(n)     seek to frame n
   Preview in a normal browser: the file plays in real time and loops. Add ?t=2.5 to hold a time,
   ?frame=75 to hold a frame, ?once to stop at the end. The capturer loads the page with
   ?mfcapture=1, which turns all of that off. */
(function () {
  'use strict';
  var hooks = [];
  var q = new URLSearchParams(location.search);
  var capturing = q.has('mfcapture');
  // Keep transforms 2D unless the author really animates in 3D. GSAP's default ("auto") switches every tween to
  // translate3d while it runs, which only exists to get elements cached as GPU textures; a frame-by-frame capture
  // wants each frame drawn fresh. A precaution (no difference was measured). Must be set before tweens exist.
  if (window.gsap && gsap.config) gsap.config({ force3D: false });

  var MF = {
    capturing: capturing,
    onSeek: function (fn) { if (typeof fn === 'function') hooks.push(fn); return MF; },
    frame: function (n) { if (window.__mf) window.__mf.seek(n / window.__mf.fps); },
    register: function (tl, opts) {
      opts = opts || {};
      if (!tl || typeof tl.time !== 'function') throw new Error('MF.register needs a GSAP timeline');
      var fps = +opts.fps || 30;
      var duration = +opts.duration || tl.duration();
      tl.pause();
      // A seek must land on the same state no matter where the playhead was before.
      function seek(t) {
        t = Math.max(0, Math.min(duration, +t || 0));
        tl.pause();
        tl.time(Math.min(t, tl.duration()), false);
        var f = Math.round(t * fps);
        for (var i = 0; i < hooks.length; i++) hooks[i](t, f);
        api.time = t;
      }
      var waits = [];
      if (document.fonts && document.fonts.ready) waits.push(document.fonts.ready);
      if (document.readyState !== 'complete') waits.push(new Promise(function (r) { window.addEventListener('load', r, { once: true }); }));
      waits = waits.concat(opts.ready ? [].concat(opts.ready) : []);
      var api = { duration: duration, fps: fps, frames: Math.round(duration * fps), time: 0, seek: seek, timeline: tl, ready: null };
      api.ready = Promise.all(waits).then(function () {
        // Fonts change text metrics: let SplitText and friends re-measure, then settle on frame 0.
        seek(0);
        if (!capturing) preview(api);
        return true;
      });
      window.__mf = api;
      return api;
    },
  };

  function preview(api) {
    if (q.has('t')) return api.seek(parseFloat(q.get('t')));
    if (q.has('frame')) return api.seek(parseInt(q.get('frame'), 10) / api.fps);
    var once = q.has('once');
    var start = performance.now();
    (function tick(now) {
      var t = (now - start) / 1000;
      if (t >= api.duration) { if (once) return api.seek(api.duration); start = now; t = 0; }
      // Quantise to the frame grid so the preview shows exactly what the capture will write.
      api.seek(Math.floor(t * api.fps) / api.fps);
      requestAnimationFrame(tick);
    })(start);
  }

  window.MF = MF;
})();
