/* =========================================================
   StudySwap Settings page.
   - Appearance + Accessibility really save, to your account
     (js/prefs.js + js/auth-guard.js).
   - Everything else is a preview: you can edit it, but nothing is
     saved or sent anywhere until sign-in exists.
   ========================================================= */
(function () {
  var Prefs = window.StudySwapPrefs;
  var toast = window.StudySwapToast || function () {};
  var wrap = document.getElementById('settings');
  if (!wrap || !Prefs) return;

  var NOT_READY = 'Sign-in isn’t ready yet';
  var mobile = window.matchMedia('(max-width: 767px)');
  var bar = document.getElementById('savebar');
  var barWhere = document.getElementById('savebar-where');

  var panels = {};
  var names = {};
  document.querySelectorAll('.set-panel').forEach(function (form) {
    panels[form.getAttribute('data-panel')] = form;
  });
  var links = document.querySelectorAll('.set-link');
  links.forEach(function (a) {
    names[a.getAttribute('href').slice(1)] = a.querySelector('.set-link-name').textContent;
  });

  var current = null;   // which panel is open
  var snapshot = {};    // each panel's saved state, to compare against

  var esc = function (t) {
    return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };

  /* ---------- Form state: read, compare, restore ---------- */
  var fields = function (form) {
    return Array.prototype.filter.call(form.elements, function (el) {
      return el.name && !el.disabled && !el.hasAttribute('data-ignore');
    });
  };
  var keyOf = function (el) { return el.type === 'checkbox' && el.value !== 'on' ? el.name + ':' + el.value : el.name; };
  var readState = function (form) {
    var out = {};
    fields(form).forEach(function (el) {
      if (el.type === 'checkbox') out[keyOf(el)] = el.checked;
      else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else out[el.name] = el.value;
    });
    return JSON.stringify(out);
  };
  var restoreState = function (form, json) {
    var data = JSON.parse(json);
    fields(form).forEach(function (el) {
      if (el.type === 'checkbox') el.checked = !!data[keyOf(el)];
      else if (el.type === 'radio') el.checked = data[el.name] === el.value;
      else el.value = data[el.name] == null ? '' : data[el.name];
    });
    clearErrors(form);
    form.dispatchEvent(new Event('restored'));
  };
  var isDirty = function () { return !!current && readState(panels[current]) !== snapshot[current]; };

  var updateBar = function () {
    var dirty = isDirty();
    if (dirty) barWhere.textContent = names[current];
    bar.classList.toggle('is-on', dirty);
    bar.inert = !dirty;
    document.body.classList.toggle('has-savebar', dirty);
  };

  /* ---------- Errors ---------- */
  var setError = function (input, message) {
    var out = document.getElementById(input.id + '-err');
    if (out) out.textContent = message || '';
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  function clearErrors(form) {
    form.querySelectorAll('[aria-invalid]').forEach(function (el) { setError(el, ''); });
  }

  /* ---------- Appearance + Accessibility (real, saved on this device) ---------- */
  var appForm = panels.appearance;
  var accForm = panels.accessibility;
  var fillDisplay = function (p) {
    appForm.elements.theme.value = p.theme;
    appForm.elements.effects.checked = p.effects;
    accForm.elements.textSize.value = p.text;
    accForm.elements.motion.checked = p.motion;
    accForm.elements.contrast.checked = p.contrast;
    accForm.elements.focusRing.checked = p.focus;
    accForm.elements.underline.checked = p.links;
  };
  var displayFromForms = function () {
    var p = Prefs.read();
    p.theme = appForm.elements.theme.value || 'system';
    p.effects = appForm.elements.effects.checked;
    p.text = accForm.elements.textSize.value || 'default';
    p.motion = accForm.elements.motion.checked;
    p.contrast = accForm.elements.contrast.checked;
    p.focus = accForm.elements.focusRing.checked;
    p.links = accForm.elements.underline.checked;
    return p;
  };
  fillDisplay(Prefs.read());
  // live preview while you change things (only kept once you press Save)
  [appForm, accForm].forEach(function (form) {
    form.addEventListener('change', function () { Prefs.apply(displayFromForms()); });
  });

  document.getElementById('reset-display').addEventListener('click', function () {
    var ok = Prefs.save(Prefs.defaults);
    Prefs.apply(Prefs.defaults);
    fillDisplay(Prefs.defaults);
    snapshot.appearance = readState(appForm);
    snapshot.accessibility = readState(accForm);
    updateBar();
    toast(ok ? 'Appearance and Accessibility are back to their defaults.' : 'Couldn’t save on this device. Your browser may be blocking storage, like in a private window.', ok ? 'success' : 'error');
  });

  /* ---------- Chip editors (topics) ---------- */
  var MAX_TOPICS = 8;
  var xIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  document.querySelectorAll('.chip-editor').forEach(function (ed) {
    var hidden = ed.querySelector('input[type="hidden"]');
    var list = ed.querySelector('.chips');
    var input = ed.querySelector('.chip-add input');
    var addBtn = ed.querySelector('[data-add]');
    var label = ed.getAttribute('data-label');
    var chipClass = ed.classList.contains('chip-editor--want') ? 'chip chip--want' : 'chip';
    var items = function () { return hidden.value ? hidden.value.split('|') : []; };

    var render = function () {
      var all = items();
      list.innerHTML = all.length ? all.map(function (t) {
        return '<li><span class="' + chipClass + ' chip--edit">' + esc(t) +
          '<button class="chip-x" type="button" aria-label="Remove ' + esc(t) + '">' + xIcon + '</button></span></li>';
      }).join('') : '<li class="empty-note">No topics yet.</li>';
    };
    var set = function (arr) {
      hidden.value = arr.join('|');
      render();
      hidden.form.dispatchEvent(new Event('input', { bubbles: true }));
    };
    var add = function () {
      var t = input.value.replace(/\s+/g, ' ').trim().replace(/\|/g, '');
      var all = items();
      if (!t) { toast('Type a ' + label + ' first.', 'error'); input.focus(); return; }
      if (all.some(function (x) { return x.toLowerCase() === t.toLowerCase(); })) { toast('“' + t + '” is already on your list.', 'error'); return; }
      if (all.length >= MAX_TOPICS) { toast('You can list up to ' + MAX_TOPICS + ' topics. Remove one first.', 'error'); return; }
      set(all.concat(t));
      input.value = '';
      input.focus();
    };

    addBtn.addEventListener('click', add);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); add(); }
    });
    list.addEventListener('click', function (e) {
      var x = e.target.closest('.chip-x');
      if (!x) return;
      var li = x.closest('li');
      var index = Array.prototype.indexOf.call(list.children, li);
      var all = items();
      all.splice(index, 1);
      set(all);
      // keep keyboard focus nearby after removing
      var nextX = list.querySelectorAll('.chip-x')[Math.min(index, all.length - 1)];
      (nextX || input).focus();
    });
    hidden.form.addEventListener('restored', render);
    render();
  });

  /* ---------- Profile preview card + bio counter ---------- */
  var acc = panels.account.elements;
  var pro = panels.profile.elements;
  var priv = panels.privacy.elements;
  var pv = function (id) { return document.getElementById(id); };
  var chipsHtml = function (arr, cls) {
    return arr.length ? arr.map(function (t) { return '<span class="' + cls + '">' + esc(t) + '</span>'; }).join('') : '<span class="empty-note">None yet</span>';
  };
  var updatePreview = function () {
    var name = acc.displayName.value.trim() || 'Your name';
    var initials = name.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
    pv('pv-name').textContent = name;
    pv('pv-initials').textContent = initials || '?';
    var bio = pro.bio.value.trim();
    pv('pv-bio').textContent = bio;
    pv('pv-bio').hidden = !bio;
    pv('pr-bio-count').textContent = pro.bio.value.length + ' of 160';
    var courses = Array.prototype.filter.call(panels.profile.querySelectorAll('input[name="course"]'), function (c) { return c.checked; }).map(function (c) { return c.value; });
    pv('pv-courses').innerHTML = chipsHtml(courses, 'chip');
    pv('pv-skills').innerHTML = chipsHtml(pro.skills.value ? pro.skills.value.split('|') : [], 'chip');
    pv('pv-wants').innerHTML = chipsHtml(pro.wants.value ? pro.wants.value.split('|') : [], 'chip chip--want');
    pv('pv-wants-wrap').hidden = priv.wantsVis.value === 'connections';
    pv('vis-now').textContent = priv.profileVis.value === 'connections' ? 'Only people you’ve connected with' : 'My class';
  };
  ['account', 'profile', 'privacy'].forEach(function (k) {
    panels[k].addEventListener('input', updatePreview);
    panels[k].addEventListener('change', updatePreview);
    panels[k].addEventListener('restored', updatePreview);
  });
  updatePreview();

  /* ---------- Validation ---------- */
  var validate = function (key) {
    if (key !== 'account') return null;
    var input = acc.displayName;
    var v = input.value.trim();
    var msg = '';
    if (v.length < 2) msg = 'Enter a name with at least 2 characters.';
    else if (!/^[\p{L}][\p{L} .'\-]*$/u.test(v)) msg = 'Use letters, spaces, periods, hyphens, or apostrophes only.';
    setError(input, msg);
    return msg ? input : null;
  };

  /* ---------- Save + Cancel ---------- */
  var save = function () {
    if (!current) return;
    var form = panels[current];
    var bad = validate(current);
    if (bad) { toast('Fix the highlighted field, then save again.', 'error'); bad.focus(); return; }
    if (form.getAttribute('data-kind') === 'local') {
      var ok = Prefs.save(displayFromForms());
      if (!ok) { toast('Couldn’t save on this device. Your browser may be blocking storage, like in a private window.', 'error'); return; }
      toast('Saved to your account.', 'success');
    } else {
      toast('Looks good. This is a preview, so changes aren’t kept until sign-in is ready.', 'info');
    }
    snapshot[current] = readState(form);
    updateBar();
  };
  var cancel = function () {
    if (!current) return;
    restoreState(panels[current], snapshot[current]);
    if (panels[current].getAttribute('data-kind') === 'local') Prefs.apply(Prefs.read());
    updateBar();
    toast('Changes canceled.', 'info');
  };
  document.getElementById('sb-save').addEventListener('click', save);
  document.getElementById('sb-cancel').addEventListener('click', cancel);
  Object.keys(panels).forEach(function (k) {
    panels[k].addEventListener('submit', function (e) { e.preventDefault(); save(); }); // Enter in a text field
    panels[k].addEventListener('input', updateBar);
    panels[k].addEventListener('change', updateBar);
  });
  window.addEventListener('beforeunload', function (e) {
    if (isDirty()) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------- Confirm dialog ---------- */
  var dlg = document.getElementById('confirm');
  var ask = function (o) {
    return new Promise(function (resolve) {
      if (!dlg.showModal) { resolve(window.confirm(o.title)); return; }
      document.getElementById('confirm-title').textContent = o.title;
      document.getElementById('confirm-body').textContent = o.body;
      document.getElementById('confirm-no').textContent = o.no || 'Cancel';
      var yes = document.getElementById('confirm-yes');
      yes.textContent = o.yes;
      yes.className = 'btn btn--sm ' + (o.danger ? 'btn--danger' : 'btn--primary');
      dlg.returnValue = '';
      dlg.addEventListener('close', function () { resolve(dlg.returnValue === 'ok'); }, { once: true });
      dlg.showModal(); // focus starts on the safe button
    });
  };

  document.querySelectorAll('[data-remove]').forEach(function (b) {
    b.addEventListener('click', function () {
      var who = b.getAttribute('data-remove');
      ask({ title: 'Remove ' + who + '?', body: 'Your chat with ' + who + ' will end. You can connect again later.', yes: 'Remove', danger: true })
        .then(function (ok) { if (ok) toast(NOT_READY + ', so ' + who + ' wasn’t removed.'); b.focus(); });
    });
  });
  document.querySelectorAll('[data-unblock]').forEach(function (b) {
    b.addEventListener('click', function () {
      var who = b.getAttribute('data-unblock');
      ask({ title: 'Unblock ' + who + '?', body: who + ' will be able to see your profile and send you connection requests again.', yes: 'Unblock' })
        .then(function (ok) { if (ok) toast(NOT_READY + ', so ' + who + ' is still blocked.'); b.focus(); });
    });
  });

  /* ---------- Change password (checks only, nothing is sent) ---------- */
  var pNow = document.getElementById('p-now');
  var pNew = document.getElementById('p-new');
  var pAgain = document.getElementById('p-again');
  document.getElementById('p-show').addEventListener('change', function (e) {
    [pNow, pNew, pAgain].forEach(function (el) { el.type = e.target.checked ? 'text' : 'password'; });
  });
  document.getElementById('p-update').addEventListener('click', function () {
    setError(pNow, pNow.value ? '' : 'Enter your current password.');
    setError(pNew, pNew.value.length >= 8 ? '' : 'Use at least 8 characters.');
    setError(pAgain, pAgain.value && pAgain.value === pNew.value ? '' : 'The two new passwords don’t match.');
    var bad = [pNow, pNew, pAgain].filter(function (el) { return el.hasAttribute('aria-invalid'); })[0];
    if (bad) { bad.focus(); return; }
    [pNow, pNew, pAgain].forEach(function (el) { el.value = ''; });
    toast(NOT_READY + ', so your password wasn’t changed.');
  });

  /* ---------- Delete account (type DELETE to enable) ---------- */
  var delDlg = document.getElementById('delete-dialog');
  var delType = document.getElementById('del-type');
  var delYes = document.getElementById('del-yes');
  var openDelete = document.getElementById('open-delete');
  delType.addEventListener('input', function () { delYes.disabled = delType.value.trim().toUpperCase() !== 'DELETE'; });
  openDelete.addEventListener('click', function () {
    delType.value = '';
    delYes.disabled = true;
    delDlg.returnValue = '';
    delDlg.showModal();
  });
  delDlg.addEventListener('close', function () {
    if (delDlg.returnValue === 'ok') toast(NOT_READY + ', so no account was deleted.');
    openDelete.focus();
  });

  /* ---------- Switching categories (each has its own address, like #privacy) ---------- */
  var show = function (id, moveFocus) {
    Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== id; });
    links.forEach(function (a) {
      if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    wrap.setAttribute('data-view', id ? 'panel' : 'list');
    current = id;
    updateBar();
    if (moveFocus) {
      if (mobile.matches) window.scrollTo(0, 0);
      if (id) document.getElementById('h-' + id).focus({ preventScroll: !mobile.matches });
      else if (moveFocus.from) { var back = wrap.querySelector('.set-link[href="#' + moveFocus.from + '"]'); if (back) back.focus(); }
    }
  };
  var wanted = function () {
    var id = location.hash.slice(1);
    if (panels[id]) return id;
    return mobile.matches ? null : (current || 'account');
  };
  var route = function () {
    var id = wanted();
    if (id === current) { show(id, false); return; }
    if (isDirty()) {
      var leaving = current;
      ask({ title: 'Discard changes?', body: 'You changed ' + names[leaving] + ' settings but didn’t save them.', no: 'Keep editing', yes: 'Discard' })
        .then(function (ok) {
          if (!ok) { history.replaceState(null, '', '#' + leaving); return; }
          restoreState(panels[leaving], snapshot[leaving]);
          if (panels[leaving].getAttribute('data-kind') === 'local') Prefs.apply(Prefs.read());
          show(id, { from: leaving });
        });
      return;
    }
    show(id, { from: current });
  };

  // remember how every panel starts, so we can tell when something changed
  Object.keys(panels).forEach(function (k) { snapshot[k] = readState(panels[k]); });
  show(wanted(), false);
  window.addEventListener('hashchange', route);
  var onBreakpoint = function () { if (!isDirty()) show(wanted(), false); };
  if (mobile.addEventListener) mobile.addEventListener('change', onBreakpoint);
})();
