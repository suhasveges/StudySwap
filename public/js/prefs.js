/* =========================================================
   StudySwap display preferences (Appearance + Accessibility).
   These are the only settings that really work right now.
   They are saved to the signed-in person's account (Firestore,
   see js/auth-guard.js) and kept on this device (localStorage)
   so pages draw in the right theme straight away. Loaded in <head> on every page so the theme
   and text size are applied before the page draws (no flash).
   ========================================================= */
(function () {
  var KEY = 'studyswap-prefs';
  var root = document.documentElement;
  var defaults = {
    theme: 'system',   // 'system' | 'light' | 'dark'
    text: 'default',   // 'default' | 'large' | 'larger'
    effects: true,     // 3D tilt, drifting doodles, cycling examples
    motion: false,     // true = always reduce motion
    contrast: false,   // higher contrast text and borders
    focus: false,      // thicker keyboard focus outlines
    links: false       // always underline links
  };

  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  function copy(obj) {
    var out = {};
    for (var k in defaults) out[k] = (obj && k in obj) ? obj[k] : defaults[k];
    return out;
  }

  function read() {
    try { return copy(JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return copy(null); } // private window or storage blocked
  }

  // fromAccount = true when we're just copying what the account already has
  // (so we don't send it straight back).
  function save(prefs, fromAccount) {
    var ok = true;
    try { localStorage.setItem(KEY, JSON.stringify(copy(prefs))); }
    catch (e) { ok = false; }
    if (!fromAccount) {
      document.dispatchEvent(new CustomEvent('studyswap:prefs-saved', { detail: copy(prefs) }));
    }
    return ok;
  }

  // On sign out: forget this person's settings on this device.
  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    apply(copy(null));
  }

  function hasLocal() {
    try { return localStorage.getItem(KEY) !== null; } catch (e) { return false; }
  }

  function apply(prefs) {
    var p = copy(prefs);
    var dark = p.theme === 'dark' || (p.theme === 'system' && darkQuery.matches);
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    root.setAttribute('data-text', p.text);
    root.classList.toggle('rm', p.motion || motionQuery.matches);
    root.classList.toggle('no-fx', !p.effects);
    root.classList.toggle('hc', p.contrast);
    root.classList.toggle('strong-focus', p.focus);
    root.classList.toggle('ul-links', p.links);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0E1730' : '#EDF2FA');
  }

  // If "Match my device" is picked, follow the device when it changes
  var refresh = function () { apply(read()); };
  if (darkQuery.addEventListener) {
    darkQuery.addEventListener('change', refresh);
    motionQuery.addEventListener('change', refresh);
  }
  // Keep other open tabs in sync after saving
  window.addEventListener('storage', function (e) { if (e.key === KEY) refresh(); });

  root.classList.add('js');
  apply(read());

  window.StudySwapPrefs = { defaults: copy(null), read: read, save: save, apply: apply, clear: clear, hasLocal: hasLocal };
})();
