// Settings <-> your account (Firebase). The page itself (forms, save bar, dialogs)
// is js/settings.js; this file loads your saved choices into it and saves them back.
import { textProblem, nameProblem } from './text-safety.js';
import {
  EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup,
  updatePassword, sendPasswordResetEmail, deleteUser
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { auth } from './firebase.js';
import { DEFAULTS, loadMine, saveProfile, saveName, saveGrade, deleteMyData, savePhotoVis, saveReach } from './profile-data.js';
import { GRADES, gradeLabel } from './grades.js';
import { initPhoto } from './photo-editor.js';
import { deleteMyRequests } from './requests.js';
import { deleteMySocial } from './social.js';
import { deleteMySessions } from './sessions.js';
import { deleteMySchedule } from './schedule.js';

const S = window.StudySwapSettings;
let me = null;
let profileExists = false;

// An error with a message that's safe to show the person
function friendly(message, field) {
  const e = new Error(message);
  e.userMessage = message;
  if (field) e.field = field;
  return e;
}
function authMessage(err) {
  return {
    'auth/wrong-password': 'That password isn’t right.',
    'auth/invalid-credential': 'That password isn’t right.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': 'No internet connection. Check it and try again.',
    'auth/popup-closed-by-user': 'The Google window closed before you confirmed.',
    'auth/user-mismatch': 'Pick the same Google account you’re signed in with.',
    'auth/requires-recent-login': 'For your safety, sign out and sign back in, then try again.'
  }[err.code] || 'Something went wrong. Please try again.';
}
const usesPassword = () => !!auth.currentUser && auth.currentUser.providerData.some((p) => p.providerId === 'password');

async function confirmItsYou(password) {
  const user = auth.currentUser;
  if (usesPassword()) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  else await reauthenticateWithPopup(user, new GoogleAuthProvider());
}

// What each section saves. Sections that weren't changed are already "saved",
// so reading them from the page gives their saved values.
function profileValues() { return { ...S.values('profile'), ...S.values('privacy') }; }

// Your bio can be read by other students, so contact info and rude words stay out (js/text-safety.js)
function checkBio() {
  const problem = textProblem(S.values('profile').bio || '');
  if (problem) throw friendly('Your bio wasn’t saved. ' + problem);
}
S.savers.profile = async () => { checkBio(); await saveProfile(me, profileValues()); profileExists = true; };
S.savers.privacy = async () => {
  checkBio();
  // "Where to find swaps" first: it updates your private record, then saveProfile copies it
  const reach = S.values('privacy').reach === 'anywhere' ? 'all-schools' : 'school';   // the form says 'anywhere'; the saved value is 'all-schools'
  if (reach !== me.reach) await saveReach(me, reach);
  await saveProfile(me, profileValues());
  profileExists = true;
  await savePhotoVis(me, S.values('privacy').photoVis);
};
S.savers.account = async (v) => {
  const bad = nameProblem(v.firstName) || nameProblem(v.lastName);
  if (bad) throw friendly(bad);
  try {
    await saveName(me.uid, v.firstName, v.lastName, profileExists);
  } catch (err) {
    console.error(err);
    throw friendly('Couldn’t save your name. Check your internet connection and try again.');
  }
  me.first = v.firstName;
  me.last = v.lastName;
  // Show the new name around the page right away
  const short = v.firstName + ' ' + v.lastName.charAt(0).toUpperCase() + '.';
  document.querySelectorAll('.me-name, .user-name, #pv-name').forEach((el) => { el.textContent = short; });
  document.querySelectorAll('.avatar--me').forEach((el) => { el.textContent = (v.firstName.charAt(0) + v.lastName.charAt(0)).toUpperCase(); });
};

// ---------- Grade (saves right away when you pick one) ----------
const LEVEL_NAMES = { middle: 'Middle school', high: 'High school', college: 'College' };
function setUpGrade() {
  const select = document.getElementById('a-grade');
  const err = document.getElementById('a-grade-err');
  const options = GRADES[me.levelKey] || [];
  document.getElementById('a-grade-label').textContent = me.levelKey === 'college' ? 'Year in college' : 'Grade';
  select.length = 0;
  if (!me.grade) select.add(new Option('Choose one', '', true, true));
  for (const [code, label] of options) select.add(new Option(label, code));
  if (me.grade) select.value = me.grade;
  select.disabled = !options.length;
  select.addEventListener('change', async () => {
    const grade = select.value;
    if (!grade || grade === me.grade) return;
    select.disabled = true;
    err.textContent = '';
    try {
      await saveGrade(me.uid, grade, profileExists);
    } catch (e) {
      console.error(e);
      select.value = me.grade || '';
      err.textContent = 'Couldn’t save your grade. Check your internet connection and try again.';
      select.disabled = false;
      return;
    }
    me.grade = grade;
    if (window.StudySwapMe) window.StudySwapMe.grade = grade;   // so later profile saves keep it
    const first = select.querySelector('option[value=""]');
    if (first) first.remove();
    // Show "High school, 11th grade" around the page right away
    const level = [LEVEL_NAMES[me.levelKey], gradeLabel(me.levelKey, grade)].filter(Boolean).join(', ');
    document.querySelectorAll('.me-sub, [data-me-sub], [data-me="level"]').forEach((el) => { el.textContent = level; });
    document.querySelectorAll('[data-me="levelSchool"]').forEach((el) => { el.textContent = [level, me.school].filter(Boolean).join(', '); });
    select.disabled = false;
    S.toast('Grade saved.', 'success');
  });
}

S.hooks.usesPassword = usesPassword;
S.hooks.changePassword = async (current, next) => {
  if (!usesPassword()) throw friendly('You sign in with Google, so there’s no StudySwap password to change.');
  try {
    await confirmItsYou(current);
  } catch (err) {
    throw friendly(authMessage(err), ['auth/wrong-password', 'auth/invalid-credential'].includes(err.code) ? 'current' : null);
  }
  try {
    await updatePassword(auth.currentUser, next);
  } catch (err) {
    if (err.code === 'auth/weak-password' || err.code === 'auth/password-does-not-meet-requirements') {
      throw friendly('That password is too weak. Try a longer one with letters and numbers.', 'new');
    }
    throw friendly(authMessage(err));
  }
};
S.hooks.resetLink = async () => {
  const email = auth.currentUser && auth.currentUser.email;
  if (!email) throw friendly('We couldn’t find your email.');
  try { await sendPasswordResetEmail(auth, email); } catch (err) { throw friendly(authMessage(err)); }
  return email;
};
S.hooks.deleteAccount = async (password) => {
  try {
    await confirmItsYou(password);
  } catch (err) {
    throw friendly(authMessage(err));
  }
  try {
    await deleteMySocial(me.uid);
    await deleteMyRequests(me.uid, me.school);
    await deleteMySessions(me.uid);
    await deleteMySchedule(me.uid);
    await deleteMyData(me.uid);
    await deleteUser(auth.currentUser);
  } catch (err) {
    console.error(err);
    throw friendly('Couldn’t finish deleting your account. Please try again.');
  }
  if (window.StudySwapPrefs) window.StudySwapPrefs.clear();
  location.replace('welcome.html');
};

// "Reset section" puts these back (and saves)
// (Topics aren't reset here: they're edited on Home now.)
S.defaults.profile = { avatarColor: DEFAULTS.avatarColor, cover: DEFAULTS.cover, bio: '' };
S.defaults.privacy = { reach: 'school', profileVis: 'class', wantsVis: 'class', photoVis: DEFAULTS.photoVis, suggest: true };

async function start(detail) {
  if (me) return;
  me = { ...detail };
  document.getElementById('pw-google').hidden = usesPassword();
  document.getElementById('pw-toggle').hidden = !usesPassword();
  let data;
  try {
    data = await loadMine(me.uid);
  } catch (err) {
    console.error('Could not load your settings', err);
    S.toast('Couldn’t load your saved settings. Check your internet connection and reload.', 'error');
    ['profile', 'privacy'].forEach((k) => S.loadFailed(k));   // nothing autosaves over your account
    return;
  }
  profileExists = data.exists;
  setUpGrade();
  data.reach = me.reach === 'all-schools' ? 'anywhere' : 'school';   // saved in your private record (users/{uid})
  for (const k of ['profile', 'privacy']) {
    if (S.isDirty(k)) continue; // don't overwrite something the person already started editing
    S.fill(k, data);
    S.markSaved(k);
  }
  initPhoto(me, data.photo);   // turns on Upload photo / Adjust / Remove
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
