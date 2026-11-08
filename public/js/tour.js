// Welcome tour on Home: a few short steps that point at parts of the app.
// - Shows by itself the first time someone opens Home (new accounts, and
//   older accounts that have never seen it).
// - "Skip tour", the X, Esc, or "Finish" all count as seen, so it won't
//   pop up again by itself.
// - Settings > Help & Support > "Take the tour" opens index.html?tour=1,
//   which starts it again any time.
// "Seen" is saved in two places: this device (localStorage, so it's quick)
// and your account (prefs/{uid}.tourDone, so it follows you to other devices).
import { doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';

const STEPS = [
  {
    title: 'Welcome to StudySwap!',
    text: 'StudySwap is for trading help with classmates: you help them with something you know, and they help you with something you need. Want a quick look around? It takes about a minute.'
  },
  {
    target: '#topics-open',
    title: 'Start with your topics',
    text: 'Add what you can help with and what you need help with. We use these to find classmates who fit both ways.'
  },
  {
    target: '.nav-link[href="help.html"]',
    title: 'Post a swap',
    text: 'Stuck on something? Post a swap. Every post says what you need help with and what you can help with in return.'
  },
  {
    target: '.home-need',
    title: 'Your mutual swaps',
    text: 'We only suggest a classmate when it works both ways, and each match says why. No AI and no scores. Only students at your school show up here.'
  },
  {
    target: '.nav-link[href="connections.html"]',
    title: 'Connections and chat',
    text: 'Your study partners, requests and recommended swaps live here, and so do your chats. Chat is text and links (no files or photos).'
  },
  {
    target: '.nav-link[href="connections.html"]',
    title: 'Audio calls',
    text: 'Once you’re connected, tap the phone in your chat to call. Calls are audio only (no camera), you can share your screen, and they’re never recorded. It rings only if your partner has StudySwap open. There’s a Report button on every call, and you can rate it after.'
  },
  {
    target: '#go-cal',
    title: 'Your calendar',
    text: 'See your calls for the week, like a normal calendar. Mark when you’re usually free, click an empty time to schedule a call with a study partner, and answer invites. Reminders pop up here while StudySwap is open.'
  },
  {
    target: '.nav-link[href="settings.html"]',
    title: 'Stay safe, get help',
    text: 'You can block or report anyone, no reason needed. Help & Support in Settings has answers to common questions, and you can take this tour again there.'
  }
];

const localKey = (uid) => `studyswap-tour-done:${uid}`;
const reduceMotion = () => document.documentElement.classList.contains('rm');

function seenOnDevice(uid) {
  try { return localStorage.getItem(localKey(uid)) === '1'; } catch (e) { return false; }
}

async function seenInAccount(uid) {
  try {
    const snap = await getDoc(doc(db, 'prefs', uid));
    return snap.exists() && snap.data().tourDone === true;
  } catch (e) {
    return false;   // offline? Just offer the tour.
  }
}

function markSeen(uid) {
  try { localStorage.setItem(localKey(uid), '1'); } catch (e) {}
  // merge: true keeps the theme/text settings already saved there.
  const Prefs = window.StudySwapPrefs;
  const display = Prefs ? Prefs.read() : {};
  setDoc(doc(db, 'prefs', uid), { ...display, tourDone: true, updatedAt: serverTimestamp() }, { merge: true })
    .catch((err) => console.error('Could not save that you finished the tour', err));
}

// Wait until the page is showing and no other pop-up (like Terms) is open.
function whenPageIsFree() {
  return new Promise((resolve) => {
    const check = () => {
      const open = document.querySelector('dialog[open]');
      if (document.documentElement.classList.contains('auth-pending')) { setTimeout(check, 150); return; }
      if (open) { open.addEventListener('close', () => setTimeout(check, 50), { once: true }); return; }
      resolve();
    };
    check();
  });
}

function runTour(uid) {
  const returnFocus = document.activeElement;
  let i = 0;

  // The dimmed page with a "hole" around the highlighted part.
  const spot = document.createElement('div');
  spot.className = 'tour-spot';
  spot.setAttribute('aria-hidden', 'true');
  document.body.appendChild(spot);

  const dlg = document.createElement('dialog');
  dlg.className = 'dialog tour';
  dlg.setAttribute('aria-labelledby', 'tour-title');
  dlg.setAttribute('aria-describedby', 'tour-text');
  dlg.innerHTML = `
    <button class="tour-x" type="button" data-silent data-skip aria-label="Skip tour">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
    <p class="tour-count" id="tour-count"></p>
    <h2 id="tour-title"></h2>
    <p id="tour-text"></p>
    <div class="tour-dots" aria-hidden="true">${STEPS.map(() => '<span></span>').join('')}</div>
    <div class="dialog-actions tour-actions">
      <button class="btn btn--ghost" type="button" data-silent data-skip id="tour-skip">Skip tour</button>
      <span class="tour-gap"></span>
      <button class="btn btn--secondary btn--sm" type="button" data-silent id="tour-back">Back</button>
      <button class="btn btn--primary btn--sm" type="button" data-silent id="tour-next">Next</button>
    </div>`;
  document.body.appendChild(dlg);

  const $ = (sel) => dlg.querySelector(sel);
  const targetOf = (step) => {
    const el = step.target && document.querySelector(step.target);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width && r.height ? el : null;   // hidden on this screen size
  };

  // Put the highlight around the target and the card next to it.
  const place = () => {
    const el = targetOf(STEPS[i]);
    const gap = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    dlg.style.left = '';
    dlg.style.top = '';
    if (!el) {
      spot.classList.add('is-empty');
      dlg.classList.add('is-center');
      return;
    }
    spot.classList.remove('is-empty');
    dlg.classList.remove('is-center');
    const r = el.getBoundingClientRect();
    const pad = 6;
    spot.style.left = `${r.left - pad}px`;
    spot.style.top = `${r.top - pad}px`;
    spot.style.width = `${r.width + pad * 2}px`;
    spot.style.height = `${r.height + pad * 2}px`;

    const card = dlg.getBoundingClientRect();
    let top;
    if (r.bottom + pad + gap + card.height <= vh - 16) top = r.bottom + pad + gap;          // below
    else if (r.top - pad - gap - card.height >= 16) top = r.top - pad - gap - card.height;   // above
    else top = Math.max(16, (vh - card.height) / 2);                                        // no room: middle
    let left = r.left + r.width / 2 - card.width / 2;
    left = Math.min(Math.max(16, left), vw - card.width - 16);
    dlg.style.left = `${left}px`;
    dlg.style.top = `${top}px`;
  };

  const show = () => {
    const step = STEPS[i];
    const last = i === STEPS.length - 1;
    $('#tour-count').textContent = i === 0 ? 'Quick tour' : `Step ${i} of ${STEPS.length - 1}`;
    $('#tour-title').textContent = step.title;
    $('#tour-text').textContent = step.text;
    $('#tour-back').hidden = i === 0;
    $('#tour-skip').textContent = i === 0 ? 'No thanks' : 'Skip tour';
    $('#tour-next').textContent = i === 0 ? 'Start tour' : last ? 'Finish' : 'Next';
    dlg.querySelectorAll('.tour-dots span').forEach((d, n) => d.classList.toggle('is-on', n === i));
    spot.style.transition = '';   // slide to the new spot
    const el = targetOf(step);
    if (el) el.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
    place();
    // Smooth scrolling moves things; place again once it settles.
    setTimeout(place, reduceMotion() ? 0 : 400);
    $('#tour-next').focus();
  };

  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    markSeen(uid);
    window.removeEventListener('resize', follow);
    window.removeEventListener('scroll', follow, true);
    if (dlg.open) dlg.close();
    dlg.remove();
    spot.remove();
    if (returnFocus && returnFocus.focus && document.contains(returnFocus)) returnFocus.focus();
  };

  $('#tour-next').addEventListener('click', () => {
    if (i === STEPS.length - 1) { end(); return; }
    i += 1;
    show();
  });
  $('#tour-back').addEventListener('click', () => { if (i > 0) { i -= 1; show(); } });
  dlg.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', end));
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); end(); });   // Esc = skip
  // While the page scrolls, the highlight follows straight away (no sliding).
  const follow = () => { spot.style.transition = 'none'; place(); };
  window.addEventListener('resize', follow);
  window.addEventListener('scroll', follow, true);

  dlg.showModal();
  show();
}

async function start(me) {
  const params = new URLSearchParams(location.search);
  const asked = params.get('tour') === '1';
  if (asked) {
    // Tidy the address bar so a refresh doesn't start it again.
    params.delete('tour');
    const q = params.toString();
    history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash);
  } else {
    if (seenOnDevice(me.uid)) return;
    if (await seenInAccount(me.uid)) {
      try { localStorage.setItem(localKey(me.uid), '1'); } catch (e) {}
      return;
    }
  }
  await whenPageIsFree();
  runTour(me.uid);
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
