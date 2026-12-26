/* FlakyHunter — presentation / motion layer only.
   Scoring logic lives in app.js + stats.js and is untouched here.

   Motion system (see DESIGN.md):
   - Anime.js 3.2.2 via CDN (window.anime) for reveals, stagger, spring
     hover, hero word-rise, red-string draw, counters and score bars.
   - Original vanilla re-implementations inspired by Aceternity UI /
     Magic UI / React Bits patterns: pointer spotlight, rotating verdict
     text, border beam (CSS), bento grid (CSS). No code copied.
   - Fallbacks: if the CDN fails, IntersectionObserver + CSS transitions
     still reveal everything; counters/bars jump to final values.
   - prefers-reduced-motion: everything is shown immediately, no loops. */
(function () {
  'use strict';
  /* CDN first (script tag in index.html); if it was blocked/offline,
     load the vendored MIT copy, then start. Either way start() runs. */
  var bootReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!bootReduced && typeof window.anime !== 'function') {
    var vendor = document.createElement('script');
    vendor.src = 'assets/js/vendor/anime.min.js';
    vendor.onload = start; vendor.onerror = start;
    document.head.appendChild(vendor);
  } else { start(); }

  function start() {
  if (window.__fhMotionTimer) clearTimeout(window.__fhMotionTimer);
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = matchMedia('(pointer: fine)').matches;
  var anime = (!reduced && typeof window.anime === 'function') ? window.anime : null;
  if (anime) document.documentElement.classList.add('js-anime');
  document.documentElement.classList.remove('motion-pending');

  var reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal'));

  function showAll() { reveals.forEach(function (el) { el.classList.add('in'); }); }
  function setFinal(el) {
    el.querySelectorAll('[data-count]').forEach(function (n) { n.textContent = n.dataset.count; });
    el.querySelectorAll('[data-bar]').forEach(function (b) { b.style.width = b.dataset.bar + '%'; });
  }

  /* ---------- Counters + bars (run when their block enters) ---------- */
  function animateNumbers(root) {
    root.querySelectorAll('[data-count]').forEach(function (n) {
      var end = parseFloat(n.dataset.count) || 0;
      if (!anime) { n.textContent = end; return; }
      var obj = { v: 0 };
      anime({ targets: obj, v: end, duration: 1400, easing: 'easeOutExpo',
        update: function () { n.textContent = Math.round(obj.v); } });
    });
    root.querySelectorAll('[data-bar]').forEach(function (b, i) {
      if (!anime) { b.style.width = b.dataset.bar + '%'; return; }
      anime({ targets: b, width: b.dataset.bar + '%', duration: 1100,
        delay: 150 + i * 140, easing: 'spring(1, 90, 14, 0)' });
    });
  }

  /* ---------- Scroll reveals with batch stagger ---------- */
  if (reduced || !('IntersectionObserver' in window)) {
    showAll();
    document.querySelectorAll('.honest,.bento').forEach(setFinal);
  } else {
    var io = new IntersectionObserver(function (entries) {
      var batch = entries.filter(function (e) { return e.isIntersecting; });
      batch.forEach(function (e) { io.unobserve(e.target); });
      if (!batch.length) return;
      if (anime) {
        batch.forEach(function (e, i) {
          e.target.classList.add('in');
          anime({ targets: e.target, opacity: [0, 1], translateY: [34, 0],
            duration: 900, delay: i * 90, easing: 'easeOutExpo',
            complete: function () { e.target.style.transform = ''; e.target.style.opacity = ''; } });
          animateNumbers(e.target);
        });
      } else {
        batch.forEach(function (e) { e.target.classList.add('in'); animateNumbers(e.target); });
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Hero: split-word rise + board pop + string draw ---------- */
  var h1 = document.querySelector('.hero h1[data-split]');
  if (h1 && anime) {
    h1.querySelectorAll('.word-inner').forEach(function (w) { w.style.transform = 'translateY(112%) rotate(3deg)'; });
    anime({ targets: '.hero h1 .word-inner', translateY: ['112%', '0%'], rotate: [3, 0],
      duration: 1050, delay: anime.stagger(110, { start: 120 }), easing: 'easeOutExpo' });
    anime({ targets: '.hb-card', opacity: [0, 1], scale: [0.86, 1],
      duration: 900, delay: anime.stagger(130, { start: 450 }), easing: 'spring(1, 80, 11, 0)' });
    var path = document.querySelector('.hb-string path');
    if (path && anime.setDashoffset) {
      anime({ targets: path, strokeDashoffset: [anime.setDashoffset, 0],
        duration: 1600, delay: 500, easing: 'easeInOutSine' });
    }
  }

  /* ---------- Rotating verdict word (React Bits-inspired, original) ---------- */
  var rotator = document.getElementById('verdict-rotator');
  if (rotator && !reduced) {
    var words = ['FLAKY', 'ON WATCH', 'QUARANTINED', 'CASE CLOSED'];
    var wi = 0;
    setInterval(function () {
      if (document.hidden) return;
      wi = (wi + 1) % words.length;
      var next = words[wi];
      if (anime) {
        anime({ targets: rotator, translateY: [0, -14], opacity: [1, 0], duration: 260,
          easing: 'easeInQuad', complete: function () {
            rotator.textContent = next;
            anime({ targets: rotator, translateY: [14, 0], opacity: [0, 1],
              duration: 420, easing: 'spring(1, 90, 13, 0)' });
          } });
      } else { rotator.textContent = next; }
    }, 2600);
  }

  /* ---------- Sample-case CTA ---------- */
  var heroBtn = document.getElementById('hero-sample');
  if (heroBtn) heroBtn.addEventListener('click', function () {
    document.getElementById('sample-btn').click();
    document.getElementById('board').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  });

  if (reduced || !finePointer) return;

  /* ---------- Pointer spotlight: hero lamp + card glow ---------- */
  function trackSpotlight(el) {
    var raf = 0;
    el.addEventListener('pointermove', function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
        raf = 0;
      });
    });
  }
  var hero = document.querySelector('.hero');
  if (hero) trackSpotlight(hero);
  document.querySelectorAll('.spotlight-card').forEach(trackSpotlight);

  /* ---------- Magnetic CTAs with spring release ---------- */
  document.querySelectorAll('.magnetic').forEach(function (el) {
    el.addEventListener('mousemove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.18) +
        'px,' + ((e.clientY - r.top - r.height / 2) * 0.28) + 'px)';
    });
    el.addEventListener('mouseleave', function () {
      if (anime) {
        anime({ targets: el, translateX: 0, translateY: 0,
          duration: 700, easing: 'spring(1, 70, 9, 0)',
          complete: function () { el.style.transform = ''; } });
      } else { el.style.transform = ''; }
    });
  });

  /* ---------- Hero parallax (bg + board drift) ---------- */
  var bg = document.querySelector('.hero-bg');
  var board = document.querySelector('.hero-board');
  var ticking = false;
  addEventListener('scroll', function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      var y = scrollY;
      if (y < innerHeight && bg && board) {
        bg.style.transform = 'translateY(' + y * 0.22 + 'px) scale(1.08)';
        board.style.transform = 'rotate(-1.2deg) translateY(' + y * -0.05 + 'px)';
      }
      ticking = false;
    });
  }, { passive: true });
  }
})();
