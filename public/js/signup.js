// Welcome page: choose Sign up / Sign in, the 4-step sign-up, and "check your email".
// Sign in is not built yet (on purpose); that comes in a later task.
import {
  createUserWithEmailAndPassword, sendEmailVerification, updateProfile,
  signOut
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { doc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { auth, db } from './firebase.js';

const $ = (id) => document.getElementById(id);
const TOTAL_STEPS = 4;
let step = 1;
let busy = false;

/* ---------- Views (choose / signup / verify) ---------- */
function showView(name) {
  document.querySelectorAll('.auth-view').forEach((v) => { v.hidden = v.dataset.view !== name; });
  const title = document.querySelector(`.auth-view[data-view="${name}"] .auth-title`);
  if (title) title.focus();
}

$('go-signup').addEventListener('click', () => { showView('signup'); showStep(1); });
$('go-signin').addEventListener('click', () => {
  $('signin-note').textContent = 'Sign in isn’t ready yet. It’s coming soon.';
});

/* ---------- Country list ---------- */
// ISO 3166-1 country/region codes. Names come from the browser in English.
const COUNTRY_CODES = ('AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' +
  'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ');

(function fillCountries() {
  let names;
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { names = null; }
  const list = COUNTRY_CODES
    .map((code) => ({ code, name: names ? names.of(code) : code }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const select = $('country');
  for (const c of list) select.add(new Option(c.name, c.code));
})();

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
document.querySelectorAll('#signup-form .auth-input').forEach((input) => {
  const clear = () => { if (input.getAttribute('aria-invalid')) setError(input.id, ''); };
  input.addEventListener('input', clear);
  input.addEventListener('change', clear);
});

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
function isAtLeast13(iso) {
  const [by, bm, bd] = iso.split('-').map(Number);
  const t = todayLocal();
  const y = by + 13;
  return y < t.y || (y === t.y && (bm < t.m || (bm === t.m && bd <= t.d)));
}
$('birthdate').max = isoToday();

/* ---------- School picker ---------- */
// College: must pick a university from the list (free list, about 10,000 worldwide).
// Middle/high school: we suggest names from data/schools.json, but they can type their own.
let universities = null;   // { "US": ["...", ...], ... } loaded the first time we need it
let k12Schools = null;
let schoolOptions = [];    // options for the chosen country + level
let schoolPicked = '';     // the exact name chosen from the dropdown ('' = none)
let activeIndex = -1;
let pickerKey = '';        // country + level the picker was set up for

async function loadJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load ' + url);
  return res.json();
}

function isCollege() { return $('level').value === 'college'; }

async function setUpSchoolStep() {
  const country = $('country').value;
  const level = $('level').value;
  const key = country + '|' + level;
  const countryName = $('country').selectedOptions[0].textContent;

  $('school-title').textContent = isCollege() ? 'Which college or university do you go to?' : 'Which school do you go to?';
  $('school-label').textContent = isCollege() ? 'College or university' : 'School name';

  if (key !== pickerKey) {
    pickerKey = key;
    $('school').value = '';
    schoolPicked = '';
    setError('school', '');
  }

  schoolOptions = [];
  $('school-hint').textContent = 'Loading schools…';
  try {
    if (isCollege()) {
      universities = universities || await loadJson('data/universities.json');
      schoolOptions = universities[country] || [];
    } else {
      k12Schools = k12Schools || await loadJson('data/schools.json');
      schoolOptions = k12Schools[country] || [];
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
    $('school-hint').textContent = schoolOptions.length
      ? 'Start typing to see suggestions, or type your school’s full name.'
      : 'Type your school’s full name.';
  }
}

const MAX_SHOWN = 50;
function renderOptions() {
  const list = $('school-list');
  const input = $('school');
  const q = input.value.trim().toLowerCase();
  list.innerHTML = '';
  activeIndex = -1;
  input.removeAttribute('aria-activedescendant');

  if (!q || !schoolOptions.length) { closeList(); return; }

  const starts = [];
  const contains = [];
  for (const name of schoolOptions) {
    const n = name.toLowerCase();
    if (n.startsWith(q)) starts.push(name);
    else if (n.includes(q)) contains.push(name);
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
  setError('school', '');
  closeList();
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
  renderOptions();
});
$('school').addEventListener('focus', renderOptions);
$('school').addEventListener('blur', closeList);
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
  const typed = $('school').value.trim().replace(/\s+/g, ' ');
  if (isCollege()) {
    if (schoolPicked) return schoolPicked;
    // Typed the exact name (any capitalization)? Same as picking it.
    const exact = schoolOptions.find((n) => n.toLowerCase() === typed.toLowerCase());
    return exact || '';
  }
  return typed.length >= 2 ? typed : '';
}

/* ---------- Validation per step ---------- */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateStep(n) {
  if (n === 1) {
    const ok = [
      setError('first-name', $('first-name').value.trim() ? '' : 'Enter your first name.'),
      setError('last-name', $('last-name').value.trim() ? '' : 'Enter your last name.'),
      setError('email', EMAIL_RE.test($('email').value.trim()) ? '' : 'Enter a valid email address.'),
      setError('password', $('password').value.length >= 8 ? '' : 'Use at least 8 characters.'),
      setError('country', $('country').value ? '' : 'Choose your country or region.')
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
    return setError('level', $('level').value ? '' : 'Choose your level of study.');
  }
  if (n === 4) {
    if (schoolValue()) return setError('school', '');
    if (isCollege()) {
      return setError('school', schoolOptions.length
        ? 'Pick your college from the list. Start typing and choose one of the options.'
        : 'There are no colleges listed for your country yet.');
    }
    return setError('school', 'Enter your school’s name.');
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

$('back-btn').addEventListener('click', () => {
  if (busy) return;
  if (step === 1) showView('choose');
  else showStep(step - 1);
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
  if (!validateStep(step)) { focusFirstError(); return; }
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

  let user;
  try {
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
      school,
      schoolFromList: schoolOptions.includes(school),
      createdAt: serverTimestamp()
    });
    await updateProfile(user, { displayName: firstName + ' ' + lastName });
    await sendEmailVerification(user);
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
  $('signup-form').reset();
  showVerify(user);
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
  await user.reload();
  if (auth.currentUser.emailVerified) location.replace('index.html');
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
  showView('choose');
});

/* ---------- Already signed in? ---------- */
// Runs once when the page loads. Not during sign-up (busy), so it doesn't jump around.
auth.authStateReady().then(() => {
  const user = auth.currentUser;
  if (!user || busy) return;
  if (user.emailVerified) location.replace('index.html');
  else showVerify(user);
});
