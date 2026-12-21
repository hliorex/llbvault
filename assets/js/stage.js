/* LawVault V10 — stage.js
   The scroll-stage engine: one rAF loop drives a damped playhead
   through the real-time Blender library (library wide -> shelves ->
   scales -> book -> rewind), with the V8 keyframe film retained as a
   fallback. It also drives ivory chapter cards, the tappable chapter
   rail, hero/outro copy, the portal arch between beats, a whisper of
   velocity skew, and the header state. Animation grammar follows the
   references the user supplied; all code is original to LawVault.
   Device tiers are decided before first paint (inline script in
   index.html, mirrored by detectTier below):
     high   full film + blur reveals + grain + glint
     medium full film, no blur/grain/glint
     low    static hero, stacked cards, no film loop at all
     reduced static hero, no camera move
   Pure helpers are exported for node unit tests when available. */
(function () {
  'use strict';

  /* ---------- pure helpers (unit-testable) ---------- */
  function clamp(v, lo, hi) {
    lo = lo === undefined ? 0 : lo;
    hi = hi === undefined ? 1 : hi;
    return v < lo ? lo : v > hi ? hi : v;
  }
  function range(u, a, b) { return clamp((u - a) / (b - a)); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* env: {reducedMotion, saveData, effectiveType, cores, memory,
           coarsePointer, width} -> 'high' | 'medium' | 'low' | 'reduced' */
  function detectTier(env) {
    env = env || {};
    var cores = env.cores || 0;
    var mem = env.memory || 0;
    if (env.reducedMotion) return 'reduced';
    if (env.saveData || /^(slow-)?2g$/.test(env.effectiveType || '')) return 'low';
    if (cores > 0 && cores <= 2) return 'low';
    if (mem > 0 && mem <= 1.5) return 'low';
    var tier;
    if (env.coarsePointer && (env.width || 0) < 820) {
      tier = (cores === 0 || cores >= 3) ? 'medium' : 'low';
    } else if (cores >= 8 && (mem === 0 || mem >= 8)) {
      tier = 'high';
    } else if (cores >= 4 || cores === 0) {
      tier = 'medium';
    } else {
      tier = 'low';
    }
    if (tier === 'high' && env.effectiveType === '3g') tier = 'medium';
    return tier;
  }

  /* Scroll progress u (0..1 through the pinned stage) -> film playhead
     t in keyframe units (0..3, then a fast rewind back to 0). Holds are
     where the ivory cards live. */
  /* Beats spread over a taller stage (see style.css) so each
     camera move owns more scroll distance; a small scroll now moves
     the camera proportionally less. */
  var BEATS = [
    [0, 0], [0.045, 0],      /* hero holds while its copy leaves */
    [0.185, 1], [0.36, 1],   /* push to the shelves, card 01 */
    [0.50, 2], [0.655, 2],   /* glide to the scales, card 02 */
    [0.785, 3], [0.875, 3],  /* settle on the book, card 03 */
    [0.965, 0], [1, 0]       /* rewind to the wide shot, outro */
  ];
  function playheadAt(u) {
    u = clamp(u);
    for (var i = 0; i < BEATS.length - 1; i++) {
      var a = BEATS[i], b = BEATS[i + 1];
      if (u <= b[0]) {
        var k = b[0] === a[0] ? 0 : (u - a[0]) / (b[0] - a[0]);
        /* ease within camera moves, stay linear through the rewind */
        var eased = (b[1] < a[1]) ? k : k * k * (3 - 2 * k);
        return lerp(a[1], b[1], eased);
      }
    }
    return 0;
  }

  var CARDS = [
    { inA: 0.20, inB: 0.245, outA: 0.325, outB: 0.36, side: 'left' },
    { inA: 0.515, inB: 0.56, outA: 0.62, outB: 0.655, side: 'right' },
    { inA: 0.795, inB: 0.835, outA: 0.85, outB: 0.875, side: 'left' }
  ];
  function cardAmount(u, w) {
    if (u <= w.inA || u >= w.outB) return 0;
    if (u < w.inB) return easeOutCubic(range(u, w.inA, w.inB));
    if (u <= w.outA) return 1;
    var t = range(u, w.outA, w.outB);
    return 1 - t * t * t;
  }

  var HERO_OUT = [0.006, 0.06];
  var OUTRO_IN = [0.925, 0.985];

  function chapterAt(u) {
    if (u < 0.175 || u > 0.89) return -1;
    if (u < 0.49) return 0;
    if (u < 0.77) return 1;
    return 2;
  }

  /* Which two keyframes are visible at playhead t, and how far the
     upper one has faded in. Base frame is always fully opaque so the
     crossfade never darkens against the ink background. */
  function frameBlend(t) {
    t = clamp(t, 0, 3);
    var base = Math.min(2, Math.floor(t));
    if (t >= 3) return { base: 3, top: -1, topOpacity: 0 };
    var frac = t - base;
    return { base: base, top: base + 1, topOpacity: frac * frac * (3 - 2 * frac) };
  }

  /* Camera pose per keyframe: scale + translate (%) from arrival to
     departure, interpolated by the frame's local phase. */
  var POSES = [
    { s0: 1.05, s1: 1.17, x0: 1.5, x1: -1.5, y0: 0, y1: 1 },     /* library: push in */
    { s0: 1.15, s1: 1.06, x0: -2, x1: 2, y0: -1, y1: 1 },       /* shelves: glide */
    { s0: 1.05, s1: 1.16, x0: 0, x1: 0, y0: 1.5, y1: -1.5 },    /* scales: rise */
    { s0: 1.17, s1: 1.07, x0: 2, x1: -2, y0: 0, y1: 0 }         /* book: settle */
  ];
  function poseAt(i, t) {
    var p = POSES[i];
    var phase = clamp(t - i + 0.5);
    return {
      scale: lerp(p.s0, p.s1, phase),
      x: lerp(p.x0, p.x1, phase),
      y: lerp(p.y0, p.y1, phase)
    };
  }

  /* Critically damped spring step with a velocity cap. Frame-rate
     independent; small target changes produce proportionally small,
     smooth movement and the cap stops fast flicks from lurching.
     state: {x, v}; returns the same state, advanced by dt seconds. */
  function springStep(state, target, omega, maxVel, dt) {
    /* Substep so the spring tracks wall-clock time even when a frame
       takes far longer than 1/60s (jank must not slow the camera). */
    var steps = Math.max(1, Math.ceil(dt / (1 / 60)));
    var h = dt / steps;
    for (var i = 0; i < steps; i++) {
      var accel = omega * omega * (target - state.x) - 2 * omega * state.v;
      state.v += accel * h;
      if (state.v > maxVel) state.v = maxVel;
      if (state.v < -maxVel) state.v = -maxVel;
      state.x += state.v * h;
    }
    if (Math.abs(target - state.x) < 0.00035 && Math.abs(state.v) < 0.004) {
      state.x = target; state.v = 0;
    }
    return state;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      clamp: clamp, range: range, easeOutCubic: easeOutCubic,
      detectTier: detectTier, playheadAt: playheadAt,
      cardAmount: cardAmount, chapterAt: chapterAt,
      frameBlend: frameBlend, poseAt: poseAt, springStep: springStep,
      BEATS: BEATS, CARDS: CARDS, HERO_OUT: HERO_OUT, OUTRO_IN: OUTRO_IN
    };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  /* ---------- browser engine ---------- */
  var root = document.documentElement;
  var tier = root.getAttribute('data-tier') || 'low';
  var cinematic = tier === 'high' || tier === 'medium';
  var preloader = document.getElementById('preloader');
  var modelCanvas = document.getElementById('library3d');
  var modelLoading = document.getElementById('modelLoading');
  var modelLoadingBar = document.getElementById('modelLoadingBar');
  var modelLoadingPct = document.getElementById('modelLoadingPct');
  var modelController = null;
  var modelState = cinematic ? 'loading' : 'fallback';
  var modelProgress = 0;
  root.setAttribute('data-model', modelState);

  function setModelProgress(value) {
    modelProgress = clamp(value);
    var pct = Math.round(modelProgress * 100);
    if (modelLoadingBar) modelLoadingBar.style.transform = 'scaleX(' + modelProgress + ')';
    if (modelLoadingPct) modelLoadingPct.textContent = pct + '%';
    var bar = document.getElementById('preloaderBar');
    if (bar && modelState === 'loading') {
      bar.style.transform = 'scaleX(' + Math.max(0.08, modelProgress * 0.92) + ')';
    }
  }
  function setModelState(state) {
    modelState = state;
    root.setAttribute('data-model', state);
    if (modelLoading) {
      modelLoading.classList.toggle('done', state !== 'loading');
    }
    if (state === 'ready') setModelProgress(1);
  }
  function modelFallback() {
    modelController = null;
    setModelState('fallback');
  }
  var modelSettled = Promise.resolve(false);
  var modelDisabled = false;
  try {
    var modelParam = new URLSearchParams(window.location.search).get('model');
    modelDisabled = modelParam === 'off' || modelParam === 'fallback';
    if (!modelDisabled) {
      var probe = document.createElement('canvas');
      modelDisabled = !(probe.getContext('webgl2') || probe.getContext('webgl'));
    }
  } catch (e) { modelDisabled = true; }
  if (cinematic && !modelDisabled) {
    setModelProgress(0.03);
    modelSettled = import('./library3d.js')
      .then(function (mod) {
        return mod.createLibrary3D({
          canvas: modelCanvas,
          film: document.getElementById('film'),
          tier: tier,
          onProgress: setModelProgress,
          onState: function (state) {
            if (state === 'fallback') modelFallback();
            else setModelState(state);
          }
        });
      })
      .then(function (controller) {
        if (modelState === 'fallback') {
          controller.dispose();
          return false;
        }
        modelController = controller;
        setModelState('ready');
        window.__lawvaultV10 = {
          modelState: function () { return modelState; },
          drawCalls: function () { return controller.drawCalls; },
          triangles: function () { return controller.triangles; },
          playhead: function () { return playheadState.x; },
          /* Debug/verification hook: render one frame and return it. */
          snapshot: function () {
            controller.render(playheadState.x, smoothUState.x, -1, 0, performance.now());
            return modelCanvas.toDataURL('image/png');
          },
          stats: function () {
            return {
              model: controller.stats,
              scrollY: window.scrollY,
              rawU: rawU, smoothU: smoothUState.x,
              playhead: playheadState.x, playheadVel: playheadState.v,
              targetPlayhead: playheadAt(smoothUState.x),
              tier: tier
            };
          }
        };
        window.__lawvaultV91 = window.__lawvaultV10;
        window.__lawvaultV9 = window.__lawvaultV10;
        return true;
      })
      .catch(function () {
        modelFallback();
        return false;
      });
  } else {
    setModelState('fallback');
  }

  function finishPreloader() {
    if (!preloader) return;
    var bar = document.getElementById('preloaderBar');
    if (bar) bar.style.transform = 'scaleX(1)';
    preloader.classList.add('lift');
    document.body.style.overflow = '';
    try { sessionStorage.setItem('lv9-seen', '1'); } catch (e) {}
    setTimeout(function () {
      if (preloader && preloader.parentNode) preloader.parentNode.removeChild(preloader);
      root.removeAttribute('data-preload');
    }, 1500);
  }

  /* Animations settings in the footer: Auto (default) / Full / Light /
     Custom. Custom is a personal set: scroll camera film, sliding
     cards, blur & grain effects, opening preloader — each on or off.
     Stored in localStorage; the inline tier script applies it pre-paint. */
  (function animationSettings() {
    var footer = document.querySelector('.site-footer');
    if (!footer) return;
    var pref = 'auto';
    var custom = { film: true, cards: true, effects: false, preloader: true };
    try {
      pref = localStorage.getItem('lv9-motion') || 'auto';
      var saved = JSON.parse(localStorage.getItem('lv9-custom') || '{}');
      for (var k in custom) if (typeof saved[k] === 'boolean') custom[k] = saved[k];
    } catch (e) {}
    var label = pref === 'lite' ? 'Light' : pref.charAt(0).toUpperCase() + pref.slice(1);
    var row = document.createElement('div');
    row.className = 'motion-row';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'motion-btn';
    btn.textContent = 'Animations: ' + label + ' \u25be';
    btn.setAttribute('aria-label', 'Animations settings, currently ' + label + '. Tap to change.');
    row.appendChild(btn);
    footer.appendChild(row);

    var panel = null;
    btn.addEventListener('click', function () {
      if (panel) { panel.remove(); panel = null; return; }
      var mode = pref;
      var draft = { film: custom.film, cards: custom.cards, effects: custom.effects, preloader: custom.preloader };
      panel = document.createElement('div');
      panel.className = 'anim-panel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Animations settings');
      var modes = [['auto', 'Auto'], ['full', 'Full'], ['lite', 'Light'], ['custom', 'Custom']];
      var toggles = [
        ['film', 'Scroll camera', 'The 3D library flies as you scroll'],
        ['cards', 'Sliding cards', 'Chapter cards slide in and out'],
        ['effects', 'Blur & grain effects', 'Extra polish, heavier on the phone'],
        ['preloader', 'Opening preloader', 'Wordmark curtain on first open']
      ];
      panel.innerHTML =
        '<p class="anim-prompt-title">Animations</p>' +
        '<p class="anim-prompt-text">Auto matches your device and is the default. ' +
        'Custom lets you build your own set.</p>' +
        '<div class="anim-modes">' + modes.map(function (m) {
          return '<button type="button" class="anim-mode" data-mode="' + m[0] + '">' + m[1] + '</button>';
        }).join('') + '</div>' +
        '<div class="anim-custom">' + toggles.map(function (t) {
          return '<label class="anim-toggle"><span><strong>' + t[1] + '</strong>' +
            '<small>' + t[2] + '</small></span>' +
            '<input type="checkbox" data-key="' + t[0] + '"><i></i></label>';
        }).join('') + '</div>' +
        '<button type="button" class="anim-apply">Apply</button>' +
        '<button type="button" class="anim-prompt-close" aria-label="Close">\u00d7</button>';
      document.body.appendChild(panel);
      requestAnimationFrame(function () { panel.classList.add('show'); });

      function paint() {
        panel.querySelectorAll('.anim-mode').forEach(function (b) {
          b.classList.toggle('on', b.getAttribute('data-mode') === mode);
        });
        panel.querySelector('.anim-custom').style.display = mode === 'custom' ? '' : 'none';
        panel.querySelectorAll('input[data-key]').forEach(function (input) {
          input.checked = !!draft[input.getAttribute('data-key')];
        });
      }
      paint();
      panel.querySelectorAll('.anim-mode').forEach(function (b) {
        b.addEventListener('click', function () { mode = b.getAttribute('data-mode'); paint(); });
      });
      panel.querySelectorAll('input[data-key]').forEach(function (input) {
        input.addEventListener('change', function () {
          draft[input.getAttribute('data-key')] = input.checked;
        });
      });
      panel.querySelector('.anim-prompt-close').addEventListener('click', function () {
        panel.remove(); panel = null;
      });
      panel.querySelector('.anim-apply').addEventListener('click', function () {
        try {
          localStorage.setItem('lv9-motion', mode);
          localStorage.setItem('lv9-custom', JSON.stringify(draft));
          localStorage.setItem('lv9-asked', '1');
        } catch (e) {}
        location.reload();
      });
    });
  })();

  /* Scroll reveals for the whole page, not just the stage: every
     section, card and list item in the sheet and footer rises in as
     it enters the viewport, staggered within its group. Only when
     animations are on (cinematic tier, sliding cards not switched
     off in Custom); otherwise everything is simply visible. */
  (function scrollReveals() {
    if (!cinematic || root.getAttribute('data-anim-cards') === 'off') return;
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('revealed');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    var fxCycle = ['up', 'zoom', 'up', 'blur'];
    function tag(el, delay, fx) {
      if (!el || el.classList.contains('reveal-init')) return;
      el.classList.add('reveal-init');
      if (fx) el.setAttribute('data-fx', fx);
      if (delay) el.style.transitionDelay = delay + 'ms';
      io.observe(el);
    }
    function scan(scope) {
      var groups = [
        '.chapter-tag',
        '.sheet .block > .card',
        '#today', '#updates',
        '.footer-cols > *', '.footer-word'
      ];
      groups.forEach(function (sel) {
        scope.querySelectorAll(sel).forEach(function (el, i) {
          var fx = 'up';
          if (sel === '.chapter-tag') fx = 'left';
          else if (sel === '.sheet .block > .card') fx = i % 2 ? 'right' : 'left';
          else if (sel === '#today') fx = 'left';
          else if (sel === '#updates') fx = 'right';
          else if (sel === '.footer-word') fx = 'zoomblur';
          else if (sel === '.footer-cols > *') fx = i % 2 ? 'right' : 'left';
          tag(el, 0, fx);
        });
      });
      /* dynamic list items, staggered within their container */
      var bodies = '#todayBody, #updatesBody, #casesBody, #papersBody, ' +
        '#examBody, #pendingBody, #contactBody, .subj-grid, .sem-tabs';
      scope.querySelectorAll(bodies).forEach(function (box) {
        Array.prototype.forEach.call(box.children, function (el, i) {
          tag(el, Math.min(i, 6) * 70, fxCycle[i % fxCycle.length]);
        });
      });
    }
    scan(document);
    var sheetEl = document.getElementById('library');
    if (sheetEl && 'MutationObserver' in window) {
      var mo = new MutationObserver(function () { scan(sheetEl); });
      mo.observe(sheetEl, { childList: true, subtree: true });
      setTimeout(function () { mo.disconnect(); }, 30000);
    }
  })();

  if (!cinematic) {
    if (preloader && preloader.parentNode) preloader.parentNode.removeChild(preloader);
    return; /* low / reduced: static hero, app.js owns the rest */
  }

  /* Preloader: hold on the wordmark until the 3D library is ready or
     the keyframe fallback has taken over. The hard cap means a slow
     model can never trap the reader; the loading chip then remains. */
  if (root.getAttribute('data-preload') === '1' && preloader) {
    document.body.style.overflow = 'hidden';
    var lifted = false;
    var lift = function () { if (!lifted) { lifted = true; finishPreloader(); } };
    var startedAt = performance.now();
    modelSettled.then(function () {
      var wait = Math.max(0, 450 - (performance.now() - startedAt));
      setTimeout(lift, wait);
    });
    setTimeout(lift, 4500);
  } else if (preloader && preloader.parentNode) {
    preloader.parentNode.removeChild(preloader);
  }

  var stage = document.getElementById('home');
  var film = document.getElementById('film');
  var frames = Array.prototype.slice.call(document.querySelectorAll('.film-frame'));
  var heroCopy = document.getElementById('heroCopy');
  var heroOuts = heroCopy ? Array.prototype.slice.call(heroCopy.querySelectorAll('[data-out]')) : [];
  var cards = Array.prototype.slice.call(document.querySelectorAll('.stage-card'));
  var rail = document.getElementById('chapterRail');
  var railFill = document.getElementById('railFill');
  var railStops = rail ? Array.prototype.slice.call(rail.querySelectorAll('.rail-stop')) : [];
  var outro = document.getElementById('outro');
  var portal = document.getElementById('portal');
  var outroLines = outro ? Array.prototype.slice.call(outro.querySelectorAll('[data-line]')) : [];
  var header = document.getElementById('siteHeader');
  var sheet = document.getElementById('library');
  if (!stage || !film || frames.length < 4) return;

  var isMobile = window.innerWidth < 768;
  var cardSizes = [0, 0, 0];
  var cardKids = cards.map(function (c) {
    return Array.prototype.slice.call(c.querySelectorAll('[data-k]'));
  });
  /* Layout geometry is cached and refreshed on resize/load only, so
     the rAF loop never forces layout with getBoundingClientRect. */
  var stageTop = 0, stageTotal = 1, sheetTop = Infinity;
  function measure() {
    isMobile = window.innerWidth < 768;
    cards.forEach(function (c, i) {
      cardSizes[i] = isMobile ? c.offsetHeight : c.offsetWidth;
    });
    var y = window.scrollY || 0;
    stageTop = stage.getBoundingClientRect().top + y;
    stageTotal = Math.max(1, stage.offsetHeight - window.innerHeight);
    if (sheet) sheetTop = sheet.getBoundingClientRect().top + y;
  }
  measure();
  window.addEventListener('load', measure);
  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    measure();
    if (modelController) modelController.resize();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(measure, 250);
  }, { passive: true });

  function stageProgress() {
    var y = window.scrollY || 0;
    return {
      u: clamp((y - stageTop) / stageTotal),
      onScreen: y + window.innerHeight > stageTop &&
        y < stageTop + stageTotal + window.innerHeight
    };
  }

  var rawU = stageProgress().u;
  var smoothUState = { x: rawU, v: 0 };
  var playheadState = { x: playheadAt(rawU), v: 0 };
  var last = performance.now();
  var rafId = 0;
  var running = false;
  var lastKey = '';
  var lastClip = '';
  var lastHeaderOnSheet = null;
  var fallbackPainted = true;

  var cardPainted = [-1, -1, -1];
  function styleCard(el, e, side, idx) {
    var q = Math.round(e * 500) / 500;
    if (cardPainted[idx] === q) return;
    cardPainted[idx] = q;
    var off = Math.round((1 - e) * 10200) / 100;
    el.style.transform = isMobile
      ? 'translate3d(0,' + off + '%,0)'
      : 'translate3d(' + (side === 'left' ? -off : off) + '%,0,0)';
    el.style.visibility = e < 0.002 ? 'hidden' : 'visible';
    el.style.pointerEvents = e > 0.6 ? 'auto' : 'none';
    var kids = cardKids[idx] || [];
    for (var i = 0; i < kids.length; i++) {
      var k = clamp((e - 0.25 - i * 0.07) / 0.5);
      kids[i].style.opacity = String(Math.round(k * 100) / 100);
      kids[i].style.transform = 'translate3d(0,' + (Math.round((1 - k) * 240) / 10) + 'px,0)';
    }
  }

  function paintFallback(playhead, active, activeE) {
    var blend = frameBlend(playhead);
    var lean = 0;
    if (active >= 0 && !isMobile) lean = (CARDS[active].side === 'left' ? 1 : -1) * activeE * 2.4;
    frames.forEach(function (img, i) {
      var o = 0;
      if (i === blend.base) o = 1;
      else if (i === blend.top) o = blend.topOpacity;
      img.style.opacity = String(Math.round(o * 200) / 200);
      if (o > 0) {
        var pose = poseAt(i, playhead);
        var zoom = pose.scale * (1 + 0.045 * activeE);
        img.style.transform =
          'translate3d(' + (pose.x + lean) + '%,' + pose.y + '%,0) scale(' + zoom + ')';
      }
    });
  }

  function tick(now) {
    rafId = requestAnimationFrame(tick);
    var dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    var sp = stageProgress();
    rawU = sp.u;

    /* header: transparent over the film, solid over the sheet */
    if (header) {
      var onSheet = (window.scrollY || 0) + 72 >= sheetTop;
      if (onSheet !== lastHeaderOnSheet) {
        lastHeaderOnSheet = onSheet;
        header.classList.toggle('on-sheet', onSheet);
      }
    }
    if (!sp.onScreen) {
      /* keep state glued to scroll while away so re-entry never lurches */
      smoothUState.x = sp.u; smoothUState.v = 0;
      playheadState.x = playheadAt(sp.u); playheadState.v = 0;
      return;
    }

    /* Gentle scroll physics: raw scroll -> smoothed progress
       -> playhead, both critically damped with velocity caps. A small
       scroll therefore produces a small, proportional camera move;
       a fast flick is capped instead of flying through chapters.
       Huge anchor jumps snap instantly. */
    if (Math.abs(sp.u - smoothUState.x) > 0.35) {
      smoothUState.x = sp.u; smoothUState.v = 0;
      playheadState.x = playheadAt(sp.u); playheadState.v = 0;
    } else {
      var uCap = sp.u >= smoothUState.x ? 0.16 : 0.34;
      springStep(smoothUState, sp.u, 4.2, uCap, dt);
      var target = playheadAt(smoothUState.x);
      var pCap = target >= playheadState.x ? 0.72 : 2.4; /* rewind may hurry */
      springStep(playheadState, target, 3.4, pCap, dt);
    }
    var playhead = playheadState.x;
    var u = smoothUState.x;

    var key = u.toFixed(4) + '|' + playhead.toFixed(4) + '|' + (isMobile ? 'm' : 'd');
    if (key === lastKey && !(modelController && modelState === 'ready')) return;
    lastKey = key;

    /* cards + film narrowing */
    var active = -1, activeE = 0;
    var snapCards = root.getAttribute('data-anim-cards') === 'off';
    CARDS.forEach(function (w, i) {
      var e = cardAmount(u, w);
      if (snapCards) e = e > 0.5 ? 1 : 0;
      if (cards[i]) styleCard(cards[i], e, w.side, i);
      if (e > activeE) { activeE = e; active = i; }
    });
    var clip = '';
    if (active >= 0 && activeE > 0.001) {
      var size = Math.round((cardSizes[active] || 0) * activeE);
      if (isMobile) clip = 'inset(0 0 ' + size + 'px 0)';
      else if (CARDS[active].side === 'left') clip = 'inset(0 0 0 ' + size + 'px)';
      else clip = 'inset(0 ' + size + 'px 0 0)';
    }
    if (clip !== lastClip) { lastClip = clip; film.style.clipPath = clip; }

    /* Real-time Blender library. If it is unavailable, the keyframe
       film below remains the complete fallback experience. */
    if (modelController && modelState === 'ready') {
      modelController.render(playhead, u, active, activeE, now);
    }

    /* Film frames are fallback only: when the 3D model is ready they
       are hidden by CSS, so skip their per-frame DOM writes entirely. */
    if (modelController && modelState === 'ready') {
      if (fallbackPainted) {
        fallbackPainted = false;
        frames.forEach(function (img) { img.style.opacity = '0'; });
      }
    } else {
      fallbackPainted = true;
      paintFallback(playhead, active, activeE);
    }

    /* hero copy blurs away in stagger (blur on high tier only) */
    /* hero copy blurs away in stagger (blur on high tier only) */
    var hk = range(u, HERO_OUT[0], HERO_OUT[1]);
    var stagger = heroOuts.length > 1 ? 0.4 / (heroOuts.length - 1) : 0;
    heroOuts.forEach(function (n, i) {
      var k = clamp((hk - i * stagger) / 0.6);
      n.style.opacity = String(1 - k);
      n.style.transform = 'translate3d(0,' + (-k * 28) + 'px,0)';
      if (tier === 'high') n.style.filter = k > 0.001 ? 'blur(' + (k * 12).toFixed(1) + 'px)' : '';
    });
    if (heroCopy) {
      heroCopy.style.visibility = hk >= 1 ? 'hidden' : 'visible';
      var links = heroCopy.querySelector('.hero-links');
      if (links) links.style.pointerEvents = hk > 0.4 ? 'none' : 'auto';
    }

    /* chapter rail */
    var chapter = chapterAt(u);
    if (rail) {
      rail.style.opacity = u > 0.965 ? '0' : '1';
      rail.style.pointerEvents = u > 0.965 ? 'none' : 'auto';
      if (railFill) railFill.style.transform = 'scaleY(' + range(u, 0, 0.95).toFixed(4) + ')';
      railStops.forEach(function (s, i) {
        if (i === chapter) s.setAttribute('data-on', '');
        else s.removeAttribute('data-on');
      });
    }

    /* Portal arch: a brass/red-edged arch swells as the camera passes
       between beats (shelves, scales, book), then dissolves. Physical
       transition, never a plain fade. */
    if (portal) {
      var portalK = 0;
      [0.115, 0.43, 0.72].forEach(function (c) {
        var d = Math.abs(u - c) / 0.055;
        if (d < 1) portalK = Math.max(portalK, 1 - d * d);
      });
      portal.style.opacity = (portalK * 0.9).toFixed(3);
      portal.style.transform = 'scale(' + (0.82 + portalK * 0.34).toFixed(3) + ')';
    }

    /* Velocity skew: fast scrolls lean the film a fraction of a degree,
       settling back as the springs catch up. Transform-only. */
    var skew = clamp(smoothUState.v * 2.6, -0.55, 0.55);
    film.style.transform = Math.abs(skew) > 0.01
      ? 'scale(1.03) skewY(' + skew.toFixed(3) + 'deg)' : '';

    /* outro lines rise from their masks over a dimmed wide shot */
    var ok = range(u, OUTRO_IN[0], OUTRO_IN[1]);
    if (outro) {
      outro.style.visibility = ok <= 0 ? 'hidden' : 'visible';
      outro.style.background = 'rgba(6,8,9,' + (ok * 0.42).toFixed(3) + ')';
      outroLines.forEach(function (n, i) {
        var t = clamp((ok - i * 0.2) / 0.72);
        n.style.transform = 'translate3d(0,' + ((1 - easeOutCubic(t)) * 112) + '%,0)';
      });
    }
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    rafId = requestAnimationFrame(tick);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting && !document.hidden) start();
      else stop();
    }, { rootMargin: '12% 0px' }).observe(stage);
  } else {
    start();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else if (stageProgress().onScreen) start();
  });
  start();

  /* Long anchor jumps (nav / card buttons to sections below the film)
     land instantly instead of smooth-scrolling through the whole
     camera move; short hops keep the smooth behaviour. */
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    if (!id || id === 'home') return;
    var el = document.getElementById(id);
    if (!el) return;
    var dist = Math.abs(el.getBoundingClientRect().top);
    if (dist > window.innerHeight * 2.5) {
      ev.preventDefault();
      el.scrollIntoView({ behavior: 'auto', block: 'start' });
      history.replaceState(null, '', '#' + id);
    }
  });
})();
