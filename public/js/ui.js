/* =========================================================
   StudySwap design draft: visual effects only.
   Nothing in this file makes a button work, saves data,
   or talks to Firebase. It only moves things around on screen.
   ========================================================= */
(function () {
  var root = document.documentElement;
  // js/prefs.js sets .rm (reduce motion) and .no-fx (playful effects off) from Settings
  var reduceMotion = { get matches() { return root.classList.contains('rm'); } };
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var fancy = finePointer.matches && !reduceMotion.matches && !root.classList.contains('no-fx');

  /* ---------- 1. Sliding white pill in the nav ---------- */
  var nav = document.querySelector('.nav');
  if (nav) {
    var pill = document.createElement('span');
    pill.className = 'nav-pill';
    pill.setAttribute('aria-hidden', 'true');
    nav.insertBefore(pill, nav.firstChild);

    var links = Array.prototype.slice.call(nav.querySelectorAll('.nav-link'));
    var active = nav.querySelector('[aria-current="page"]');

    var moveTo = function (link, instant) {
      if (!link) return;
      if (instant) pill.style.transition = 'none';
      pill.style.width = link.offsetWidth + 'px';
      pill.style.height = link.offsetHeight + 'px';
      pill.style.transform = 'translate(' + link.offsetLeft + 'px, ' + link.offsetTop + 'px)';
      if (instant) {
        pill.classList.add('is-ready');
        void pill.offsetWidth; // apply the jump before turning transitions back on
        pill.style.transition = '';
      }
    };

    var clearHover = function () {
      nav.classList.remove('is-hovering');
      pill.classList.remove('is-hovering');
      links.forEach(function (l) { l.classList.remove('is-pill-hover'); });
    };

    moveTo(active, true);

    if (finePointer.matches) {
      links.forEach(function (link) {
        link.addEventListener('mouseenter', function () {
          clearHover();
          if (link !== active) {
            nav.classList.add('is-hovering');
            pill.classList.add('is-hovering');
            link.classList.add('is-pill-hover');
          }
          moveTo(link);
        });
      });
      nav.addEventListener('mouseleave', function () {
        clearHover();
        moveTo(active);
      });
    }

    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { moveTo(active, true); }).observe(nav);
    } else {
      window.addEventListener('resize', function () { moveTo(active, true); });
    }
  }

  /* ---------- 2. 3D tilt + glare on [data-tilt] cards ---------- */
  if (fancy) {
    document.querySelectorAll('[data-tilt]').forEach(function (el) {
      var frame = 0;
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width;
        var y = (e.clientY - r.top) / r.height;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(function () {
          el.classList.add('is-tilting');
          el.style.setProperty('--ry', ((x - 0.5) * 12).toFixed(2) + 'deg'); // max 6deg
          el.style.setProperty('--rx', ((0.5 - y) * 12).toFixed(2) + 'deg');
          el.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
          el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        });
      });
      el.addEventListener('pointerleave', function () {
        cancelAnimationFrame(frame);
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ---------- 3. Math doodles drift with the cursor ---------- */
  if (fancy) {
    document.querySelectorAll('[data-parallax]').forEach(function (area) {
      var doodles = area.querySelectorAll('.doodle');
      var frame = 0;
      area.addEventListener('pointermove', function (e) {
        var r = area.getBoundingClientRect();
        var dx = (e.clientX - r.left) / r.width - 0.5;
        var dy = (e.clientY - r.top) / r.height - 0.5;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(function () {
          doodles.forEach(function (d) {
            var depth = parseFloat(d.getAttribute('data-depth') || '10');
            d.style.transform = 'translate(' + (dx * depth).toFixed(1) + 'px, ' + (dy * depth).toFixed(1) + 'px)';
          });
        });
      });
      area.addEventListener('pointerleave', function () {
        doodles.forEach(function (d) { d.style.transform = ''; });
      });
    });
  }

  /* ---------- 4. Example topics cycle in the banner blank ---------- */
  var cycle = document.querySelector('.ask-cycle');
  if (cycle && !reduceMotion.matches && !root.classList.contains('no-fx')) {
    var words = (cycle.getAttribute('data-words') || '').split('|');
    var index = 0;
    var timer = null;

    var next = function () {
      cycle.classList.add('is-out');
      setTimeout(function () {
        index = (index + 1) % words.length;
        cycle.textContent = words[index];
        cycle.classList.remove('is-out');
        cycle.classList.add('is-in');
        void cycle.offsetWidth;
        cycle.classList.remove('is-in');
      }, 220);
    };
    var start = function () { if (!timer && words.length > 1) timer = setInterval(next, 2800); };
    var stop = function () { clearInterval(timer); timer = null; };

    start();
    // Stop the loop when the tab is in the background
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
  }

  /* Small helpers */
  var fmt = function (n) { return String(Math.round(n * 10) / 10); };
  var hrs = function (n) { return fmt(n) + (n === 1 ? ' hr' : ' hrs'); };
  var watchResize = function (el, fn) {
    if ('ResizeObserver' in window) new ResizeObserver(fn).observe(el);
    else window.addEventListener('resize', fn);
  };

  /* ---------- 5. Toast: short messages at the bottom of the screen ---------- */
  var toastIcons = {
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    success: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>'
  };
  var toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg><span class="toast-text"></span><button class="toast-action" type="button" hidden></button>';
  document.body.appendChild(toast);
  var toastSvg = toast.querySelector('svg');
  var toastText = toast.querySelector('.toast-text');
  var toastAction = toast.querySelector('.toast-action');
  var toastTimer = 0;
  var onToastAction = null;
  var hideToast = function () { toast.classList.remove('is-on', 'has-action'); toastAction.hidden = true; onToastAction = null; };
  // opts.action + opts.onAction add a button, like "Undo"
  var showToast = function (message, kind, opts) {
    kind = toastIcons[kind] ? kind : 'info';
    message = String(message).replace(/\.\.(\s|$)/g, '.$1'); // "First L.." -> "First L."
    opts = opts || {};
    toastText.textContent = '';
    clearTimeout(toastTimer);
    onToastAction = opts.onAction || null;
    // set the text on the next frame so screen readers announce it every time
    requestAnimationFrame(function () {
      toast.setAttribute('data-kind', kind);
      toastSvg.innerHTML = toastIcons[kind];
      toastText.textContent = message;
      toastAction.hidden = !opts.action;
      toastAction.textContent = opts.action || '';
      toast.classList.toggle('has-action', !!opts.action);
      toast.classList.add('is-on');
    });
    toastTimer = setTimeout(hideToast, opts.action ? 6000 : (message.length > 70 ? 4200 : 2800));
  };
  toastAction.addEventListener('click', function () {
    var fn = onToastAction;
    clearTimeout(toastTimer);
    hideToast();
    if (fn) fn();
  });
  window.StudySwapToast = showToast;
  // A message left by the previous page (like "Posted" after Ask for help)
  try {
    var waiting = sessionStorage.getItem('studyswap-toast');
    if (waiting) { sessionStorage.removeItem('studyswap-toast'); setTimeout(function () { showToast(waiting, 'success'); }, 500); }
  } catch (e) { /* storage blocked: skip */ }
  // Buttons that aren't wired up say so. data-toast gives a custom message,
  // data-silent means another script handles the button itself.
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('button.btn, button.report');
    if (!btn || btn.hasAttribute('data-silent')) return;
    showToast(btn.getAttribute('data-toast') || 'Design draft: this button doesn’t do anything yet.');
  });

  /* ---------- 6. Segmented toggles with a sliding thumb ---------- */
  var segHandlers = {};
  document.querySelectorAll('.seg').forEach(function (group) {
    var thumb = document.createElement('span');
    thumb.className = 'seg-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    group.insertBefore(thumb, group.firstChild);
    var current = group.querySelector('[aria-pressed="true"]');

    var place = function (instant) {
      if (instant) thumb.style.transition = 'none';
      thumb.style.width = current.offsetWidth + 'px';
      thumb.style.transform = 'translateX(' + current.offsetLeft + 'px)';
      if (instant) { void thumb.offsetWidth; thumb.style.transition = ''; }
    };
    place(true);
    watchResize(group, function () { place(true); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { place(true); });

    group.querySelectorAll('.seg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn === current) return;
        current.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-pressed', 'true');
        current = btn;
        place(false);
        var fn = segHandlers[group.getAttribute('data-seg')];
        if (fn) fn(btn.getAttribute('data-value'));
      });
    });
  });
})();
