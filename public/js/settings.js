/* =========================================================
   StudySwap Settings page.
   Everything saves to your account automatically as you change it:
   switches and choices right away, typing about a second after you stop.
   - Appearance + Accessibility: js/prefs.js (+ js/auth-guard.js for the account copy)
   - Account, Profile, Privacy: js/settings-account.js
   - Blocked people: js/settings-social.js  (Connections has its own page now: connections.html)
   ========================================================= */
(function () {
  // Old links to Settings > Connections go to the new Connections page
  if (location.hash === '#connections') { location.replace('connections.html'); return; }
  var Prefs = window.StudySwapPrefs;
  var toast = window.StudySwapToast || function () {};
  var wrap = document.getElementById('settings');
  if (!wrap || !Prefs) return;

  var NOT_READY = 'This isn’t connected yet';
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  var mobile = window.matchMedia('(max-width: 767px)');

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
  var snapshot = {};    // each panel's last saved state, to compare against
  var initial = {};     // each panel's state when the page opened (for "Reset section")
  var savedAt = {};     // when each panel was last saved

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
  // Has panel k changed since it was last saved?
  var changed = function (k) { return !!panels[k] && readState(panels[k]) !== snapshot[k]; };
  var isDirty = function () { return !!current && changed(current); };
  var updateBar = function () {};   // (the old Save bar is gone; kept so older calls still work)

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

  /* ---------- Status next to each title: Saving… / Saved just now / Couldn't save ---------- */
  var status = {};
  var setStatus = function (k, text, kind) {
    var el = panels[k] && panels[k].querySelector('.saved-at');
    status[k] = kind || '';
    if (!el) return;
    el.textContent = text;
    el.setAttribute('data-kind', kind || '');
  };
  var renderSaved = function () {
    Object.keys(panels).forEach(function (k) {
      if (!savedAt[k] || (status[k] && status[k] !== 'saved')) return;
      var mins = Math.floor((Date.now() - savedAt[k]) / 60000);
      setStatus(k, mins < 1 ? 'Saved just now' : 'Saved ' + mins + ' min ago', 'saved');
    });
  };
  setInterval(renderSaved, 30000);

  /* ---------- Appearance + Accessibility (real: saved to your account, with a copy on this device) ---------- */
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
  // After sign-in, js/auth-guard.js loads this account's settings and then shows the page
  // (removes html.auth-pending). Refresh the form then, so it matches the account.
  if (document.documentElement.classList.contains('auth-pending') && 'MutationObserver' in window) {
    var authWatch = new MutationObserver(function () {
      if (document.documentElement.classList.contains('auth-pending')) return;
      authWatch.disconnect();
      // The page opened but your account didn't load (offline?): say so, and keep autosave off
      if (!window.StudySwapMe) ['account', 'profile', 'privacy'].forEach(function (k) { API.loadFailed(k); });
      if (changed('appearance') || changed('accessibility')) return; // don't wipe something the person is editing
      fillDisplay(Prefs.read());
      snapshot.appearance = readState(appForm);
      snapshot.accessibility = readState(accForm);
      updateBar();
    });
    authWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  // change the look right away (it also saves automatically, see Autosave below)
  [appForm, accForm].forEach(function (form) {
    form.addEventListener('change', function () { Prefs.apply(displayFromForms()); });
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
      var index = Array.prototype.indexOf.call(list.children, x.closest('li'));
      var all = items();
      all.splice(index, 1);
      set(all);
      var nextX = list.querySelectorAll('.chip-x')[Math.min(index, all.length - 1)];
      (nextX || input).focus();
    });
    hidden.form.addEventListener('restored', render);
    render();
  });

  /* ---------- Share StudySwap (Help & Support) ----------
     Only here in Settings, so it never pops up at students. The link is the plain
     welcome page: no name, no code, no tracking. On phones the Share button opens
     the phone's own share sheet; on computers it copies the link instead. */
  var shareLinkBox = document.getElementById('share-link');
  if (shareLinkBox) {
    var shareStatus = document.getElementById('share-status');
    var shareUrl = shareLinkBox.value;
    var shareText = 'I use StudySwap to trade study help with classmates: I help you with what I know, you help me with what you know. Join here:';
    var said = function (msg) { shareStatus.textContent = msg; };
    var copyLink = function () {
      var fallback = function () {
        shareLinkBox.focus();
        shareLinkBox.select();
        said('Link selected. Press Cmd+C or Ctrl+C to copy it.');
      };
      if (!navigator.clipboard || !navigator.clipboard.writeText) { fallback(); return; }
      navigator.clipboard.writeText(shareUrl).then(function () {
        said('Link copied. Paste it in a message to a classmate.');
        toast('Link copied.', 'success');
      }, fallback);
    };
    document.getElementById('share-copy').addEventListener('click', copyLink);
    document.getElementById('share-btn').addEventListener('click', function () {
      if (!navigator.share) { copyLink(); return; }
      navigator.share({ title: 'StudySwap', text: shareText, url: shareUrl }).then(function () {
        said('Thanks for sharing StudySwap!');
      }, function (err) {
        if (err && err.name === 'AbortError') return;   // they closed the share sheet: that's fine
        copyLink();
      });
    });
    shareLinkBox.addEventListener('focus', function () { shareLinkBox.select(); });
  }

  /* ---------- Profile preview ("View as" a classmate or a connection) ---------- */
  var acc = panels.account.elements;
  var pro = panels.profile.elements;
  var priv = panels.privacy.elements;
  var $ = function (id) { return document.getElementById(id); };
  var viewAs = 'classmate';

  var CELL = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5.5 8.5C7 4.5 13 3.5 17 6s4 9.5.5 12-10 2.5-12-1.5-1.5-5.5 0-8z"/><circle cx="12.5" cy="11.5" r="2.8" fill="currentColor" fill-opacity=".25"/><circle cx="8" cy="15" r="1" fill="currentColor"/><circle cx="16.5" cy="15.5" r="1" fill="currentColor"/><circle cx="16" cy="8.5" r=".9" fill="currentColor"/></svg>';
  var ATOM = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><ellipse cx="12" cy="12" rx="9.5" ry="3.8"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(120 12 12)"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/></svg>';
  // A small symbol for each topic bubble, picked from the topic's words
  var glyph = function (t) {
    var s = t.toLowerCase();
    if (/(cell|dna|gene|evolu|protein|mitos|meios|osmos|biolog|organ|photosyn|transport)/.test(s)) return CELL;
    if (/(atom|mole|reaction|bond|chem|element|acid|periodic)/.test(s)) return ATOM;
    if (/(equation|graph|factor|quadratic|linear|system|exponent|algebra|geometr|slope|function|math|polynom|trig|angle)/.test(s)) return '<span class="glyph-txt">x²</span>';
    return '<span class="glyph-txt">' + esc(t.charAt(0).toUpperCase()) + '</span>';
  };
  // Topic levels (same names as TOPIC_LEVELS in js/requests.js)
  var LEVEL_NAMES = { ms: 'Middle school', hs: 'High school', ap: 'AP / Honors', college: 'College', pro: 'Professional' };
  var bubbles = function (arr, levels) {
    return arr.length ? arr.map(function (t, i) {
      var lv = LEVEL_NAMES[(levels || [])[i]];
      return '<li class="bubble"><span class="bubble-ring"><span class="bubble-in">' + glyph(t) + '</span></span><span class="bubble-label">' + esc(t) +
        (lv ? '<span class="bubble-lv">' + esc(lv) + '</span>' : '') + '</span></li>';
    }).join('') : '<li class="empty-note">None yet</li>';
  };
  var split = function (v) { return v ? v.split('|') : []; };
  // Your profile photo (set by js/photo-editor.js through API.setPhoto). '' = none.
  var myPhoto = '';
  var paintPhoto = function (el, show) {
    var ok = show && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(myPhoto);
    el.style.backgroundImage = ok ? 'url("' + myPhoto + '")' : '';
    el.classList.toggle('has-photo', ok);
  };

  var updatePreview = function () {
    var first = acc.firstName.value.trim();
    var last = acc.lastName.value.trim();
    var name = first ? (last ? first + ' ' + last.charAt(0).toUpperCase() + '.' : first) : 'Your name';
    var initials = ((first.charAt(0) || '?') + last.charAt(0)).toUpperCase();
    if ($('a-short')) $('a-short').textContent = name;
    var color = pro.avatarColor.value || 'blue';
    $('pv-name').textContent = name;
    $('pv-initials').textContent = initials;
    $('pv-initials').className = 'pv-avatar av-' + color;
    $('photo-now').className = 'photo-now av-' + color;
    $('photo-now').textContent = initials;
    paintPhoto($('photo-now'), true);
    // The preview shows your photo only to people allowed to see it (Privacy > photo)
    paintPhoto($('pv-initials'), viewAs === 'connection' || priv.photoVis.value === 'class');
    document.querySelectorAll('.swatch-dot').forEach(function (d) { d.textContent = initials; });
    $('pv-card').setAttribute('data-cover', pro.cover.value || 'graph');

    var bio = pro.bio.value.trim();
    $('pv-bio').textContent = bio;
    $('pr-bio-count').textContent = pro.bio.value.length + ' of 160';

    $('pv-skills').innerHTML = bubbles(split(pro.skills.value), split(pro.skillLevels.value));
    $('pv-wants').innerHTML = bubbles(split(pro.wants.value), split(pro.wantLevels.value));

    // What this viewer is allowed to see, based on the Privacy choices
    var limited = viewAs === 'classmate' && priv.profileVis.value === 'connections';
    var hideWants = limited || (viewAs === 'classmate' && priv.wantsVis.value === 'connections');
    $('pv-meta').hidden = limited;
    $('pv-bio').hidden = limited || !bio;
    $('pv-wants-wrap').hidden = hideWants;
    $('pv-locked').hidden = !limited && !hideWants;
    $('pv-locked').querySelector('span').textContent = limited ? 'The rest of this profile is only for connections.' : 'Topics you want help with are only for connections.';
    $('pv-cta').textContent = viewAs === 'classmate' ? 'Connect' : 'Message';
    $('pv-status').textContent = viewAs === 'classmate' ? '' : 'You’re connected';
    $('pv-explain').textContent = viewAs === 'classmate'
      ? 'What a student at your school sees, based on your Privacy settings. Their button sends you a connection request.'
      : 'What someone you’ve connected with sees. Their button opens your chat.';
    var vis = $('vis-now');
    if (vis) vis.textContent = priv.profileVis.value === 'connections' ? 'Only people you’ve connected with' : 'My class';
  };
  document.querySelectorAll('.seg[data-seg="viewas"] .seg-btn').forEach(function (b) {
    b.addEventListener('click', function () { viewAs = b.getAttribute('data-value'); updatePreview(); });
  });
  ['account', 'profile', 'privacy'].forEach(function (k) {
    panels[k].addEventListener('input', updatePreview);
    panels[k].addEventListener('change', updatePreview);
    panels[k].addEventListener('restored', updatePreview);
  });
  updatePreview();

  // When sign-in finishes, js/auth-guard.js fills in your real name, email, school...
  // (anything marked data-me) and sends "studyswap:me". Treat those as the starting values.
  var typedInAccount = false;
  panels.account.addEventListener('input', function (e) { if (e.isTrusted) typedInAccount = true; });
  var onMe = function () {
    loaded.account = true;   // your real name is in, so the Account section may autosave now
    if (typedInAccount && changed('account')) return; // don't overwrite something the person is typing
    var start = readState(panels.account);
    if (snapshot.account !== undefined) snapshot.account = start;
    if (initial.account !== undefined) initial.account = start;
    updatePreview();
  };
  document.addEventListener('studyswap:me', onMe);

  /* ---------- Validation ---------- */
  var validate = function (key) {
    if (key !== 'account') return null;
    var firstBad = null;
    [acc.firstName, acc.lastName].forEach(function (input) {
      var v = input.value.trim();
      var msg = '';
      if (!v) msg = input === acc.firstName ? 'Enter your first name.' : 'Enter your last name.';
      else if (!/^[\p{L}][\p{L} .'\-]*$/u.test(v)) msg = 'Use letters, spaces, periods, hyphens, or apostrophes only.';
      setError(input, msg);
      if (msg && !firstBad) firstBad = input;
    });
    return firstBad;
  };

  /* ---------- Autosave: every change saves to your account ---------- */
  // A section only autosaves once its saved values have loaded, so an account is
  // never overwritten with blank or sample values (for example when offline).
  var loaded = { appearance: true, accessibility: true };
  var timers = {}, busy = {}, again = {};
  var saveNow = function (k) {
    clearTimeout(timers[k]);
    timers[k] = 0;
    var form = panels[k];
    if (!form || !loaded[k] || !changed(k)) return;
    if (validate(k)) { setStatus(k, 'Not saved: fix the name', 'error'); return; }
    if (busy[k]) { again[k] = true; return; }   // one save at a time; the newest values go next
    var state = readState(form);
    if (form.getAttribute('data-kind') === 'local') {
      if (!Prefs.save(displayFromForms())) { setStatus(k, 'Couldn’t save on this device', 'error'); return; }
      snapshot[k] = state;
      savedAt[k] = Date.now();
      setStatus(k, 'Saved just now', 'saved');
      return;
    }
    var saver = API.savers[k];
    if (!saver) return;
    busy[k] = true;
    setStatus(k, 'Saving…', 'saving');
    saver(API.values(k)).then(function () {
      snapshot[k] = state;
      savedAt[k] = Date.now();
      setStatus(k, 'Saved just now', 'saved');
    }, function (err) {
      console.error(err);
      setStatus(k, 'Couldn’t save', 'error');
      toast(err && err.userMessage ? err.userMessage : 'Couldn’t save your ' + names[k] + ' settings. Check your internet connection. We’ll try again with your next change.', 'error');
    }).then(function () {
      busy[k] = false;
      if (again[k]) { again[k] = false; saveNow(k); }
    });
  };
  var schedule = function (k, wait) {
    clearTimeout(timers[k]);
    timers[k] = setTimeout(function () { saveNow(k); }, wait);
  };
  var flushAll = function () { Object.keys(timers).forEach(function (k) { if (timers[k]) saveNow(k); }); };
  var isTyping = function (el) { return !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|email)$/.test(el.type))); };
  Object.keys(panels).forEach(function (k) {
    var f = panels[k];
    f.addEventListener('submit', function (e) { e.preventDefault(); saveNow(k); }); // Enter in a text box saves now
    f.addEventListener('input', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-ignore')) return;
      schedule(k, isTyping(e.target) ? 1000 : 150);   // typing waits ~1s; topic chips save right away
    });
    f.addEventListener('change', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-ignore')) return;
      schedule(k, isTyping(e.target) ? 0 : 150);      // leaving a text box saves it right away
    });
  });
  // Leaving the page or switching tabs sends anything still waiting
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flushAll(); });
  window.addEventListener('beforeunload', function (e) {
    var waiting = Object.keys(timers).some(function (k) { return timers[k]; }) || Object.keys(busy).some(function (k) { return busy[k]; });
    flushAll();
    if (waiting) { e.preventDefault(); e.returnValue = ''; }   // a save is still on its way
  });

  var resetSection = function (k) {
    var form = panels[k];
    if (form.getAttribute('data-kind') === 'local') {
      var d = Prefs.defaults;
      if (k === 'appearance') { appForm.elements.theme.value = d.theme; appForm.elements.effects.checked = d.effects; }
      else {
        accForm.elements.textSize.value = d.text; accForm.elements.motion.checked = d.motion;
        accForm.elements.contrast.checked = d.contrast; accForm.elements.focusRing.checked = d.focus; accForm.elements.underline.checked = d.links;
      }
      Prefs.apply(displayFromForms());
    } else if (API.defaults[k]) {
      API.fill(k, API.defaults[k]);
    } else {
      restoreState(form, initial[k]);
    }
    if (!changed(k)) { toast('This section is already at its defaults.', 'info'); return; }
    saveNow(k);
    toast('Back to defaults.', 'success');
  };
  document.querySelectorAll('[data-reset]').forEach(function (b) {
    b.addEventListener('click', function () { resetSection(b.closest('.set-panel').getAttribute('data-panel')); });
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

  // Remove / Block / Report / Unblock: confirm first, then say it's not wired up yet
  var actions = {
    remove: function (who) { return { title: 'Remove ' + who + '?', body: 'Your chat with ' + who + ' will end. They aren’t told, and you can connect again later.', yes: 'Remove', danger: true, done: NOT_READY + ', so ' + who + ' wasn’t removed.' }; },
    block: function (who) { return { title: 'Block ' + who + '?', body: 'You won’t see each other or be able to message. ' + who + ' isn’t told.', yes: 'Block', danger: true, done: NOT_READY + ', so ' + who + ' wasn’t blocked.' }; },
    report: function (who) { return { title: 'Report ' + who + '?', body: 'A trusted adult at your school will review it. ' + who + ' won’t know who reported them.', yes: 'Report', danger: true, done: 'Design draft: reporting isn’t connected yet.' }; },
    unblock: function (who) { return { title: 'Unblock ' + who + '?', body: who + ' will be able to see your profile and send you connection requests again.', yes: 'Unblock', done: NOT_READY + ', so ' + who + ' is still blocked.' }; }
  };
  var runAction = function (btn, returnFocus) {
    var o = actions[btn.getAttribute('data-act')](btn.getAttribute('data-who'));
    ask(o).then(function (ok) { if (ok) toast(o.done); (returnFocus || btn).focus(); });
  };
  document.querySelectorAll('[data-act="unblock"]').forEach(function (b) {
    b.addEventListener('click', function () { runAction(b); });
  });

  /* ---------- "⋯" menus on connection cards ---------- */
  var closeMenus = function (except) {
    document.querySelectorAll('[data-menu][aria-expanded="true"]').forEach(function (b) {
      if (b === except) return;
      b.setAttribute('aria-expanded', 'false');
      b.nextElementSibling.hidden = true;
    });
  };
  document.querySelectorAll('[data-menu]').forEach(function (btn) {
    var menu = btn.nextElementSibling;
    var items = Array.prototype.slice.call(menu.querySelectorAll('[role="menuitem"]'));
    var open = function () { closeMenus(btn); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); items[0].focus(); };
    var close = function (focusBtn) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (focusBtn) btn.focus(); };
    btn.addEventListener('click', function () { if (menu.hidden) open(); else close(true); });
    btn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' && menu.hidden) { e.preventDefault(); open(); } });
    menu.addEventListener('keydown', function (e) {
      var i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === 'Tab') close(false);
    });
    items.forEach(function (it) {
      it.addEventListener('click', function () { close(false); runAction(it, btn); });
    });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.menu-wrap')) closeMenus(); });

  /* ---------- Change password (checks only, nothing is sent) ---------- */
  var pwToggle = $('pw-toggle');
  var pwForm = $('pw-form');
  var pNow = $('p-now'), pNew = $('p-new'), pAgain = $('p-again');
  var closePw = function () {
    [pNow, pNew, pAgain].forEach(function (el) { el.value = ''; setError(el, ''); });
    pwForm.hidden = true;
    pwToggle.setAttribute('aria-expanded', 'false');
    pwToggle.hidden = false;
  };
  pwToggle.addEventListener('click', function () {
    pwForm.hidden = false;
    pwToggle.setAttribute('aria-expanded', 'true');
    pwToggle.hidden = true;
    pNow.focus();
  });
  $('p-cancel').addEventListener('click', function () { closePw(); pwToggle.focus(); });
  $('p-show').addEventListener('change', function (e) {
    [pNow, pNew, pAgain].forEach(function (el) { el.type = e.target.checked ? 'text' : 'password'; });
  });
  $('p-update').addEventListener('click', function () {
    setError(pNow, pNow.value ? '' : 'Enter your current password.');
    setError(pNew, pNew.value.length >= 8 ? '' : 'Use at least 8 characters.');
    setError(pAgain, pAgain.value && pAgain.value === pNew.value ? '' : 'The two new passwords don’t match.');
    var bad = [pNow, pNew, pAgain].filter(function (el) { return el.hasAttribute('aria-invalid'); })[0];
    if (bad) { bad.focus(); return; }
    if (!API.hooks.changePassword) { toast('Still loading your account. Try again in a moment.', 'info'); return; }
    var btn = $('p-update');
    btn.disabled = true;
    btn.textContent = 'Updating…';
    API.hooks.changePassword(pNow.value, pNew.value).then(function () {
      closePw();
      pwToggle.focus();
      toast('Password updated.', 'success');
    }, function (err) {
      var field = err && err.field === 'new' ? pNew : (err && err.field === 'current' ? pNow : null);
      if (field) { setError(field, err.userMessage); field.focus(); }
      else toast(err && err.userMessage ? err.userMessage : 'Couldn’t update your password. Please try again.', 'error');
    }).then(function () { btn.disabled = false; btn.textContent = 'Update password'; });
  });
  $('p-reset').addEventListener('click', function () {
    if (!API.hooks.resetLink) return;
    API.hooks.resetLink().then(function (email) {
      toast('We sent a reset link to ' + email + '. Check your inbox (and spam).', 'success');
    }, function (err) {
      toast(err && err.userMessage ? err.userMessage : 'Couldn’t send the email. Please try again.', 'error');
    });
  });

  /* ---------- Delete account (type DELETE to enable) ---------- */
  var delDlg = $('delete-dialog');
  var delType = $('del-type');
  var delYes = $('del-yes');
  var openDelete = $('open-delete');
  var delPass = $('del-pass');
  var delErr = $('del-pass-err');
  var usesPassword = function () { return !API.hooks.usesPassword || API.hooks.usesPassword(); };
  var syncDelete = function () {
    var typed = delType.value.trim().toUpperCase() === 'DELETE';
    delYes.disabled = !typed || (usesPassword() && !delPass.value);
  };
  delType.addEventListener('input', syncDelete);
  delPass.addEventListener('input', function () { delErr.textContent = ''; syncDelete(); });
  openDelete.addEventListener('click', function () {
    delType.value = '';
    delPass.value = '';
    delErr.textContent = '';
    $('del-pass-wrap').hidden = !usesPassword();
    $('del-google').hidden = usesPassword();
    syncDelete();
    delDlg.showModal();
  });
  $('del-no').addEventListener('click', function () { delDlg.close(); });
  delDlg.addEventListener('close', function () { openDelete.focus(); });
  $('del-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (delYes.disabled) return;
    if (!API.hooks.deleteAccount) { delErr.textContent = 'Still loading your account. Try again in a moment.'; return; }
    delYes.disabled = true;
    delYes.textContent = 'Deleting…';
    API.hooks.deleteAccount(delPass.value).then(function () {
      // the hook sends you to the welcome page
    }, function (err) {
      delErr.textContent = err && err.userMessage ? err.userMessage : 'Couldn’t delete your account. Please try again.';
      delYes.textContent = 'Delete account';
      syncDelete();
      if (usesPassword()) delPass.focus();
    });
  });

  /* ---------- Hooks for js/settings-account.js (the part that talks to Firebase) ---------- */
  var arrayFields = { skills: 1, wants: 1, skillLevels: 1, wantLevels: 1 };
  var API = window.StudySwapSettings = {
    savers: {},     // panel -> function(values) returning a Promise
    hooks: {},      // changePassword, resetLink, deleteAccount, usesPassword
    defaults: {},   // panel -> values for "Reset section"
    // Put values into a panel's controls, without marking it saved
    fill: function (k, values) {
      fields(panels[k]).forEach(function (el) {
        if (!(el.name in values)) return;
        var v = values[el.name];
        if (el.type === 'checkbox') el.checked = !!v;
        else if (el.type === 'radio') el.checked = el.value === v;
        else el.value = arrayFields[el.name] ? (v || []).join('|') : (v == null ? '' : v);
      });
      panels[k].dispatchEvent(new Event('restored'));
      updateBar();
    },
    // Treat what's in the panel now as the saved state
    markSaved: function (k) {
      snapshot[k] = initial[k] = readState(panels[k]);
      loaded[k] = true;   // saved values are in, so this section may autosave now
    },
    // Saved values couldn't load: keep autosave off so nothing gets overwritten
    loadFailed: function (k) { loaded[k] = false; setStatus(k, 'Couldn’t load. Reload to edit.', 'error'); },
    // Read a panel's values as a plain object (topic lists become arrays)
    values: function (k) {
      var out = {};
      fields(panels[k]).forEach(function (el) {
        if (el.type === 'checkbox') out[el.name] = el.checked;
        else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
        else out[el.name] = arrayFields[el.name] ? (el.value ? el.value.split('|') : []) : el.value.trim();
      });
      return out;
    },
    isDirty: function (k) { return changed(k); },
    setPhoto: function (photo) { myPhoto = photo || ''; updatePreview(); },
    toast: toast,
    ask: ask                  // confirm pop-up, returns a Promise<boolean>
  };

  /* ---------- Search settings ---------- */
  var q = $('set-q');
  var results = $('set-results');
  var index = [];
  var seen = {};
  var addItem = function (text, panel, el, keywords) {
    text = text.replace(/\s+/g, ' ').trim();
    var key = panel + '|' + text.toLowerCase();
    if (!text || seen[key]) return;
    seen[key] = true;
    index.push({ text: text, panel: panel, el: el, keywords: (keywords || '').toLowerCase() });
  };
  Object.keys(panels).forEach(function (k) {
    addItem(names[k], k, null, '');
    panels[k].querySelectorAll('.set-sec h3, .set-label, .theme-name, .faq summary, .radio-row strong, .urgent h3').forEach(function (el) {
      var sec = el.closest('[data-keywords]');
      var target = el.closest('.set-row, .radio-row, .theme-choice, details') || el.closest('.set-sec, .urgent') || el;
      addItem(el.textContent, k, target, sec ? sec.getAttribute('data-keywords') : '');
    });
  });
  var active = -1;
  var matches = [];
  var mark = function (text, term) {
    var i = text.toLowerCase().indexOf(term);
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + term.length)) + '</mark>' + esc(text.slice(i + term.length));
  };
  var closeResults = function () {
    results.hidden = true;
    q.setAttribute('aria-expanded', 'false');
    q.removeAttribute('aria-activedescendant');
    active = -1;
  };
  var setActive = function (i) {
    var opts = results.querySelectorAll('[role="option"][data-i]');
    if (!opts.length) return;
    active = (i + opts.length) % opts.length;
    opts.forEach(function (o, j) { o.setAttribute('aria-selected', j === active ? 'true' : 'false'); });
    q.setAttribute('aria-activedescendant', opts[active].id);
    opts[active].scrollIntoView({ block: 'nearest' });
  };
  var search = function () {
    var term = q.value.trim().toLowerCase();
    if (!term) { closeResults(); return; }
    matches = index.map(function (it) {
      var t = it.text.toLowerCase();
      var score = t.indexOf(term) === 0 ? 4 : (new RegExp('\\b' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(t) ? 3 : (t.indexOf(term) > -1 ? 2 : (it.keywords.indexOf(term) > -1 ? 1 : 0)));
      return { it: it, score: score };
    }).filter(function (m) { return m.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 7).map(function (m) { return m.it; });
    results.innerHTML = matches.length ? matches.map(function (it, i) {
      return '<li class="set-result" role="option" id="sr-' + i + '" data-i="' + i + '" aria-selected="false">' +
        '<span class="sr-text">' + mark(it.text, term) + '</span><span class="sr-where">' + esc(names[it.panel]) + '</span></li>';
    }).join('') : '<li class="set-result set-result--empty" role="option" aria-disabled="true">No settings match “' + esc(q.value.trim()) + '”</li>';
    results.hidden = false;
    q.setAttribute('aria-expanded', 'true');
    active = -1;
    if (matches.length) setActive(0);
  };
  var pendingFlash = null;
  var flash = function (el) {
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: document.documentElement.classList.contains('rm') ? 'auto' : 'smooth' });
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    setTimeout(function () { el.classList.remove('flash'); }, 1800);
    var focusable = el.matches('input, textarea, button, summary') ? el : el.querySelector('input:not([type="hidden"]), textarea, button, summary');
    if (focusable) focusable.focus({ preventScroll: true });
  };
  var go = function (it) {
    closeResults();
    q.value = '';
    if (current === it.panel) { if (it.el) flash(it.el); else document.getElementById('h-' + it.panel).focus(); return; }
    pendingFlash = it.el;
    location.hash = it.panel;
  };
  q.addEventListener('input', search);
  q.addEventListener('focus', function () { if (q.value.trim()) search(); });
  q.addEventListener('blur', function () { setTimeout(closeResults, 120); });
  q.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (results.hidden) search(); else setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (matches[active]) go(matches[active]); }
    else if (e.key === 'Escape') { e.stopPropagation(); if (q.value) { q.value = ''; closeResults(); } else q.blur(); }
  });
  results.addEventListener('mousedown', function (e) { e.preventDefault(); }); // keep focus in the box
  results.addEventListener('click', function (e) {
    var o = e.target.closest('[data-i]');
    if (o) go(matches[+o.getAttribute('data-i')]);
  });

  /* ---------- Keyboard shortcuts: / search, Esc closes menus (⌘S / Ctrl+S just says it's automatic) ---------- */
  var typing = function (el) { return el && (el.matches('input, textarea, select') || el.isContentEditable); };
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      flushAll();
      toast('Settings save automatically.', 'info');
      return;
    }
    if (e.key === '/' && !typing(document.activeElement) && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      if (mobile.matches && current) location.hash = 'all';
      q.focus();
      return;
    }
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !e.defaultPrevented) {
      if (document.querySelector('[data-menu][aria-expanded="true"]')) closeMenus();
    }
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
    closeMenus();
    updateBar();
    if (pendingFlash && id && panels[id].contains(pendingFlash)) {
      var el = pendingFlash;
      pendingFlash = null;
      setTimeout(function () { flash(el); }, 60);
      return;
    }
    pendingFlash = null;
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
    flushAll();   // anything still being typed saves before you switch
    show(id, { from: current });
  };

  // remember how every panel starts, so we can tell when something changed
  Object.keys(panels).forEach(function (k) { snapshot[k] = initial[k] = readState(panels[k]); });

  show(wanted(), false);
  window.addEventListener('hashchange', route);
  var onBreakpoint = function () { show(wanted(), false); };
  if (mobile.addEventListener) mobile.addEventListener('change', onBreakpoint);
})();
