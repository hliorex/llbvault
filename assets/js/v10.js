/* LawVault V10 — editorial instrument layer (original implementation).
   Three jobs, all progressive enhancement over the V9.1 stage:
   1. Preloader: ink-dust particles settle into a scales motif while
      a serif counter climbs; it never gates study content (stage.js
      owns lifting, with its own hard cap and CSS failsafe).
   2. Five Papers timeline: vertical scroll pans the shelf sideways
      with a damped, proportional mapping and an interpolating index.
      Low/reduced tiers keep a native horizontal scroll row instead.
   3. Anatomy of an Answer: slider/hotspot instrument (IRAC) with an
      oversized readout. Plus rail/camera-preset jumps and the sliced
      finale numeral. No legal content is invented here. */
(function () {
  'use strict';

  var root = document.documentElement;
  var tier = root.getAttribute('data-tier') || 'low';
  var cinematic = tier === 'high' || tier === 'medium';
  var reduced = tier === 'reduced' ||
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function clamp(v, lo, hi) {
    lo = lo === undefined ? 0 : lo;
    hi = hi === undefined ? 1 : hi;
    return v < lo ? lo : v > hi ? hi : v;
  }

  var api = { tier: tier };

  /* app.js rebuilds the tab title from the configured site title;
     keep the release label visible without touching admin-owned data. */
  (function titleGuard() {
    var want = 'LawVault V10 — Your LLB Class Knowledge Library';
    var tries = 0;
    var iv = setInterval(function () {
      if (document.title !== want) document.title = want;
      if (++tries > 40) clearInterval(iv);
    }, 500);
  })();
  window.__lawvaultV10Scenes = api;

  /* ---------------- 1. ink-dust preloader ---------------- */
  (function preloader() {
    var box = document.getElementById('preloader');
    var canvas = document.getElementById('preloaderCanvas');
    var countEl = document.getElementById('preloaderCount');
    var phraseEl = document.getElementById('preloaderPhrase');
    var specEl = document.getElementById('preloaderSpec');
    if (!box || !canvas || root.getAttribute('data-preload') !== '1' || reduced) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var phrases = [
      'Ink settling into order',
      'Five papers, one shelf',
      'The library is opening',
      'Every note. One vault.'
    ];
    var specs = ['Opening the library', 'Shelving the papers', 'Polishing the scales', 'Ready'];
    var phraseIdx = -1;

    var W = 0, H = 0, particles = [], raf = 0, start = performance.now();
    var COUNT = tier === 'high' ? 950 : 620;

    /* Target points along a scales motif, in unit space centred 0,0.
       Beam, pillar, two pans with hangers, base, plus a column ring. */
    function targets() {
      var pts = [];
      function line(x1, y1, x2, y2, n) {
        for (var i = 0; i < n; i++) {
          var t = n === 1 ? 0 : i / (n - 1);
          pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
        }
      }
      function arc(cx, cy, r, a1, a2, n) {
        for (var i = 0; i < n; i++) {
          var a = a1 + (a2 - a1) * (n === 1 ? 0 : i / (n - 1));
          pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
      }
      line(0, -0.62, 0, 0.52, 90);            /* pillar */
      line(-0.78, -0.42, 0.78, -0.42, 130);   /* beam */
      arc(0, -0.68, 0.07, 0, Math.PI * 2, 26);/* finial */
      line(-0.78, -0.42, -0.98, 0.08, 44);    /* left hangers */
      line(-0.78, -0.42, -0.58, 0.08, 44);
      arc(-0.78, 0.08, 0.2, 0.12 * Math.PI, 0.88 * Math.PI, 52); /* left pan */
      line(0.78, -0.42, 0.58, 0.08, 44);      /* right hangers */
      line(0.78, -0.42, 0.98, 0.08, 44);
      arc(0.78, 0.08, 0.2, 0.12 * Math.PI, 0.88 * Math.PI, 52);  /* right pan */
      line(-0.34, 0.62, 0.34, 0.62, 60);      /* base */
      line(-0.2, 0.52, 0.2, 0.52, 40);
      line(-0.2, 0.52, -0.34, 0.62, 18);
      line(0.2, 0.52, 0.34, 0.62, 18);
      arc(0, -0.05, 1.12, 0, Math.PI * 2, 150); /* column ring */
      return pts;
    }

    function build() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var pts = targets();
      var scale = Math.min(W, H) * 0.30;
      var cx = W / 2, cy = H * 0.40;
      particles = [];
      for (var i = 0; i < COUNT; i++) {
        var t = pts[Math.floor(Math.random() * pts.length)];
        particles.push({
          x: Math.random() * W,
          y: Math.random() * H,
          tx: cx + t[0] * scale + (Math.random() - 0.5) * 3,
          ty: cy + t[1] * scale + (Math.random() - 0.5) * 3,
          r: 0.7 + Math.random() * 1.5,
          delay: Math.random() * 0.45,
          warm: Math.random() < 0.16
        });
      }
    }
    build();
    window.addEventListener('resize', build, { passive: true });

    function frame(now) {
      if (!document.body.contains(box)) { cancelAnimationFrame(raf); return; }
      raf = requestAnimationFrame(frame);
      var elapsed = (now - start) / 1000;
      var modelReady = root.getAttribute('data-model') !== 'loading';
      /* Counter climbs with the settling; it holds at 92 until the
         library itself is ready, then completes. Hard cap mirrors
         stage.js so the counter can never look stuck. */
      var raw = clamp(elapsed / 1.5);
      var pct = modelReady || elapsed > 4.2
        ? Math.round(clamp(elapsed / 1.15) * 100)
        : Math.min(92, Math.round(raw * 100));
      if (countEl) countEl.textContent = String(pct);
      var idx = Math.min(phrases.length - 1, Math.floor(pct / 28));
      if (idx !== phraseIdx) {
        phraseIdx = idx;
        if (phraseEl) phraseEl.textContent = phrases[idx];
        if (specEl) specEl.textContent = specs[idx];
      }
      var settle = clamp(elapsed / 1.6);
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var k = clamp((settle - p.delay) / (1 - p.delay));
        var e = 1 - Math.pow(1 - k, 3);
        p.x += (p.tx - p.x) * (0.02 + e * 0.075);
        p.y += (p.ty - p.y) * (0.02 + e * 0.075);
        var drift = (1 - e) * 6;
        var dx = Math.sin(now * 0.0011 + i * 1.7) * drift;
        var dy = Math.cos(now * 0.0009 + i * 2.3) * drift;
        ctx.beginPath();
        ctx.arc(p.x + dx, p.y + dy, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.warm
          ? 'rgba(226,72,61,' + (0.35 + e * 0.55) + ')'
          : 'rgba(243,238,227,' + (0.22 + e * 0.68) + ')';
        ctx.fill();
      }
      api.preloaderPct = pct;
    }
    raf = requestAnimationFrame(frame);
  })();

  /* ---------------- rail + camera preset jumps ---------------- */
  (function jumps() {
    var stage = document.getElementById('home');
    if (!stage) return;
    function go(u) {
      var total = Math.max(1, stage.offsetHeight - window.innerHeight);
      var top = stage.getBoundingClientRect().top + (window.scrollY || 0) + u * total;
      window.scrollTo({ top: top, behavior: reduced ? 'auto' : 'smooth' });
    }
    document.querySelectorAll('[data-jump-u]').forEach(function (el) {
      el.addEventListener('click', function () {
        go(parseFloat(el.getAttribute('data-jump-u')) || 0);
      });
    });
    api.jumpToU = go;
  })();

  /* ---------------- 2. five papers timeline ---------------- */
  (function timeline() {
    var scene = document.getElementById('timelineScene');
    var track = document.getElementById('timelineTrack');
    var indexEl = document.getElementById('timelineIndex');
    var fill = document.getElementById('timelineFill');
    if (!scene || !track) return;
    var panels = Array.prototype.slice.call(track.querySelectorAll('.paper-panel'));
    var ghosts = panels.map(function (p) { return p.querySelector('.paper-ghost'); });
    var progress = 0, target = 0, raf = 0, running = false, last = 0;

    function measure() {
      var viewport = document.getElementById('timelineViewport');
      return Math.max(0, track.scrollWidth - (viewport ? viewport.clientWidth : window.innerWidth));
    }
    function paint() {
      var maxShift = measure();
      track.style.transform = 'translate3d(' + (-progress * maxShift).toFixed(1) + 'px,0,0)';
      var value = 1 + progress * 4; /* 01.0 -> 05.0 across five papers */
      if (indexEl) indexEl.textContent = (value < 10 ? '0' : '') + value.toFixed(1);
      if (fill) fill.style.transform = 'scaleX(' + progress.toFixed(4) + ')';
      var active = Math.round(progress * 4);
      panels.forEach(function (p, i) {
        if (i === active) p.setAttribute('data-active', '');
        else p.removeAttribute('data-active');
        var g = ghosts[i];
        if (g) {
          var rel = progress * 4 - i;
          g.style.transform = 'translate3d(' + (rel * 26).toFixed(1) + 'px,0,0)';
        }
      });
      api.timelineProgress = progress;
      api.timelineIndex = value;
    }
    function computeTarget() {
      var rect = scene.getBoundingClientRect();
      var total = Math.max(1, scene.offsetHeight - window.innerHeight);
      target = clamp(-rect.top / total);
    }
    function loop(now) {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      computeTarget();
      /* Frame-rate-independent damping: a small scroll pans a small,
         proportional distance; no snap, no lurch. */
      var k = 1 - Math.exp(-dt * 5.2);
      progress += (target - progress) * k;
      if (Math.abs(target - progress) < 0.0004) progress = target;
      paint();
    }
    if (cinematic && !reduced) {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          if (entries[0].isIntersecting && !document.hidden) {
            if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
          } else {
            running = false; cancelAnimationFrame(raf);
          }
        }, { rootMargin: '15% 0px' }).observe(scene);
      } else {
        running = true; last = performance.now(); raf = requestAnimationFrame(loop);
      }
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { running = false; cancelAnimationFrame(raf); }
      });
      window.addEventListener('resize', paint, { passive: true });
      computeTarget(); progress = target; paint();
    } else {
      /* Low/reduced: native horizontal scroll row; index follows it. */
      var viewport = document.getElementById('timelineViewport');
      if (viewport) {
        viewport.addEventListener('scroll', function () {
          var max = Math.max(1, viewport.scrollWidth - viewport.clientWidth);
          progress = clamp(viewport.scrollLeft / max);
          track.style.transform = '';
          var value = 1 + progress * 4;
          if (indexEl) indexEl.textContent = (value < 10 ? '0' : '') + value.toFixed(1);
          if (fill) fill.style.transform = 'scaleX(' + progress.toFixed(4) + ')';
          api.timelineProgress = progress;
        }, { passive: true });
      }
      paint();
      track.style.transform = '';
    }
    api.timelineTarget = function () { return target; };
  })();

  /* ---------------- 3. anatomy of an answer ---------------- */
  (function anatomy() {
    var slider = document.getElementById('anatomySlider');
    var pctEl = document.getElementById('anatomyPct');
    var outcomeEl = document.getElementById('anatomyOutcome');
    if (!slider) return;
    var blocks = Array.prototype.slice.call(document.querySelectorAll('.anatomy-block'));
    var parts = Array.prototype.slice.call(document.querySelectorAll('.anatomy-formula [data-part]'));
    var stepBtns = Array.prototype.slice.call(document.querySelectorAll('.anatomy-steps [data-step]'));
    var outcomes = [
      'Issue alone is a question, not yet an answer.',
      'Issue + Rule: the question now has its governing principle.',
      'Application is where marks are earned — facts fitted to the rule.',
      'A complete answer: question, principle, application, outcome.'
    ];
    var value = 0, shownPct = 25, raf = 0;

    function paint() {
      var step = Math.round(value);
      blocks.forEach(function (b, i) { b.classList.toggle('on', i <= step); });
      parts.forEach(function (p, i) { p.classList.toggle('on', i <= step); });
      stepBtns.forEach(function (b, i) {
        b.classList.toggle('on', i === step);
        b.setAttribute('aria-pressed', i === step ? 'true' : 'false');
      });
      if (outcomeEl) outcomeEl.textContent = outcomes[step];
      api.anatomyStep = step;
      api.anatomyValue = value;
    }
    function tweenPct() {
      cancelAnimationFrame(raf);
      var targetPct = Math.round(((Math.round(value) + 1) / 4) * 100);
      if (reduced) { shownPct = targetPct; if (pctEl) pctEl.textContent = String(shownPct); return; }
      var from = shownPct, t0 = performance.now();
      function tick(now) {
        var k = clamp((now - t0) / 520);
        var e = 1 - Math.pow(1 - k, 3);
        shownPct = Math.round(from + (targetPct - from) * e);
        if (pctEl) pctEl.textContent = String(shownPct);
        if (k < 1) raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
    }
    function setValue(v, fromSlider) {
      value = clamp(v, 0, 3);
      if (!fromSlider) slider.value = String(value);
      paint(); tweenPct();
    }
    slider.addEventListener('input', function () { setValue(parseFloat(slider.value) || 0, true); });
    slider.addEventListener('change', function () { setValue(Math.round(value)); });
    document.querySelectorAll('[data-step]').forEach(function (el) {
      el.addEventListener('click', function () {
        setValue(parseInt(el.getAttribute('data-step'), 10) || 0);
      });
    });
    paint();
    if (pctEl) pctEl.textContent = '25';
  })();

  /* ---------------- finale sliced numeral ---------------- */
  (function finale() {
    var el = document.getElementById('finaleNumeral');
    if (!el || reduced) return;
    var slices = Array.prototype.slice.call(el.querySelectorAll('.slice'));
    var offsets = [-0.028, 0.02, -0.012, 0.03, -0.02];
    var raf = 0, running = false;
    function paint() {
      var rect = el.getBoundingClientRect();
      var k = clamp((window.innerHeight - rect.top) / (window.innerHeight * 0.9));
      var spread = (1 - k) * 1 + Math.sin(performance.now() * 0.0006) * 0.12;
      slices.forEach(function (s, i) {
        s.style.transform = 'translate3d(' + (offsets[i] * spread * 100).toFixed(2) + '%,0,0)';
      });
      api.finaleK = k;
    }
    function loop() {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      paint();
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && !document.hidden) {
          if (!running) { running = true; raf = requestAnimationFrame(loop); }
        } else { running = false; cancelAnimationFrame(raf); }
      }, { rootMargin: '10% 0px' }).observe(el);
    }
    paint();
  })();
})();
