// Put this on every page that needs an account.
// You only get in if: you're signed in, your email is verified, and you finished
// the sign-up steps (your profile exists). Otherwise you go to the welcome page.
// The page stays hidden (html.auth-pending) until we know.
// Once in, the sample "Alex M." placeholders (header, sidebar, profile cards,
// Settings > Account) become your real name, email, school and level.
// Your display settings (theme, text size...) are saved in your account at
// prefs/{your user id}, and everything else from Settings (name, bio, topics,
// privacy, notifications) at settings/{your user id}, so they follow you to any device.
// Settings saves automatically (js/settings.js uses window.StudySwapAccount).
// Any button with data-sign-out signs you out (and resets this device's settings).
// If you haven't accepted the current Terms of Service yet (e.g. your account is
// older than the terms), a popup asks you to accept them before you can continue.
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { auth, db } from './firebase.js';
import { TERMS_VERSION } from './terms.js';

const Prefs = window.StudySwapPrefs;   // from js/prefs.js

// Load this account's display settings onto this device. If the account has none yet,
// keep what's on this device and save it to the account (first time only).
async function syncPrefs(uid) {
  if (!Prefs) return;
  const ref = doc(db, 'prefs', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const { updatedAt, ...saved } = snap.data();
      Prefs.save(saved);
      Prefs.apply(saved);
    } else if (Prefs.hasLocal()) {
      await setDoc(ref, { ...Prefs.read(), updatedAt: serverTimestamp() });
    }
  } catch (e) {
    console.error('Could not load your settings', e);
  }
}

// Everything else from Settings (name classmates see, bio, topics, privacy,
// notifications) lives at settings/{your user id}. Returns {} if nothing saved yet.
async function loadSettings(uid) {
  try {
    const snap = await getDoc(doc(db, 'settings', uid));
    if (!snap.exists()) return {};
    const { updatedAt, ...saved } = snap.data();
    return saved;
  } catch (e) {
    console.error('Could not load your saved settings', e);
    return null;   // null = couldn't reach the database (different from "nothing saved")
  }
}

// Used by js/settings.js to save automatically. Each returns a promise
// that finishes when the account has the change (or fails if it couldn't).
function shareSaving(uid) {
  window.StudySwapAccount = {
    savePrefs: (prefs) => setDoc(doc(db, 'prefs', uid), { ...prefs, updatedAt: serverTimestamp() }),
    saveSettings: (data) => setDoc(doc(db, 'settings', uid), { ...data, updatedAt: serverTimestamp() })
  };
}

const LEVELS = { middle: 'Middle school', high: 'High school', college: 'College' };

function setText(selector, text) {
  document.querySelectorAll(selector).forEach((el) => { el.textContent = text; });
}

function showMe(profile, user, settings) {
  const first = profile.firstName;
  const last = profile.lastName || '';
  const fromProfile = last ? `${first} ${last[0].toUpperCase()}.` : first;   // "Sam K."
  // The "Name classmates see" from Settings wins, if they set one.
  const short = (settings && settings.displayName) || fromProfile;
  const words = short.split(/\s+/).filter(Boolean);
  const initials = words.map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  const level = LEVELS[profile.level] || '';
  setText('.me-name, .user-name, #pc-name, #profile-name, #pv-name, [data-me-name]', short);
  setText('.avatar--me', initials);
  setText('.me-sub, [data-me-sub]', level);
  const hey = document.querySelector('.page h1');
  if (hey && hey.textContent.trim().startsWith('Hey,')) hey.textContent = `Hey, ${first}`;

  // Settings > Account (only on the Settings page)
  setText('#a-email', user.email || '');
  setText('#a-school', profile.school || '');
  setText('#a-level', level);
  setText('#pv-meta', [level, profile.school].filter(Boolean).join(', '));
  const joined = profile.createdAt && profile.createdAt.toDate ? profile.createdAt.toDate() : null;
  setText('#a-joined', joined ? joined.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '');
  // Tell settings.js so it can fill in the form with what's saved in the account.
  document.dispatchEvent(new CustomEvent('studyswap:me', { detail: { name: short, settings } }));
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

onAuthStateChanged(auth, async (user) => {
  if (!user || !user.emailVerified) {
    location.replace('welcome.html');
    return;
  }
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
  shareSaving(user.uid);
  const [settings] = await Promise.all([loadSettings(user.uid), syncPrefs(user.uid)]);
  showMe(snap.data(), user, settings);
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
