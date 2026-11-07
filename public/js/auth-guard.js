// Put this on every page that needs an account.
// You only get in if: you're signed in, your email is verified, and you finished
// the sign-up steps (your profile exists). Otherwise you go to the welcome page.
// The page stays hidden (html.auth-pending) until we know.
// Once in, the sample "Alex M." in the header and sidebar becomes your real name.
// Your display settings (theme, text size...) are saved in your account at
// prefs/{your user id}, so they follow you to any device.
// Any button with data-sign-out signs you out (and resets this device's settings).
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { auth, db } from './firebase.js';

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
    setDoc(ref, { ...e.detail, updatedAt: serverTimestamp() })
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
  const short = last ? `${first} ${last[0].toUpperCase()}.` : first;   // "Sam K."
  const initials = (first[0] + (last[0] || '')).toUpperCase();
  const level = LEVELS[profile.level] || '';
  const joinedDate = profile.createdAt && profile.createdAt.toDate ? profile.createdAt.toDate() : null;

  setText('.me-name, .user-name, #pc-name, #profile-name, #pv-name', short);
  setText('.avatar--me', initials);
  setText('.me-sub', level);
  const hey = document.querySelector('.page h1');
  if (hey && hey.textContent.trim().startsWith('Hey,')) hey.textContent = `Hey, ${first}`;

  // Anything marked data-me="..." shows that detail about you
  // (short, first, initials, level, school, levelSchool, email, joined).
  const me = {
    uid: user.uid, first, last, short, initials, level,
    school: profile.school || '',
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
  showMe(snap.data(), user);
  await syncPrefs(user.uid);
  document.documentElement.classList.remove('auth-pending');
});

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-sign-out]');
  if (!btn) return;
  btn.disabled = true;
  await signOut(auth);
  if (Prefs) Prefs.clear();
  location.replace('welcome.html');
});
