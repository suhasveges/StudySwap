// Put this on every page that needs an account.
// You only get in if: you're signed in, your email is verified, and you finished
// the sign-up steps (your profile exists). Otherwise you go to the welcome page.
// The page stays hidden (html.auth-pending) until we know.
// Once in, the placeholder names ("You") (header, sidebar, profile cards,
// Settings > Account) become your real name, email, school and level.
// Your display settings (theme, text size...) are saved in your account at
// prefs/{your user id}, so they follow you to any device.
// Any button with data-sign-out signs you out (and resets this device's settings).
// If you haven't accepted the current Terms of Service yet (e.g. your account is
// older than the terms), a popup asks you to accept them before you can continue.
// If an admin suspended your account (suspended/{uid}), a popup says so; the only way out is Sign out.
// Admins (admins/{uid}, added in the Firebase console) get an "Admin" link in the sidebar.
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { auth, db } from './firebase.js';
import { TERMS_VERSION } from './terms.js';
import { paintAvatar, loadPhoto, syncMyReach } from './profile-data.js';
import { gradeLabel } from './grades.js';

const Prefs = window.StudySwapPrefs;   // from js/prefs.js

// Load this account's settings onto this device. If the account has none yet,
// keep what's on this device and save it to the account (first time only).
async function syncPrefs(uid) {
  if (!Prefs) return;
  const ref = doc(db, 'prefs', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const { updatedAt, ...saved } = snap.data();
      Prefs.save(saved, true);
      Prefs.apply(saved);
    } else if (Prefs.hasLocal()) {
      await setDoc(ref, { ...Prefs.read(), updatedAt: serverTimestamp() });
    }
  } catch (e) {
    console.error('Could not load your settings', e);
  }
  // From now on, every Save in Settings also goes to the account.
  document.addEventListener('studyswap:prefs-saved', (e) => {
    // merge: true keeps other things saved here (like tourDone from the welcome tour)
    setDoc(ref, { ...e.detail, updatedAt: serverTimestamp() }, { merge: true })
      .catch((err) => console.error('Could not save your settings to your account', err));
  });
}

const LEVELS = { middle: 'Middle school', high: 'High school', college: 'College' };

function setText(selector, text) {
  document.querySelectorAll(selector).forEach((el) => { el.textContent = text; });
}

function showMe(profile, user) {
  const first = profile.firstName;
  const last = profile.lastName || '';
  const short = last ? `${first} ${last[0].toUpperCase()}.` : first;   // "First L."
  const initials = (first[0] + (last[0] || '')).toUpperCase();
  // "High school, 10th grade" (older accounts without a grade just show the level)
  const level = [LEVELS[profile.level], gradeLabel(profile.level, profile.grade)].filter(Boolean).join(', ');
  const joinedDate = profile.createdAt && profile.createdAt.toDate ? profile.createdAt.toDate() : null;

  setText('.me-name, .user-name, #pc-name, #profile-name, #pv-name, [data-me-name]', short);
  setText('.avatar--me', initials);
  setText('.me-sub, [data-me-sub]', level);
  const hey = document.querySelector('.page h1');
  if (hey && hey.textContent.trim().startsWith('Hey')) hey.textContent = `Hey, ${first}`;

  // Anything marked data-me="..." shows that detail about you
  // (short, first, initials, level, school, levelSchool, email, joined).
  const me = {
    uid: user.uid, name: short, first, last, short, initials, level, levelKey: profile.level,
    grade: profile.grade || '',   // '6'..'12', 'fr', 'so', 'jr', 'sr', 'grad' (see js/grades.js)
    school: profile.school || '',
    // Where to find swaps (Settings > Privacy): 'school' (default) or 'all-schools' ("Anywhere",
    // only if the student turned it on; the old value 'anywhere' counts as 'school')
    reach: profile.reach === 'all-schools' ? 'all-schools' : 'school',
    country: profile.country || '',   // 2-letter code; Anywhere only matches inside your country
    levelSchool: [level, profile.school].filter(Boolean).join(', '),
    email: user.email || '',
    joined: joinedDate ? joinedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : ''
  };
  document.querySelectorAll('[data-me]').forEach((el) => {
    const value = me[el.dataset.me];
    if (value === undefined || value === '') return;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.value = value;
    else el.textContent = value;
  });
  // Let page scripts (like Settings) know who's signed in.
  window.StudySwapMe = me;
  document.dispatchEvent(new CustomEvent('studyswap:me', { detail: me }));
  showRequestCount(me.uid);
  showMyPhoto(me.uid);
  // Keep your profile + swap posts in step with your "Anywhere / Only my school" choice
  syncMyReach(me).catch((err) => console.warn('Couldn’t sync where your swaps show', err));
  watchPhotos();
  // Calls ring on any signed-in page (js/call-ui.js)
  import('./call-ui.js').then((m) => m.initCallUI(me)).catch((err) => console.error('Calls are unavailable', err));
  // Scheduled calls: invites, reminders 5 minutes before, "Call now" (js/schedule-ui.js)
  import('./schedule-ui.js').then((m) => m.initScheduleUI(me)).catch((err) => console.error('Scheduling is unavailable', err));
}

// Other people's photos: any avatar marked data-photo-uid="<their id>" shows their
// photo (if they have one and you're allowed to see it), otherwise their initials.
// Lists are redrawn often, so this watches the page and fills in new avatars as they appear.
function watchPhotos() {
  const fill = async (el) => {
    const uid = el.dataset.photoUid;
    if (!uid) { paintAvatar(el, ''); return; }
    const photo = await loadPhoto(uid);
    if (el.dataset.photoUid === uid) paintAvatar(el, photo);   // still the same person?
  };
  const scan = (root) => {
    if (root.nodeType !== 1) return;
    if (root.hasAttribute('data-photo-uid')) fill(root);
    root.querySelectorAll('[data-photo-uid]').forEach(fill);
  };
  scan(document.body);
  new MutationObserver((changes) => changes.forEach((c) => {
    if (c.type === 'attributes') fill(c.target);
    else c.addedNodes.forEach(scan);
  })).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-photo-uid'] });
}

// Your profile photo (if you uploaded one) in your avatar circles. Settings sends
// "studyswap:photo" when you change it, so it updates right away.
async function showMyPhoto(uid) {
  const paint = (photo) => document.querySelectorAll('.avatar--me').forEach((el) => paintAvatar(el, photo));
  document.addEventListener('studyswap:photo', (e) => paint(e.detail));
  try {
    const snap = await getDoc(doc(db, 'profilePhotos', uid));
    if (snap.exists()) paint(snap.data().photo);
  } catch (err) { /* no photo shown; the initials stay */ }
}

// The number on the Connections menu item: requests waiting for you.
async function showRequestCount(uid) {
  const badges = document.querySelectorAll('[data-conn-badge]');
  if (!badges.length) return;
  try {
    const { loadConnections, loadBlocks } = await import('./social.js');
    const [list, blocks] = await Promise.all([loadConnections(uid), loadBlocks(uid).catch(() => ({ hidden: new Set() }))]);
    const n = list.filter((c) => c.status === 'pending' && c.addressee === uid && !blocks.hidden.has(c.requester)).length;
    badges.forEach((b) => {
      b.hidden = !n;
      b.textContent = n > 9 ? '9+' : n;
      b.setAttribute('aria-label', n + (n === 1 ? ' new request' : ' new requests'));
    });
  } catch (err) { /* the badge is a nice-to-have; skip it if this fails */ }
}

// Popup: "Please accept the Terms of Service". It can't be closed with Escape;
// the only ways out are Accept (saved to your profile) or Sign out.
function askForTerms(uid) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog terms-dialog';
  dlg.setAttribute('aria-labelledby', 'terms-title');
  dlg.setAttribute('aria-describedby', 'terms-body');
  dlg.innerHTML = `
    <form id="terms-form" novalidate>
      <h2 id="terms-title">We have Terms of Service</h2>
      <p id="terms-body">To keep using StudySwap, please read and accept our Terms of Service.</p>
      <label class="check-row" for="terms-ok">
        <input type="checkbox" id="terms-ok" aria-describedby="terms-err">
        <span>I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms of Service<span class="sr-only"> (opens in a new tab)</span></a> and have read the <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy<span class="sr-only"> (opens in a new tab)</span></a></span>
      </label>
      <p class="auth-error" id="terms-err" role="alert"></p>
      <div class="dialog-actions">
        <button type="button" class="btn btn--ghost" data-sign-out>Sign out</button>
        <button type="submit" class="btn btn--primary btn--sm" id="terms-accept">Accept and continue</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  const box = dlg.querySelector('#terms-ok');
  const err = dlg.querySelector('#terms-err');
  const btn = dlg.querySelector('#terms-accept');
  dlg.addEventListener('cancel', (e) => e.preventDefault());   // no closing with Escape
  box.addEventListener('change', () => { if (box.checked) { err.textContent = ''; box.removeAttribute('aria-invalid'); } });
  dlg.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!box.checked) {
      err.textContent = 'Tick the box to agree to the Terms of Service.';
      box.setAttribute('aria-invalid', 'true');
      box.focus();
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'users', uid), { termsVersion: TERMS_VERSION, termsAcceptedAt: serverTimestamp() });
      dlg.close();
      dlg.remove();
    } catch (e2) {
      console.error('Could not save that you accepted the terms', e2);
      err.textContent = 'We couldn’t save that. Check your internet connection and try again.';
      btn.disabled = false;
      btn.textContent = 'Accept and continue';
    }
  });
  dlg.showModal();
}

// Popup: "Your account is suspended". Can't be closed; the only button is Sign out.
function showSuspended() {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog';
  dlg.setAttribute('aria-labelledby', 'susp-title');
  dlg.setAttribute('aria-describedby', 'susp-body');
  dlg.innerHTML = `
    <form method="dialog" novalidate>
      <h2 id="susp-title">Your account is suspended</h2>
      <p id="susp-body">A StudySwap admin suspended this account after a report. While it’s suspended you can’t post, connect, message, or call. If you think this is a mistake, email the StudySwap team (addresses in the <a href="privacy.html">Privacy Policy</a>).</p>
      <div class="dialog-actions">
        <button type="button" class="btn btn--primary btn--sm" data-sign-out>Sign out</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  dlg.addEventListener('cancel', (e) => e.preventDefault());   // no closing with Escape
  dlg.showModal();
}

// Admins only: add an "Admin" link to the sidebar (or show the hidden one on admin.html).
async function showAdminLink(uid) {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return;
    const nav = document.querySelector('.sidebar .nav');
    if (!nav) return;
    // admin.html has the link in its HTML (hidden until we know you're an admin)
    const existing = nav.querySelector('a[href="admin.html"]');
    if (existing) { existing.hidden = false; return; }
    const a = document.createElement('a');
    a.className = 'nav-link';
    a.href = 'admin.html';
    a.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg><span class="nav-label">Admin</span>';
    nav.appendChild(a);
  } catch (err) { /* not an admin, or offline: no link */ }
}

onAuthStateChanged(auth, async (user) => {
  if (!user || !user.emailVerified) {
    location.replace('welcome.html');
    return;
  }
  // The Security Rules only let verified emails post, connect and chat. A login made before the
  // email was verified still carries the old "not verified" pass, so get a fresh one once.
  try {
    const t = await user.getIdTokenResult();
    if (!t.claims.email_verified) await user.getIdToken(true);
  } catch (e) { /* offline: the rules will say no, and the page shows its usual error */ }
  let snap;
  try {
    snap = await getDoc(doc(db, 'users', user.uid));
  } catch (e) {
    // Couldn't reach the database (offline?). Let them in; names stay as sample text.
    console.error('Could not load your profile', e);
    document.documentElement.classList.remove('auth-pending');
    return;
  }
  if (!snap.exists()) {
    // Signed in (e.g. with Google) but never finished the sign-up steps.
    location.replace('welcome.html');
    return;
  }
  // Suspended? Show that and stop (nothing else on the page starts).
  const suspended = await getDoc(doc(db, 'suspended', user.uid)).then((d) => d.exists()).catch(() => false);
  if (suspended) {
    await syncPrefs(user.uid);
    document.documentElement.classList.remove('auth-pending');
    showSuspended();
    return;
  }
  showMe(snap.data(), user);
  showAdminLink(user.uid);
  await syncPrefs(user.uid);
  document.documentElement.classList.remove('auth-pending');
  if (snap.data().termsVersion !== TERMS_VERSION) askForTerms(user.uid);
});

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-sign-out]');
  if (!btn) return;
  btn.disabled = true;
  await signOut(auth);
  if (Prefs) Prefs.clear();
  location.replace('welcome.html');
});
