// Welcome page: choose Sign up / Sign in, sign in (Google or email + password),
// the 4-step sign-up, and "check your email".
//
// Two ways through the sign-up steps:
//   - New account: type name, email, password, then the other steps. We create the
//     login at the very end.
//   - "Finishing": you already have a login (e.g. you used Google for the first time)
//     but no StudySwap profile yet. Email/password are hidden; you still do
//     birthdate (13+), level + grade and school before you can get in.
import { nameProblem } from './text-safety.js';
import {
  createUserWithEmailAndPassword, sendEmailVerification, updateProfile, signOut, deleteUser,
  signInWithEmailAndPassword, sendPasswordResetEmail,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { auth, db } from './firebase.js';
import { TERMS_VERSION } from './terms.js';
import { GRADES } from './grades.js';
import { matchSchool, schoolKey, listKeys } from './school-match.js';

const $ = (id) => document.getElementById(id);
const TOTAL_STEPS = 4;
let step = 1;
let busy = false;
let finishing = false;   // true = login already exists, we only need the profile

/* ---------- Views (choose / signin / signup / verify) ---------- */
function showView(name) {
  document.querySelectorAll('.auth-view').forEach((v) => { v.hidden = v.dataset.view !== name; });
  const title = document.querySelector(`.auth-view[data-view="${name}"] .auth-title`);
  if (title) title.focus();
}
function say(id, text) { $(id).textContent = text || ''; }

function startNewSignup() {
  finishing = false;
  document.querySelectorAll('[data-new-only]').forEach((el) => { el.hidden = false; });
  $('google-signup').hidden = false;
  $('step1-title').textContent = 'Create your account';
  $('step1-sub').hidden = true;
  say('google-signup-err');
  showView('signup');
  showStep(1);
}

// Signed in, but no StudySwap profile yet: do the remaining sign-up steps.
function startFinishing(user) {
  finishing = true;
  document.querySelectorAll('[data-new-only]').forEach((el) => { el.hidden = true; });
  $('google-signup').hidden = true;
  $('step1-title').textContent = 'Finish setting up your account';
  $('step1-sub').textContent = `Signed in as ${user.email}. A few more questions before you can start.`;
  $('step1-sub').hidden = false;
  const parts = (user.displayName || '').trim().split(/\s+/);
  if (!$('first-name').value && parts[0]) $('first-name').value = parts[0];
  if (!$('last-name').value && parts.length > 1) $('last-name').value = parts.slice(1).join(' ');
  showView('signup');
  showStep(1);
}

// Leave a half-finished account: remove the login so nothing about them is kept.
async function abandonAccount() {
  const user = auth.currentUser;
  finishing = false;
  if (!user) return;
  try { await deleteUser(user); } catch (e) { await signOut(auth); }
}

function backToChoose(note) {
  $('signup-form').reset();
  fillGrades();   // no level after a reset, so hide the grade box again
  say('choose-note', note);
  showView('choose');
}

$('go-signup').addEventListener('click', startNewSignup);
$('signin-to-signup').addEventListener('click', startNewSignup);
$('go-signin').addEventListener('click', () => {
  say('signin-err'); say('signin-note');
  showView('signin');
});
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => showView('choose')));

/* ---------- After any sign-in: where do they go? ---------- */
async function routeSignedIn(user) {
  let snap;
  try {
    snap = await getDoc(doc(db, 'users', user.uid));
  } catch (err) {
    console.error(err);
    await signOut(auth);
    backToChoose('We couldn’t load your account. Check your internet connection and try again.');
    return;
  }
  if (!snap.exists()) { startFinishing(user); return; }
  if (!user.emailVerified) { showVerify(user); return; }
  location.replace('index.html');
}

/* ---------- Google ---------- */
async function continueWithGoogle(btn) {
  if (busy) return;
  const errId = btn.closest('[data-view="signin"]') ? 'signin-err' : 'google-signup-err';
  say(errId);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });   // always show the account picker
  busy = true;
  btn.disabled = true;
  try {
    const cred = await signInWithPopup(auth, provider);
    await routeSignedIn(cred.user);
  } catch (err) {
    if (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment') {
      // Popups blocked (common on phones): go to Google's page instead and come back.
      await signInWithRedirect(auth, provider);
      return;
    }
    console.error(err);
    say(errId, {
      'auth/popup-closed-by-user': 'Google sign-in was closed before it finished. Try again when you’re ready.',
      'auth/cancelled-popup-request': '',
      'auth/network-request-failed': 'No internet connection. Check it and try again.',
      'auth/operation-not-allowed': 'Google sign-in isn’t turned on in Firebase yet.',
      'auth/unauthorized-domain': 'Google sign-in isn’t allowed on this web address yet.',
      'auth/user-disabled': 'This account has been turned off. Contact the StudySwap team.'
    }[err.code] ?? 'Google sign-in didn’t work. Please try again.');
  } finally {
    busy = false;
    btn.disabled = false;
  }
}
document.querySelectorAll('[data-google]').forEach((b) => b.addEventListener('click', () => continueWithGoogle(b)));

/* ---------- Email + password sign in ---------- */
$('signin-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  say('signin-err'); say('signin-note');
  const email = $('si-email').value.trim();
  const ok = [
    setError('si-email', EMAIL_RE.test(email) ? '' : 'Enter a valid email address.'),
    setError('si-password', $('si-password').value ? '' : 'Enter your password.')
  ].every(Boolean);
  if (!ok) { document.querySelector('#signin-form [aria-invalid="true"]').focus(); return; }

  busy = true;
  const btn = $('signin-btn');
  btn.disabled = true;
  btn.textContent = 'Signing in…';
  try {
    const cred = await signInWithEmailAndPassword(auth, email, $('si-password').value);
    $('si-password').value = '';
    await routeSignedIn(cred.user);
  } catch (err) {
    console.error(err);
    say('signin-err', {
      'auth/invalid-credential': 'That email and password don’t match. Check them and try again. (If you signed up with Google, use “Continue with Google”.)',
      'auth/wrong-password': 'That email and password don’t match. Check them and try again.',
      'auth/user-not-found': 'That email and password don’t match. Check them and try again.',
      'auth/too-many-requests': 'Too many tries. Wait a few minutes, or reset your password.',
      'auth/network-request-failed': 'No internet connection. Check it and try again.',
      'auth/user-disabled': 'This account has been turned off. Contact the StudySwap team.'
    }[err.code] || 'Sign-in didn’t work. Please try again.');
  } finally {
    busy = false;
    btn.disabled = false;
    btn.textContent = 'Sign in';
  }
});

$('forgot-btn').addEventListener('click', async () => {
  say('signin-err'); say('signin-note');
  const email = $('si-email').value.trim();
  if (!setError('si-email', EMAIL_RE.test(email) ? '' : 'Type your email above first, then press “Forgot password?”.')) {
    $('si-email').focus();
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    say('signin-note', 'If there’s a StudySwap account for that email, we sent a link to reset your password. Check your inbox (and spam).');
  } catch (err) {
    console.error(err);
    say('signin-err', err.code === 'auth/too-many-requests'
      ? 'You’ve asked for a lot of emails. Wait a few minutes and try again.'
      : 'We couldn’t send the reset email. Please try again.');
  }
});

/* ---------- Errors ---------- */
function setError(inputId, message) {
  const input = $(inputId);
  const err = $(inputId + '-err');
  err.textContent = message || '';
  if (message) {
    input.setAttribute('aria-invalid', 'true');
    const describedBy = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    if (!describedBy.includes(err.id)) input.setAttribute('aria-describedby', [...describedBy, err.id].join(' '));
  } else {
    input.removeAttribute('aria-invalid');
  }
  return !message;
}
// Clear a field's error as soon as the person changes it.
document.querySelectorAll('.auth-input').forEach((input) => {
  const clear = () => { if (input.getAttribute('aria-invalid')) setError(input.id, ''); };
  input.addEventListener('input', clear);
  input.addEventListener('change', clear);
});
$('terms').addEventListener('change', () => { if ($('terms').checked) setError('terms', ''); });

/* ---------- Age (13+, no maximum) ---------- */
function todayLocal() {
  const d = new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
}
function isoToday() {
  const t = todayLocal();
  return `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`;
}
// Same logic as isAtLeast13() in firestore.rules: has the 13th birthday happened yet?
function isAtLeast13(iso) { return ageAtLeast(iso, 13); }
function ageAtLeast(iso, years) {
  const [by, bm, bd] = iso.split('-').map(Number);
  const t = todayLocal();
  const y = by + years;
  return y < t.y || (y === t.y && (bm < t.m || (bm === t.m && bd <= t.d)));
}
// Your age has to fit your level (the Security Rules check this too), because students
// are matched with other schools by level. '' = fits, otherwise the message to show.
function levelAgeProblem(level, iso) {
  if (!level || !iso) return '';
  if (level === 'middle' && ageAtLeast(iso, 16)) return 'Middle school accounts are for ages 13 to 15. Check your birthdate or pick another level.';
  if (level === 'high' && ageAtLeast(iso, 20)) return 'High school accounts are for ages 13 to 19. Check your birthdate or pick another level.';
  if (level === 'college' && !ageAtLeast(iso, 16)) return 'College accounts are for ages 16 and up. Check your birthdate or pick another level.';
  return '';
}
$('birthdate').max = isoToday();

/* ---------- Grade (step 3, required) ---------- */
// Picking a level shows a second dropdown with the grades for that level (js/grades.js).
function fillGrades() {
  const level = $('level').value;
  const select = $('grade');
  const keep = select.value;
  select.length = 1;   // keep only "Choose one"
  for (const [code, label] of GRADES[level] || []) select.add(new Option(label, code));
  // Keep the old pick if it still fits (e.g. going Back and Next), otherwise start over.
  select.value = (GRADES[level] || []).some(([c]) => c === keep) ? keep : '';
  $('grade-label').textContent = level === 'college' ? 'Year in college' : 'Grade';
  $('grade-field').hidden = !level;
  setError('grade', '');
}
function gradeFits() { return (GRADES[$('level').value] || []).some(([c]) => c === $('grade').value); }
$('level').addEventListener('change', fillGrades);

/* ---------- School picker ---------- */
// College: must pick a university from the list (free list, about 10,000 worldwide).
// Middle/high school: pick your state, then we suggest names from data/schools/XX.json (public
// schools in that state, built by scripts/build-schools.py), but they can type their own. school-match.js makes sure the same
// school always gets the same name: "plano west hs" -> Plano West Senior High School.
let universities = null;   // { "US": ["...", ...], ... } loaded the first time we need it
const k12Schools = new Map();   // state -> [names], loaded when that state is picked
let schoolOptions = [];    // options for the chosen level (+ state)
let schoolPicked = '';     // the exact name chosen from the dropdown ('' = none)
let activeIndex = -1;
let pickerKey = '';        // level + state the picker was set up for
let schoolKept = '';       // typed name they chose to keep after "Did you mean ...?"

async function loadJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load ' + url);
  return res.json();
}

function isCollege() { return $('level').value === 'college'; }

// 50 states + DC (same list as scripts/build-schools.py). Names come from this list, not the browser.
const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'
};
for (const [code, name] of Object.entries(STATES)) $('state').add(new Option(name, code));
$('state').addEventListener('change', () => { setError('state', ''); setUpSchoolStep(); });
const schoolState = () => (isCollege() ? '' : $('state').value);

async function setUpSchoolStep() {
  const country = $('country').value;
  const level = $('level').value;
  const key = level + '|' + schoolState();
  const countryName = 'the United States';
  $('state-field').hidden = isCollege();

  $('school-title').textContent = isCollege() ? 'Which college or university do you go to?' : 'Which school do you go to?';
  $('school-label').textContent = isCollege() ? 'College or university' : 'School name';

  if (key !== pickerKey) {
    pickerKey = key;
    $('school').value = '';
    schoolPicked = '';
    schoolKept = '';
    clearSchoolFix();
    setError('school', '');
  }

  schoolOptions = [];
  $('school-hint').textContent = 'Loading schools…';
  try {
    if (isCollege()) {
      universities = universities || await loadJson('data/universities.json');
      schoolOptions = universities[country] || [];
    } else if (schoolState()) {
      const st = schoolState();
      if (!k12Schools.has(st)) k12Schools.set(st, await loadJson(`data/schools/${st}.json`));
      schoolOptions = k12Schools.get(st);
    }
  } catch (e) {
    $('school-hint').textContent = '';
    setError('school', 'We couldn’t load the school list. Check your internet connection and go back, then try again.');
    return;
  }

  if (isCollege()) {
    $('school-hint').textContent = schoolOptions.length
      ? `Start typing, then pick your college from the list (${schoolOptions.length.toLocaleString()} in ${countryName}).`
      : `We don’t have any colleges listed for ${countryName} yet, so you can’t finish signing up right now.`;
  } else {
    $('school-hint').textContent = !schoolState() ? 'Choose your state first, so we can suggest your school.'
      : schoolOptions.length ? 'Start typing to see suggestions, or type your school’s full name.'
      : 'Type your school’s full name.';
  }
}

const MAX_SHOWN = 50;
function renderOptions() {
  const list = $('school-list');
  const input = $('school');
  const q = input.value.trim().toLowerCase();
  const qKey = schoolKey(q);   // "plano west hs" also finds "Plano West Senior High School"
  list.innerHTML = '';
  activeIndex = -1;
  input.removeAttribute('aria-activedescendant');

  if (!q || !schoolOptions.length) { closeList(); return; }

  const starts = [];
  const contains = [];
  const keys = listKeys(schoolOptions);
  for (let i = 0; i < schoolOptions.length; i++) {
    const name = schoolOptions[i];
    const n = name.toLowerCase();
    if (n.startsWith(q)) starts.push(name);
    else if (n.includes(q) || (qKey.length >= 3 && keys[i].includes(qKey))) contains.push(name);
    if (starts.length >= MAX_SHOWN) break;
  }
  const matches = starts.concat(contains).slice(0, MAX_SHOWN);

  if (!matches.length) {
    // Middle/high school: no suggestion is fine, they can keep typing their own.
    if (!isCollege()) { closeList(); return; }
    const li = document.createElement('li');
    li.className = 'combo-empty';
    li.textContent = 'No matches. Try a different spelling.';
    list.appendChild(li);
  } else {
    matches.forEach((name, i) => {
      const li = document.createElement('li');
      li.className = 'combo-option';
      li.id = 'school-opt-' + i;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(name === schoolPicked));
      li.textContent = name;
      // mousedown (not click) so the input doesn't lose focus first
      li.addEventListener('mousedown', (e) => { e.preventDefault(); pickSchool(name); });
      list.appendChild(li);
    });
  }
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}
function closeList() {
  $('school-list').hidden = true;
  $('school').setAttribute('aria-expanded', 'false');
  $('school').removeAttribute('aria-activedescendant');
  activeIndex = -1;
}
function pickSchool(name) {
  schoolPicked = name;
  $('school').value = name;
  clearSchoolFix();
  setError('school', '');
  closeList();
}

/* ---------- Same school, same name (middle/high school) ---------- */
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function clearSchoolFix() {
  const fix = $('school-fix');
  fix.hidden = true;
  fix.innerHTML = '';
  fix.classList.remove('topic-fix--ask');
}
function schoolNote(text) {
  clearSchoolFix();
  $('school-fix').textContent = text;
  $('school-fix').hidden = false;
}
// "Did you mean Plano West Senior High School?" with a button per option, plus "Keep ..."
function askSchool(res) {
  const fix = $('school-fix');
  clearSchoolFix();
  fix.classList.add('topic-fix--ask');
  fix.innerHTML = `<span>Did you mean</span> ${res.options.map((o, i) => `${i ? '<span>or</span> ' : ''}<button type="button" class="topic-fix-opt" data-opt="${esc(o)}">${esc(o)}</button>`).join(' ')}<span>?</span>
    <button type="button" class="topic-fix-keep" data-keep>No, keep “${esc(res.value)}”</button>`;
  fix.hidden = false;
}
$('school-fix').addEventListener('click', (e) => {
  const opt = e.target.closest('[data-opt]');
  if (opt) { pickSchool(opt.dataset.opt); $('school').focus(); return; }
  if (e.target.closest('[data-keep]')) {
    schoolKept = typedSchool();
    setError('school', '');
    schoolNote(`OK. We’ll save it as “${matchSchool(schoolKept, schoolOptions, schoolState()).value}”.`);
    $('school').focus();
  }
});
const typedSchool = () => $('school').value.trim().replace(/\s+/g, ' ');
// When they leave the box: fix the name right away, so they see what will be saved.
function checkTypedSchool() {
  if (isCollege() || schoolPicked || !schoolState()) return;
  const typed = typedSchool();
  if (typed.length < 2 || typed === schoolKept) return;
  const res = matchSchool(typed, schoolOptions, schoolState());
  if (res.kind === 'exact') {
    pickSchool(res.value);
    if (res.value !== typed) schoolNote(`Matched to “${res.value}” on our school list.`);
  } else if (res.kind === 'suggest') {
    askSchool(res);
  } else if (res.value !== typed) {
    schoolNote(`We’ll save it as “${res.value}”, so classmates who type it differently still match.`);
  }
}
function moveActive(delta) {
  const opts = [...$('school-list').querySelectorAll('.combo-option')];
  if (!opts.length) return;
  activeIndex = (activeIndex + delta + opts.length) % opts.length;
  opts.forEach((o, i) => o.classList.toggle('is-active', i === activeIndex));
  const active = opts[activeIndex];
  $('school').setAttribute('aria-activedescendant', active.id);
  active.scrollIntoView({ block: 'nearest' });
}

$('school').addEventListener('input', () => {
  schoolPicked = '';   // typing again means they haven't picked yet
  schoolKept = '';
  clearSchoolFix();
  renderOptions();
});
$('school').addEventListener('focus', renderOptions);
$('school').addEventListener('blur', () => { closeList(); checkTypedSchool(); });
$('school').addEventListener('keydown', (e) => {
  const open = !$('school-list').hidden;
  if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) renderOptions(); moveActive(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
  else if (e.key === 'Escape' && open) { e.preventDefault(); closeList(); }
  else if (e.key === 'Enter' && open && activeIndex >= 0) {
    e.preventDefault();   // pick the highlighted option instead of submitting
    pickSchool($('school-list').querySelectorAll('.combo-option')[activeIndex].textContent);
  }
});

// The final school value, or '' if it isn't valid.
function schoolValue() {
  const typed = typedSchool();
  if (schoolPicked) return schoolPicked;
  if (typed.length < 2 || (!isCollege() && !schoolState())) return '';
  const res = matchSchool(typed, schoolOptions, schoolState());
  // College: must be on the list. Typing the exact name (any capitals, "Univ" for "University"...) counts.
  if (isCollege()) return res.kind === 'exact' ? res.value : (schoolOptions.find((n) => n.toLowerCase() === typed.toLowerCase()) || '');
  if (res.kind === 'exact') return res.value;
  // "Did you mean ...?" has to be answered first (pick one, or keep what they typed)
  if (res.kind === 'suggest' && schoolKept !== typed) return '';
  return res.value.length >= 2 ? res.value : '';
}

/* ---------- Validation per step ---------- */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateStep(n) {
  if (n === 1) {
    const ok = [
      setError('first-name', $('first-name').value.trim() ? nameProblem($('first-name').value) : 'Enter your first name.'),
      setError('last-name', $('last-name').value.trim() ? nameProblem($('last-name').value) : 'Enter your last name.'),
      finishing || setError('email', EMAIL_RE.test($('email').value.trim()) ? '' : 'Enter a valid email address.'),
      finishing || setError('password', $('password').value.length >= 8 ? '' : 'Use at least 8 characters.')
    ];
    return ok.every(Boolean);
  }
  if (n === 2) {
    const v = $('birthdate').value;
    if (!v) return setError('birthdate', 'Enter your birthdate.');
    if (!isAtLeast13(v)) return setError('birthdate', 'Your age is invalid. You must be at least 13 years old to use StudySwap.');
    return setError('birthdate', '');
  }
  if (n === 3) {
    const levelOk = setError('level', !$('level').value ? 'Choose your level of study.' : levelAgeProblem($('level').value, $('birthdate').value));
    // The grade only shows once a level is picked, so only check it then.
    const gradeOk = !$('level').value || setError('grade', gradeFits() ? '' : (isCollege() ? 'Choose your year in college.' : 'Choose your grade.'));
    return levelOk && gradeOk;
  }
  if (n === 4) {
    // Middle/high school: the state comes first (it picks the school list)
    const stateOk = isCollege() || setError('state', schoolState() ? '' : 'Choose your state.');
    let schoolMsg = '';
    if (!stateOk) {
      schoolMsg = '';
    } else if (!schoolValue()) {
      const pending = !isCollege() && typedSchool().length >= 2;
      if (pending) askSchool(matchSchool(typedSchool(), schoolOptions, schoolState()));
      schoolMsg = pending ? 'Choose your school from the suggestions, or keep your spelling.'
        : !isCollege() ? 'Enter your school’s name.'
        : schoolOptions.length ? 'Pick your college from the list. Start typing and choose one of the options.'
        : 'There are no colleges listed for your country yet.';
    }
    const schoolOk = setError('school', schoolMsg);
    // You can't make an account without agreeing to the Terms of Service.
    const termsOk = setError('terms', $('terms').checked ? '' : 'You need to agree to the Terms of Service to create an account.');
    return stateOk && schoolOk && termsOk;
  }
  return true;
}

function focusFirstError() {
  const bad = document.querySelector(`.auth-step[data-step="${step}"] [aria-invalid="true"]`);
  if (bad) bad.focus();
}

/* ---------- Steps ---------- */
async function showStep(n) {
  step = n;
  document.querySelectorAll('.auth-step').forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
  $('step-count').textContent = `Step ${n} of ${TOTAL_STEPS}`;
  $('bar-fill').style.width = (n / TOTAL_STEPS * 100) + '%';
  $('next-btn').textContent = n === TOTAL_STEPS ? 'Create account' : 'Next';
  $('back-btn').textContent = n === 1 ? 'Cancel' : 'Back';
  $('form-err').textContent = '';
  document.querySelector(`.auth-step[data-step="${n}"] .auth-title`).focus();
  if (n === TOTAL_STEPS) await setUpSchoolStep();
}

$('back-btn').addEventListener('click', async () => {
  if (busy) return;
  if (step > 1) { showStep(step - 1); return; }
  if (finishing) {
    // Cancel while finishing a Google sign-up: don't keep a login with no profile.
    busy = true;
    await abandonAccount();
    busy = false;
  }
  backToChoose();
});

$('pw-toggle').addEventListener('click', () => {
  const pw = $('password');
  const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password';
  $('pw-toggle').textContent = show ? 'Hide' : 'Show';
  $('pw-toggle').setAttribute('aria-pressed', String(show));
});

$('signup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  if (!validateStep(step)) {
    // Under 13 while finishing a Google sign-up: remove that login right away.
    if (step === 2 && finishing && $('birthdate').value && !isAtLeast13($('birthdate').value)) {
      busy = true;
      await abandonAccount();
      busy = false;
      backToChoose('Your age is invalid. You must be at least 13 years old to use StudySwap. We didn’t keep any of your details.');
      return;
    }
    focusFirstError();
    return;
  }
  if (step < TOTAL_STEPS) { showStep(step + 1); return; }

  // Last check: every step must still be valid before we make the account.
  for (let n = 1; n <= TOTAL_STEPS; n++) {
    if (!validateStep(n)) { await showStep(n); validateStep(n); focusFirstError(); return; }
  }
  await createAccount();
});

/* ---------- Create the account ---------- */
const AUTH_ERRORS = {
  'auth/email-already-in-use': ['email', 'An account with this email already exists.'],
  'auth/invalid-email': ['email', 'Enter a valid email address.'],
  'auth/weak-password': ['password', 'That password is too weak. Try a longer one.'],
  'auth/password-does-not-meet-requirements': ['password', 'That password doesn’t meet the requirements. Try a longer one with letters and numbers.']
};

async function createAccount() {
  busy = true;
  const next = $('next-btn');
  next.disabled = true;
  next.textContent = 'Creating account…';
  $('form-err').textContent = '';

  const firstName = $('first-name').value.trim();
  const lastName = $('last-name').value.trim();
  const school = schoolValue();

  let user = finishing ? auth.currentUser : null;
  if (finishing && !user) {
    busy = false;
    next.disabled = false;
    backToChoose('You were signed out. Please sign in again.');
    return;
  }
  if (!user) try {
    const cred = await createUserWithEmailAndPassword(auth, $('email').value.trim(), $('password').value);
    user = cred.user;
  } catch (err) {
    busy = false;
    next.disabled = false;
    const known = AUTH_ERRORS[err.code];
    if (known) {
      await showStep(1);
      setError(known[0], known[1]);
      focusFirstError();
      return;
    }
    next.textContent = 'Create account';
    $('form-err').textContent = err.code === 'auth/network-request-failed'
      ? 'No internet connection. Check it and try again.'
      : err.code === 'auth/operation-not-allowed'
        ? 'Email sign-up isn’t turned on in Firebase yet.'
        : 'Something went wrong creating your account. Please try again.';
    console.error(err);
    return;
  }

  try {
    await setDoc(doc(db, 'users', user.uid), {
      firstName,
      lastName,
      country: $('country').value,
      birthdate: $('birthdate').value,
      level: $('level').value,
      grade: $('grade').value,
      school,
      schoolFromList: schoolOptions.includes(school),
      termsVersion: TERMS_VERSION,
      termsAcceptedAt: serverTimestamp(),
      createdAt: serverTimestamp()
    });
    await updateProfile(user, { displayName: firstName + ' ' + lastName });
    // Google already checked the email, so only email/password accounts need this.
    if (!user.emailVerified) await sendEmailVerification(user);
  } catch (err) {
    // The login was made but saving the profile failed. Tell them, don't hide it.
    console.error(err);
    busy = false;
    next.disabled = false;
    next.textContent = 'Create account';
    $('form-err').textContent = 'Your account was created, but we couldn’t save your profile. Please contact the StudySwap team.';
    return;
  }

  busy = false;
  next.disabled = false;
  finishing = false;
  $('signup-form').reset();
  fillGrades();   // no level after a reset, so hide the grade box again
  if (user.emailVerified) location.replace('index.html');
  else showVerify(user);
}

/* ---------- Check your email ---------- */
function showVerify(user) {
  $('verify-email').textContent = user.email;
  $('verify-note').textContent = '';
  showView('verify');
}

$('verify-continue').addEventListener('click', async () => {
  const user = auth.currentUser;
  if (!user) { showView('choose'); return; }
  try {
    await user.reload();
  } catch (err) {
    console.error(err);
    $('verify-note').textContent = err.code === 'auth/network-request-failed'
      ? 'No internet connection. Check it and press Continue again.'
      : 'We couldn’t check your email just now. Please press Continue again.';
    return;
  }
  if (auth.currentUser.emailVerified) {
    // A fresh login pass that says "verified", so the Security Rules let you post and chat
    await auth.currentUser.getIdToken(true).catch(() => {});
    await routeSignedIn(auth.currentUser);
  }
  else $('verify-note').textContent = 'Your email isn’t verified yet. Open the link we sent you, then press Continue again.';
});
$('verify-resend').addEventListener('click', async () => {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await sendEmailVerification(user);
    $('verify-note').textContent = 'Sent. Check your inbox (and your spam folder).';
  } catch (err) {
    $('verify-note').textContent = err.code === 'auth/too-many-requests'
      ? 'You’ve asked for a lot of emails. Wait a few minutes and try again.'
      : 'We couldn’t send the email. Please try again.';
  }
});
$('verify-signout').addEventListener('click', async () => {
  await signOut(auth);
  backToChoose();
});

/* ---------- Already signed in? ---------- */
// Runs once when the page loads (also when coming back from Google's page after a
// redirect sign-in). Not during sign-up (busy), so it doesn't jump around.
(async () => {
  try {
    await getRedirectResult(auth);
  } catch (err) {
    console.error(err);
    say('choose-note', 'Google sign-in didn’t work. Please try again.');
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || busy) return;
  await routeSignedIn(user);
})();
