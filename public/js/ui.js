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

  /* ---------- 7. Count up the stat numbers once ---------- */
  if (!reduceMotion.matches) {
    document.querySelectorAll('[data-count]').forEach(function (el) {
      var target = parseFloat(el.getAttribute('data-count'));
      var decimals = el.getAttribute('data-count').indexOf('.') > -1 ? 1 : 0;
      var startTime = 0;
      el.textContent = (0).toFixed(decimals);
      var step = function (t) {
        if (!startTime) startTime = t;
        var p = Math.min((t - startTime) / 900, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = (target * eased).toFixed(decimals);
        if (p < 1) requestAnimationFrame(step);
      };
      setTimeout(function () { requestAnimationFrame(step); }, 250);
    });
  }

  /* ---------- 8. Learning hours chart (sample data) ---------- */
  var chart = document.getElementById('hours-chart');
  if (chart) {
    // [label, hours helping, hours getting help]
    var hoursData = {
      week: {
        caption: 'This week, Monday to Sunday', max: 2, ticks: [0, 1, 2], today: 4,
        items: [['Mon', .5, .5], ['Tue', 0, .5], ['Wed', 1, .5], ['Thu', 0, 0], ['Fri', 1.5, .5], ['Sat', .5, .5], ['Sun', 0, .5]]
      },
      month: {
        caption: 'Last 4 weeks, by week', max: 8, ticks: [0, 2, 4, 6, 8], today: 3,
        items: [['Oct 12', 2, 2], ['Oct 19', 3, 2.5], ['Oct 26', 1.5, 1.5], ['Nov 2', 3.5, 3]]
      }
    };
    var yIn = chart.querySelector('.chart-y-in');
    var grid = chart.querySelector('.chart-grid');
    var bars = chart.querySelector('.bars');
    var tip = chart.querySelector('.chart-tip');
    var totalEl = document.getElementById('hours-total');
    var captionEl = document.getElementById('hours-caption');

    var renderChart = function (key) {
      var d = hoursData[key];
      var total = 0;
      yIn.innerHTML = d.ticks.map(function (t) { return '<span style="bottom:' + (t / d.max * 100) + '%">' + t + '</span>'; }).join('');
      grid.innerHTML = d.ticks.map(function (t) { return '<span style="bottom:' + (t / d.max * 100) + '%"></span>'; }).join('');
      bars.innerHTML = d.items.map(function (it, i) {
        var sum = it[1] + it[2];
        total += sum;
        var label = it[0] + ': ' + hrs(sum) + ', ' + fmt(it[1]) + ' helping, ' + fmt(it[2]) + ' getting help';
        return '<div class="bar-col' + (i === d.today ? ' is-today' : '') + '" role="listitem">' +
          '<div class="bar' + (sum ? '' : ' is-zero') + '" tabindex="0" role="img" aria-label="' + label + '"' +
          ' data-pct="' + (sum / d.max * 100) + '" data-i="' + i + '">' +
          (it[1] ? '<span class="bar-seg" style="--v:' + it[1] + '"></span>' : '') +
          (it[2] ? '<span class="bar-seg bar-seg--got" style="--v:' + it[2] + '"></span>' : '') +
          '</div><span class="bar-x" aria-hidden="true">' + it[0] + '</span></div>';
      }).join('');
      totalEl.textContent = fmt(total);
      captionEl.textContent = d.caption;
      chart.dataset.key = key;

      // grow the bars up from zero
      var grow = function () {
        bars.querySelectorAll('.bar').forEach(function (b) { b.style.setProperty('--h', b.getAttribute('data-pct') + '%'); });
      };
      if (reduceMotion.matches) grow();
      else requestAnimationFrame(function () { requestAnimationFrame(grow); });
    };

    var showTip = function (bar) {
      var it = hoursData[chart.dataset.key].items[+bar.getAttribute('data-i')];
      tip.innerHTML = '<strong>' + it[0] + ': ' + hrs(it[1] + it[2]) + '</strong><span>' + fmt(it[1]) + ' helping, ' + fmt(it[2]) + ' getting help</span>';
      var col = bar.parentNode;
      var pct = parseFloat(bar.getAttribute('data-pct')) / 100;
      var x = bars.offsetLeft + col.offsetLeft + col.offsetWidth / 2;
      var y = bars.offsetTop + bars.offsetHeight * (1 - pct);
      var half = tip.offsetWidth / 2;
      var maxX = chart.querySelector('.chart-plot').offsetWidth - half;
      tip.style.left = Math.max(half, Math.min(x, maxX)) + 'px';
      tip.style.top = y + 'px';
      tip.classList.add('is-on');
    };
    var hideTip = function () { tip.classList.remove('is-on'); };

    bars.addEventListener('pointerover', function (e) {
      var col = e.target.closest('.bar-col');
      if (col) showTip(col.querySelector('.bar'));
    });
    bars.addEventListener('pointerleave', hideTip);
    bars.addEventListener('focusin', function (e) { if (e.target.classList.contains('bar')) showTip(e.target); });
    bars.addEventListener('focusout', hideTip);

    renderChart('week');
    segHandlers.hours = function (key) { hideTip(); renderChart(key); };
  }

  /* ---------- 9. 3D skills roadmap (sample data) ---------- */
  var board = document.getElementById('road-board');
  if (board) {
    var roads = {
      alg: [
        { n: 'Linear equations', s: 'done', t: 'Solving for x in one and two steps, including fractions.', h: 3, ss: 3 },
        { n: 'Graphing lines', s: 'done', t: 'Slope, intercepts, and slope-intercept form.', h: 2, ss: 2 },
        { n: 'Systems of equations', s: 'done', t: 'Substitution and elimination with two equations.', h: 1.5, ss: 1 },
        { n: 'Factoring', s: 'done', t: 'Common factors, trinomials, and difference of squares.', h: 2, ss: 2 },
        { n: 'Quadratics', s: 'current', t: 'Factoring, the quadratic formula, and reading parabolas.', h: 2.5, ss: 2 },
        { n: 'Exponentials', s: 'next', t: 'Growth, decay, and exponent rules. Your class starts this after quadratics.', h: 0, ss: 0 }
      ],
      bio: [
        { n: 'Cell structure', s: 'done', t: 'Organelles and what each one does.', h: 1.5, ss: 1 },
        { n: 'Cell division', s: 'done', t: 'Mitosis, meiosis, and the cell cycle.', h: 2, ss: 2 },
        { n: 'Cell transport', s: 'current', t: 'Diffusion, osmosis, and active transport.', h: 1, ss: 1 },
        { n: 'Genetics', s: 'next', t: 'Punnett squares, dominant and recessive traits.', h: 0, ss: 0 },
        { n: 'DNA and proteins', s: 'next', t: 'How DNA is copied and turned into proteins.', h: 0, ss: 0 },
        { n: 'Evolution', s: 'next', t: 'Natural selection and evidence for evolution.', h: 0, ss: 0 }
      ]
    };
    var stateText = { done: 'Done', current: 'In progress', next: 'Up next' };
    var stateChip = { done: 'chip chip--ok', current: 'chip', next: 'chip chip--want' };
    var check = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

    var nodesEl = board.querySelector('.nodes');
    var pathSvg = board.querySelector('.board-path');
    var pipsEl = document.querySelector('.road-pips');
    var countEl = document.getElementById('road-count');
    var detailBody = document.querySelector('.road-detail-body');
    var rd = {
      state: document.getElementById('rd-state'), name: document.getElementById('rd-name'),
      text: document.getElementById('rd-text'), hours: document.getElementById('rd-hours'),
      sessions: document.getElementById('rd-sessions'), helpers: document.getElementById('rd-helpers')
    };
    var road = roads.alg;

    var drawPath = function () {
      var pts = Array.prototype.map.call(nodesEl.children, function (node) {
        var cw = node.querySelector('.cube-wrap');
        return {
          x: nodesEl.offsetLeft + node.offsetLeft + cw.offsetLeft + cw.offsetWidth / 2,
          y: nodesEl.offsetTop + node.offsetTop + cw.offsetTop + cw.offsetHeight / 2
        };
      });
      var currentIndex = road.map(function (t) { return t.s; }).lastIndexOf('done') + 1;
      var done = '', todo = '';
      for (var i = 0; i < pts.length - 1; i++) {
        var p = pts[i], q = pts[i + 1], mx = (p.x + q.x) / 2;
        var seg = 'M' + p.x + ' ' + p.y + 'C' + mx + ' ' + p.y + ' ' + mx + ' ' + q.y + ' ' + q.x + ' ' + q.y;
        if (i + 1 <= currentIndex) done += seg; else todo += seg;
      }
      pathSvg.innerHTML = '<path class="path-todo" d="' + todo + '"/><path class="path-done" d="' + done + '"/>';
    };

    // "Classmates strong at this" lists real students at your school (home.js fills
    // window.StudySwapRoadHelpers once classmates load). No made-up names.
    var shown = null;
    var showHelpers = function (topic) {
      var f = window.StudySwapRoadHelpers;
      rd.helpers.innerHTML = f ? f(topic) : 'Finding classmates who know this…';
    };
    document.addEventListener('studyswap:classmates', function () { if (shown) showHelpers(shown); });

    var select = function (i, animate) {
      var t = road[i];
      shown = t.n;
      nodesEl.querySelectorAll('.node').forEach(function (n, j) { n.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
      var fill = function () {
        rd.state.className = stateChip[t.s];
        rd.state.textContent = stateText[t.s];
        rd.name.textContent = t.n;
        rd.text.textContent = t.t;
        rd.hours.textContent = fmt(t.h);
        rd.sessions.textContent = t.ss;
        showHelpers(t.n);
        detailBody.classList.remove('is-swapping');
      };
      if (animate && !reduceMotion.matches) {
        detailBody.classList.add('is-swapping');
        setTimeout(fill, 160);
      } else fill();
    };

    var renderRoad = function (key, animate) {
      road = roads[key];
      var doneCount = 0;
      nodesEl.innerHTML = road.map(function (t, i) {
        if (t.s === 'done') doneCount++;
        var top = t.s === 'done' ? check : String(i + 1);
        return '<button class="node is-' + t.s + '" type="button" aria-pressed="false" style="--n:' + i + '"' +
          ' aria-label="' + t.n + ', ' + stateText[t.s] + '">' +
          '<span class="cube-wrap" aria-hidden="true"><span class="cube-shadow"></span><span class="cube">' +
          '<span class="face face--left"></span><span class="face face--right"></span>' +
          '<span class="face face--front"></span><span class="face face--top">' + top + '</span></span></span>' +
          '<span class="node-text" aria-hidden="true"><span class="node-name">' + t.n + '</span>' +
          '<span class="node-state">' + stateText[t.s] + '</span></span></button>';
      }).join('');
      pipsEl.innerHTML = road.map(function (t) { return '<span class="is-' + t.s + '"></span>'; }).join('');
      countEl.textContent = doneCount + ' of ' + road.length + ' topics done';
      nodesEl.querySelectorAll('.node').forEach(function (n, i) {
        n.addEventListener('click', function () { select(i, true); });
      });
      var cur = road.map(function (t) { return t.s; }).indexOf('current');
      select(cur < 0 ? 0 : cur, animate);
      drawPath();
    };

    renderRoad('alg', false);
    watchResize(board, drawPath);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawPath);
    segHandlers.road = function (key) { renderRoad(key, true); };

    // tilt the whole board toward the cursor
    if (fancy) {
      var area = board.parentNode;
      var frame2 = 0;
      area.addEventListener('pointermove', function (e) {
        var r = area.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        cancelAnimationFrame(frame2);
        frame2 = requestAnimationFrame(function () {
          board.classList.add('is-tracking');
          board.style.setProperty('--by', (x * 14).toFixed(2) + 'deg');
          board.style.setProperty('--bx', (30 - y * 10).toFixed(2) + 'deg');
        });
      });
      area.addEventListener('pointerleave', function () {
        cancelAnimationFrame(frame2);
        board.classList.remove('is-tracking');
        board.style.removeProperty('--by');
        board.style.removeProperty('--bx');
      });
    }
  }

  /* ---------- 10. Donut: hover a subject to see its hours ---------- */
  var donut = document.getElementById('donut');
  if (donut) {
    var num = document.getElementById('donut-num');
    var lab = document.getElementById('donut-label');
    var legendItems = document.querySelectorAll('.donut-legend li');
    var activate = function (key) {
      var item = document.querySelector('.donut-legend li[data-key="' + key + '"]');
      donut.classList.add('is-hovering');
      donut.querySelectorAll('.donut-seg').forEach(function (s) { s.classList.toggle('is-active', s.getAttribute('data-key') === key); });
      legendItems.forEach(function (li) { li.classList.toggle('is-active', li === item); });
      num.textContent = item.getAttribute('data-hours');
      lab.textContent = item.getAttribute('data-name');
    };
    var reset = function () {
      donut.classList.remove('is-hovering');
      donut.querySelectorAll('.donut-seg').forEach(function (s) { s.classList.remove('is-active'); });
      legendItems.forEach(function (li) { li.classList.remove('is-active'); });
      num.textContent = '6.5';
      lab.textContent = 'hours total';
    };
    donut.querySelectorAll('.donut-seg').forEach(function (s) {
      s.addEventListener('pointerenter', function () { activate(s.getAttribute('data-key')); });
      s.addEventListener('pointerleave', reset);
    });
    legendItems.forEach(function (li) {
      li.addEventListener('pointerenter', function () { activate(li.getAttribute('data-key')); });
      li.addEventListener('pointerleave', reset);
    });
  }
})();
