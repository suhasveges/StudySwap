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
  // A message left by the previous page (like "Posted" after Post a swap)
  try {
    var waiting = sessionStorage.getItem('studyswap-toast');
    if (waiting) { sessionStorage.removeItem('studyswap-toast'); setTimeout(function () { showToast(waiting, 'success'); }, 500); }
  } catch (e) { /* storage blocked: skip */ }
  // Buttons that aren't wired up say so. data-toast gives a custom message,
  // data-silent means another script handles the button itself.
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('button.btn, button.report');
    if (!btn || btn.hasAttribute('data-silent')) return;
    showToast(btn.getAttribute('data-toast') || 'This isn’t available yet.');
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
      // Size and move the thumb onto the pressed button (works for one row or a 2x2 grid)
      thumb.style.width = current.offsetWidth + 'px';
      thumb.style.height = current.offsetHeight + 'px';
      thumb.style.transform = 'translate(' + current.offsetLeft + 'px, ' + current.offsetTop + 'px)';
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

  /* ---------- 7. 3D skills roadmap ----------
     Drawing only. js/home.js builds the topics from your real data and calls
     window.StudySwapRoadmap.show({ learn: [...], teach: [...] }).
     Each topic: { n: name, s: 'done' | 'current' | 'next', state: label,
                   text, facts: [[number, label], [number, label]], helpers: html,
                   action: { href, text } } */
  var board = document.getElementById('road-board');
  if (board) {
    var MAX_NODES = 6;
    var check = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
    var stateChip = { done: 'chip chip--ok', current: 'chip', next: 'chip chip--want' };
    var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var nodesEl = board.querySelector('.nodes');
    var pathSvg = board.querySelector('.board-path');
    var wrap = document.querySelector('.roadmap');
    var emptyEl = document.getElementById('road-empty');
    var pipsEl = document.querySelector('.road-pips');
    var countEl = document.getElementById('road-count');
    var moreEl = document.getElementById('road-more');
    var detailBody = document.querySelector('.road-detail-body');
    var rd = {
      state: document.getElementById('rd-state'), name: document.getElementById('rd-name'),
      text: document.getElementById('rd-text'), facts: document.getElementById('rd-facts'),
      helpers: document.getElementById('rd-helpers'), action: document.getElementById('rd-action')
    };
    var modes = { learn: [], teach: [] }, mode = 'learn', road = [], all = [], picked = 0;

    var drawPath = function () {
      if (!road.length) { pathSvg.innerHTML = ''; return; }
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

    var select = function (i, animate) {
      var t = road[i];
      picked = i;
      nodesEl.querySelectorAll('.node').forEach(function (n, j) { n.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
      var fill = function () {
        rd.state.className = stateChip[t.s];
        rd.state.textContent = t.state;
        rd.name.textContent = t.n;
        rd.text.textContent = t.text;
        rd.facts.innerHTML = t.facts.map(function (f) { return '<p class="fact"><strong>' + esc(f[0]) + '</strong>' + esc(f[1]) + '</p>'; }).join('');
        rd.helpers.innerHTML = t.helpers;
        rd.action.textContent = t.action.text;
        rd.action.setAttribute('href', t.action.href);
        detailBody.classList.remove('is-swapping');
      };
      if (animate && !reduceMotion.matches) {
        detailBody.classList.add('is-swapping');
        setTimeout(fill, 160);
      } else fill();
    };

    var render = function (animate) {
      all = modes[mode] || [];
      road = all.slice(0, MAX_NODES);
      var empty = !road.length;
      wrap.hidden = empty;
      emptyEl.hidden = !empty;
      if (empty) {
        emptyEl.innerHTML = mode === 'learn'
          ? '<div><strong>Your roadmap is empty</strong>Add topics you need help with in <a class="text-link" href="#topics">Adjust your topics</a>, or <a class="text-link" href="help.html">post a swap</a>. Each one becomes a step here.</div>'
          : '<div><strong>No teaching topics yet</strong>Add topics you’re good at in <a class="text-link" href="#topics">Adjust your topics</a>, and you’ll see your mutual swaps for each one.</div>';
        return;
      }
      nodesEl.style.setProperty('--cols', road.length);
      nodesEl.style.setProperty('--cols-sm', Math.min(road.length, 3));
      var doneCount = 0;
      nodesEl.innerHTML = road.map(function (t, i) {
        if (t.s === 'done') doneCount++;
        var top = t.s === 'done' ? check : String(i + 1);
        return '<button class="node is-' + t.s + '" type="button" data-silent aria-pressed="false" style="--n:' + i + '"' +
          ' aria-label="' + esc(t.n) + ', ' + esc(t.state) + '">' +
          '<span class="cube-wrap" aria-hidden="true"><span class="cube-shadow"></span><span class="cube">' +
          '<span class="face face--left"></span><span class="face face--right"></span>' +
          '<span class="face face--front"></span><span class="face face--top">' + top + '</span></span></span>' +
          '<span class="node-text" aria-hidden="true"><span class="node-name">' + esc(t.n) + '</span>' +
          '<span class="node-state">' + esc(t.state) + '</span></span></button>';
      }).join('');
      pipsEl.innerHTML = road.map(function (t) { return '<span class="is-' + t.s + '"></span>'; }).join('');
      countEl.textContent = mode === 'learn'
        ? doneCount + ' of ' + road.length + ' topics done'
        : road.filter(function (t) { return t.s === 'current'; }).length + ' of ' + road.length + ' topics have classmates asking';
      moreEl.hidden = all.length <= MAX_NODES;
      moreEl.textContent = '+' + (all.length - MAX_NODES) + ' more in Settings';
      nodesEl.querySelectorAll('.node').forEach(function (n, i) {
        n.addEventListener('click', function () { select(i, true); });
      });
      var cur = road.map(function (t) { return t.s; }).indexOf('current');
      select(cur < 0 ? 0 : cur, animate);
      drawPath();
    };

    window.StudySwapRoadmap = {
      show: function (data) {
        var keep = road[picked] && road[picked].n;
        modes = data;
        render(false);
        var again = road.map(function (t) { return t.n; }).indexOf(keep);
        if (again > -1) select(again, false);
      }
    };
    watchResize(board, drawPath);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawPath);
    segHandlers.road = function (key) { mode = key; render(true); };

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

  /* ---------- 8. Learning hours chart + Time by subject donut ----------
     Drawing only. js/home.js adds up your real study sessions and calls
     window.StudySwapStudy.show({ week: view, month: view }), where a view is
     { caption, max, ticks: [..], today: index or -1, items: [[label, helping hrs, learning hrs]],
       subjects: [{ name, hours }] }. The Week/Month toggle switches both. */
  var chart = document.getElementById('hours-chart');
  if (chart) {
    var studyData = null, studyKey = 'week';
    var yIn = chart.querySelector('.chart-y-in');
    var grid = chart.querySelector('.chart-grid');
    var bars = chart.querySelector('.bars');
    var tip = chart.querySelector('.chart-tip');
    var plot = chart.querySelector('.chart-plot');
    var totalEl = document.getElementById('hours-total');
    var captionEl = document.getElementById('hours-caption');
    var empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.hidden = true;
    plot.appendChild(empty);
    var hm = function (h) { var m = Math.round(h * 60); return m < 60 ? m + ' min' : hrs(h); };

    var renderChart = function () {
      var d = studyData[studyKey];
      var total = 0;
      yIn.innerHTML = d.ticks.map(function (t) { return '<span style="bottom:' + (t / d.max * 100) + '%">' + fmt(t) + '</span>'; }).join('');
      grid.innerHTML = d.ticks.map(function (t) { return '<span style="bottom:' + (t / d.max * 100) + '%"></span>'; }).join('');
      bars.innerHTML = d.items.map(function (it, i) {
        var sum = it[1] + it[2];
        total += sum;
        var label = it[0] + ': ' + hm(sum) + ', ' + hm(it[1]) + ' helping, ' + hm(it[2]) + ' getting help';
        return '<div class="bar-col' + (i === d.today ? ' is-today' : '') + '" role="listitem">' +
          '<div class="bar' + (sum ? '' : ' is-zero') + '" tabindex="0" role="img" aria-label="' + label + '"' +
          ' data-pct="' + (sum / d.max * 100) + '" data-i="' + i + '">' +
          (it[1] ? '<span class="bar-seg" style="--v:' + it[1] + '"></span>' : '') +
          (it[2] ? '<span class="bar-seg bar-seg--got" style="--v:' + it[2] + '"></span>' : '') +
          '</div><span class="bar-x" aria-hidden="true">' + it[0] + '</span></div>';
      }).join('');
      totalEl.textContent = fmt(total);
      captionEl.textContent = d.caption;
      empty.hidden = total > 0;
      empty.textContent = studyKey === 'week' ? 'No study time this week yet. Press Start studying to track a session.' : 'No study time in the last 4 weeks yet.';
      var grow = function () {
        bars.querySelectorAll('.bar').forEach(function (b) { b.style.setProperty('--h', b.getAttribute('data-pct') + '%'); });
      };
      if (reduceMotion.matches) grow();
      else requestAnimationFrame(function () { requestAnimationFrame(grow); });
    };

    var showTip = function (bar) {
      var it = studyData[studyKey].items[+bar.getAttribute('data-i')];
      tip.innerHTML = '<strong>' + it[0] + ': ' + hm(it[1] + it[2]) + '</strong><span>' + hm(it[1]) + ' helping, ' + hm(it[2]) + ' getting help</span>';
      var col = bar.parentNode;
      var pct = parseFloat(bar.getAttribute('data-pct')) / 100;
      var x = bars.offsetLeft + col.offsetLeft + col.offsetWidth / 2;
      var y = bars.offsetTop + bars.offsetHeight * (1 - pct);
      var half = tip.offsetWidth / 2;
      var maxX = plot.offsetWidth - half;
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

    // Donut
    var segsEl = document.getElementById('donut-segs');
    var donut = document.getElementById('donut');
    var legend = document.getElementById('donut-legend');
    var num = document.getElementById('donut-num');
    var lab = document.getElementById('donut-label');
    var note = document.getElementById('donut-note');
    var donutTotal = 0;
    var resetDonut = function () {
      donut.classList.remove('is-hovering');
      segsEl.querySelectorAll('.donut-seg').forEach(function (x) { x.classList.remove('is-active'); });
      legend.querySelectorAll('li').forEach(function (li) { li.classList.remove('is-active'); });
      num.textContent = fmt(donutTotal);
      lab.textContent = donutTotal === 1 ? 'hour total' : 'hours total';
    };
    var activate = function (i) {
      var li = legend.querySelector('li[data-i="' + i + '"]');
      if (!li) return;
      donut.classList.add('is-hovering');
      segsEl.querySelectorAll('.donut-seg').forEach(function (x) { x.classList.toggle('is-active', x.getAttribute('data-i') === String(i)); });
      legend.querySelectorAll('li').forEach(function (x) { x.classList.toggle('is-active', x === li); });
      num.textContent = li.getAttribute('data-hours');
      lab.textContent = li.getAttribute('data-name');
    };
    var renderDonut = function () {
      var list = studyData[studyKey].subjects;
      donutTotal = list.reduce(function (a, x) { return a + x.hours; }, 0);
      note.textContent = studyKey === 'week' ? 'This week' : 'Last 4 weeks';
      var at = 0;
      segsEl.innerHTML = donutTotal ? list.map(function (x, i) {
        var len = x.hours / donutTotal * 100;
        var gap = list.length > 1 ? 1 : 0;
        var seg = '<circle class="donut-seg" data-i="' + i + '" data-c="' + x.c + '" cx="60" cy="60" r="46" pathLength="100"' +
          ' stroke-dasharray="' + Math.max(len - gap, 0.5) + ' ' + (100 - Math.max(len - gap, 0.5)) + '" stroke-dashoffset="' + (-at) + '"/>';
        at += len;
        return seg;
      }).join('') : '';
      legend.innerHTML = donutTotal ? list.map(function (x, i) {
        return '<li data-i="' + i + '" data-hours="' + fmt(x.hours) + '" data-name="' + esc2(x.name) + '" tabindex="0">' +
          '<span class="swatch" data-c="' + x.c + '" aria-hidden="true"></span><span class="grow">' + esc2(x.name) + '</span>' +
          '<span class="val">' + hm(x.hours) + '</span></li>';
      }).join('') : '<li class="donut-empty">Your subjects show up here after your first study session.</li>';
      resetDonut();
    };
    var esc2 = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    segsEl.addEventListener('pointerover', function (e) { var x = e.target.closest('.donut-seg'); if (x) activate(x.getAttribute('data-i')); });
    segsEl.addEventListener('pointerleave', resetDonut);
    legend.addEventListener('pointerover', function (e) { var li = e.target.closest('li[data-i]'); if (li) activate(li.getAttribute('data-i')); });
    legend.addEventListener('pointerleave', resetDonut);
    legend.addEventListener('focusin', function (e) { var li = e.target.closest('li[data-i]'); if (li) activate(li.getAttribute('data-i')); });
    legend.addEventListener('focusout', resetDonut);

    window.StudySwapStudy = {
      show: function (data) { studyData = data; hideTip(); renderChart(); renderDonut(); }
    };
    segHandlers.hours = function (key) { studyKey = key; if (studyData) { hideTip(); renderChart(); renderDonut(); } };
  }
})();

// Offline / back online: say so, so nobody thinks their message or post was lost.
(function () {
  var say = function (m, k) { if (window.StudySwapToast) window.StudySwapToast(m, k); };
  window.addEventListener('offline', function () { say('You’re offline. Things you save will finish when you’re back online.', 'info'); });
  window.addEventListener('online', function () { say('You’re back online.', 'success'); });
})();
