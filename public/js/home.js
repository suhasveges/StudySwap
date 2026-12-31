// Home: mutual swaps (your school + anywhere at your level), your swap posts, plus quick links.
//   "Your mutual swaps": classmates who fit both ways (you can help with something they
//      need AND they can help with something you need). From their open swap posts first,
//      then from the topics on their profile. Each one says why.
//   "My swap posts": your posts, with mutual swaps for each open one right under it.
//   "Skills roadmap" (3D cubes, drawn by js/ui.js), two views:
//      I'm learning: topics you want help with + topics you posted swaps for.
//         Done = swapped, posted and waiting = in progress, not posted yet = up next.
//      I can teach: your "can help with" topics, and which mutual swaps need each one.
//   "Learning hours" + "Time by subject": your real study time from the study timer
//      (js/sessions.js). Charts are drawn by js/ui.js.
import { loadMine } from './profile-data.js';
import {
  loadSwapPosts, loadPeople, loadWants, otherSchool, whoSees, setRequestStatus, findSwaps, swapRows, fits, isStale, POST_DAYS, sendSwapFeedback,
  initialsOf, shortName, timeAgo, LEVELS, sidesOf, paired, levelOk, levelGap, levelLabel, levelTag
} from './requests.js';
import { requestConnection, loadBlocks, loadConnections, otherOf } from './social.js';
import { openReport } from './safety-ui.js';
import { openTopics } from './topics-ui.js';
import { askRating } from './rating-ui.js';
import { watchTimer, startTimer, stopTimer, deleteSession, loadSessions, MAX_MINUTES, KINDS } from './sessions.js';
import { mountCalendarPreview } from './calendar-ui.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k, opts) => (window.StudySwapToast || (() => {}))(m, k, opts);
const SHOW = 6;   // swaps shown before "Show all"
let me = null, profile = null, requests = [], classmates = [], wants = new Map(), hidden = new Set(), showAll = false;
let swaps = [];   // my mutual swaps (from findSwaps), refreshed by renderAll
let taken = new Set();   // people I already have a connection with (requested, accepted or declined): not suggested again
const visible = (uid) => !hidden.has(uid) && !taken.has(uid);
const cardOf = (p) => ({ uid: p.uid, firstName: p.firstName, lastInitial: p.lastInitial || '', avatarColor: p.avatarColor || 'blue' });
// "Hide" on a suggested swap: not shown again on this device (Undo in the toast brings it back)
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
};
const notInterested = () => (store.get('studyswap-hide-swaps') || '').split(',').filter(Boolean);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const myOpenPosts = () => requests.filter((r) => r.uid === me.uid && r.status === 'open' && !isStale(r));
const othersOpenPosts = () => requests.filter((r) => r.uid !== me.uid && r.status === 'open' && visible(r.uid));
const visibleClassmates = () => classmates.filter((p) => visible(p.uid));

// Everything I can help with (profile + my open posts) and everything I need (profile + my open posts),
// each as { t, lv } (topic + level).
const mySides = () => sidesOf(profile, myOpenPosts());
// One post's sides: its offers, and the one topic it needs help with
const postSides = (r) => ({ offers: paired(r.offers, r.offerLevels), needs: [{ t: r.topic, lv: r.topicLevel || 'any' }] });
// "Chemistry · High school" (or just "Chemistry" when no level was picked)
const withLevel = (t, lv) => (levelOk(lv) ? `${t} · ${levelLabel(lv)}` : t);
const swapsFor = (sides) => findSwaps(sides, othersOpenPosts(), visibleClassmates(), wants);

function swapCard(m) {
  const r = m.post;
  const sub = (r ? `${LEVELS[m.level] || ''}, posted ${timeAgo(r.createdAt)}` : (LEVELS[m.level] || '')) + otherSchool(m, me);
  return `
    <article class="req req--swap card--action">
      <div class="person">
        <span class="avatar av-${esc(m.avatarColor || 'blue')}" data-photo-uid="${esc(m.uid)}" aria-hidden="true">${esc(initialsOf(m))}</span>
        <div>
          <a class="person-name person-link" href="profile.html?u=${encodeURIComponent(m.uid)}">${esc(shortName(m))}</a>
          <p class="person-sub">${esc(sub)}</p>
        </div>
      </div>
      <h3 class="sr-only">Swap with ${esc(shortName(m))}</h3>
      ${swapRows(m, esc)}
      ${r && r.deadline ? `<p class="req-text">Needs it before ${esc(r.deadline)}</p>` : ''}
      <div class="req-foot">
        <button class="btn btn--primary btn--swap" type="button" data-silent data-swap="${esc(m.uid)}">${r ? 'Accept swap' : 'Suggest swap'}</button>
        <button class="report" type="button" data-silent data-hide-swap="${esc(m.uid)}" aria-label="Hide ${esc(shortName(m))} from your suggestions">Hide</button>
        <button class="report" type="button" data-silent data-report="${esc(m.uid)}">Report</button>
      </div>
    </article>`;
}

function renderSwaps() {
  const box = $('home-requests');
  const list = swaps;

  const sides = mySides();
  const hint = $('need-hint');
  hint.hidden = sides.offers.length > 0 && sides.needs.length > 0;
  hint.innerHTML = 'Tip: <a class="text-link" href="help.html">post a swap</a>, or add what you can help with and need help with in <a class="text-link" href="#topics">Adjust your topics</a>. We need both sides to find mutual swaps.';

  const shown = showAll ? list : list.slice(0, SHOW);
  box.innerHTML = shown.length ? shown.map(swapCard).join('')
    : '<p class="empty-note">No mutual swaps yet. When a classmate can help with what you need and needs what you know, they’ll show up here.</p>';

  const more = $('need-more');
  more.hidden = list.length <= SHOW;
  more.textContent = showAll ? 'Show fewer' : `Show all ${list.length}`;
}

const STATUS = {
  open: ['status--waiting', 'Looking for a swap'],
  solved: ['status--done', 'Done'],
  closed: ['', 'Closed'],
  paused: ['status--stale', 'Paused: hidden until you resume']
};
const lastTouched = (r) => Math.max(r.createdAt && r.createdAt.toMillis ? r.createdAt.toMillis() : 0, r.updatedAt && r.updatedAt.toMillis ? r.updatedAt.toMillis() : 0);

function matchesForPost(r) {
  const list = swapsFor(postSides(r)).slice(0, 3);
  if (!list.length) return `<p class="mine-help">No mutual swap yet. ${esc(whoSees(me))}</p>`;
  return '<p class="mine-help">Mutual swaps:</p>' + list.map((m) => `
    <div class="helper">
      <span class="avatar avatar--sm av-${esc(m.avatarColor || 'blue')}" data-photo-uid="${esc(m.uid)}" aria-hidden="true">${esc(initialsOf(m))}</span>
      <div class="grow">
        <a class="person-name person-link" href="profile.html?u=${encodeURIComponent(m.uid)}">${esc(shortName(m))}</a>
        ${swapRows(m, esc, false)}
      </div>
      <button class="btn btn--primary btn--swap" type="button" data-silent data-swap="${esc(m.uid)}" data-post="${esc(r.id)}" aria-label="Swap with ${esc(shortName(m))}">Swap</button>
    </div>`).join('');
}

function renderMine() {
  const openMine = requests.filter((r) => r.uid === me.uid && r.status === 'open' && !isStale(r));
  const pausedMine = requests.filter((r) => r.uid === me.uid && r.status === 'paused');
  $('pause-all').hidden = !openMine.length && !pausedMine.length;
  $('pause-all').textContent = openMine.length ? 'Pause all' : 'Resume all';
  $('pause-all').title = openMine.length ? 'Busy with exams or away? Hide all your open posts until you come back.' : 'Show your paused posts again';
  const mine = requests.filter((r) => r.uid === me.uid)
    .sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open'));
  $('mine-list').innerHTML = mine.length ? mine.slice(0, 5).map((r) => {
    const stale = isStale(r);
    const [cls, label] = stale ? ['status--stale', `Hidden: no changes in ${POST_DAYS} days`] : (STATUS[r.status] || STATUS.closed);
    const open = r.status === 'open' && !stale;
    const actions = stale
      ? `<button class="btn btn--primary btn--sm" type="button" data-silent data-status="open" data-renew data-id="${esc(r.id)}">Renew</button><button class="btn btn--ghost" type="button" data-silent data-status="closed" data-id="${esc(r.id)}">Close</button>`
      : open
      ? `<button class="btn btn--ghost" type="button" data-silent data-status="solved" data-id="${esc(r.id)}">Done</button><button class="btn btn--ghost" type="button" data-silent data-share-post="${esc(r.id)}">Share</button><button class="btn btn--ghost" type="button" data-silent data-status="closed" data-id="${esc(r.id)}">Close</button>`
      : r.status === 'paused'
      ? `<button class="btn btn--primary btn--sm" type="button" data-silent data-status="open" data-renew data-id="${esc(r.id)}">Resume</button><button class="btn btn--ghost" type="button" data-silent data-status="closed" data-id="${esc(r.id)}">Close</button>`
      : `<button class="btn btn--ghost" type="button" data-silent data-status="open" data-id="${esc(r.id)}">Post again</button>`;
    // Reminders: a post about to hide, and a review a week after a swap was done (spacing out
    // reviews helps you remember)
    const age = Date.now() - lastTouched(r);
    const daysLeft = Math.ceil(POST_DAYS - age / DAY);
    const nudge = open && daysLeft <= 5
      ? `<p class="mine-help mine-help--soon">Hides from classmates in ${plural(Math.max(daysLeft, 1), 'day', 'days')}. Still need help? <button class="text-link-btn" type="button" data-silent data-status="open" data-renew data-id="${esc(r.id)}">Renew</button></p>`
      : r.status === 'solved' && age > 7 * DAY && age < 21 * DAY
      ? `<p class="mine-help">It’s been about a week since this swap. A quick review helps it stick: message your study partner in <a class="text-link" href="connections.html">Connections</a>.</p>`
      : '';
    return `<li class="mine-row">
      <div class="mine-main">
        <p class="mine-topic">Need: ${esc(r.topic)}${levelTag(r.topicLevel, esc)}</p>
        <p class="req-why">Can help with: ${paired(r.offers, r.offerLevels).map((o) => esc(withLevel(o.t, o.lv))).join(', ')}</p>
        <span class="status ${cls}"><span class="status-dot" aria-hidden="true"></span>${label}</span>
        ${stale ? `<p class="mine-help">Classmates can’t see this post right now. Still need help? Renew it for ${POST_DAYS} more days.</p>` : ''}
        ${nudge}
      </div>
      <div class="req-actions">${actions}</div>
      ${open ? `<div class="mine-helpers">${matchesForPost(r)}</div>` : ''}
    </li>`;
  }).join('') : '<li class="empty-note">You haven’t posted a swap yet.<br><a class="btn btn--primary btn--sm mine-cta" href="help.html">Post a swap</a></li>';
}

// ---------- Skills roadmap ----------
const key = (t) => String(t || '').toLowerCase().trim();
const names = (list) => list.slice(0, 3).map((p) => esc(shortName(p))).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
const topicLink = (t) => 'help.html?topic=' + encodeURIComponent(t);

function learnSteps() {
  const mine = requests.filter((r) => r.uid === me.uid);   // newest first
  const topics = new Map();                                 // key -> { n, req, lv }
  for (const r of mine) {
    const k = key(r.topic);
    const had = topics.get(k);
    // an open post wins over older done/closed ones
    if (!had) topics.set(k, { n: r.topic, req: r, lv: r.topicLevel });
    else if (r.status === 'open' && had.req.status !== 'open') { had.req = r; had.lv = r.topicLevel; }
  }
  for (const w of paired(profile.wants, profile.wantLevels)) {
    const had = topics.get(key(w.t));
    if (!had) topics.set(key(w.t), { n: w.t, req: null, lv: w.lv });
    else if (!levelOk(had.lv)) had.lv = w.lv;
  }

  const steps = [];
  for (const [k, { n, req, lv }] of topics) {
    const status = req ? req.status : '';
    if (status === 'closed' && !(profile.wants || []).some((w) => key(w) === k)) continue;   // you gave up on it
    const partners = swaps.filter((m) => key(m.get.need) === k);
    const s = status === 'solved' ? 'done' : status === 'open' ? 'current' : 'next';
    steps.push({
      n: withLevel(n, lv), s,
      state: { done: 'Done', current: 'Posted, waiting', next: 'Not posted yet' }[s],
      text: s === 'done' ? 'You marked this swap done. Nice work!'
        : s === 'current' ? `You posted a swap ${timeAgo(req.createdAt)}. ${whoSees(me)}`
          : 'It’s on your list of topics you want help with. Post a swap when you’re ready.',
      facts: [[partners.length, partners.length === 1 ? 'mutual swap' : 'mutual swaps']],
      helpers: partners.length ? `Could swap with you: <strong>${names(partners)}</strong>` : 'No mutual swap for this topic yet.',
      action: s === 'current' ? { href: '#mine-title', text: 'See my swap post' }
        : s === 'done' ? { href: topicLink(n), text: 'Post again' }
          : { href: topicLink(n), text: 'Post a swap for this' }
    });
  }
  const order = { done: 0, current: 1, next: 2 };
  return steps.sort((a, b) => order[a.s] - order[b.s]);
}

function teachSteps() {
  return mySides().offers.map((skill) => {
    const partners = swaps.filter((m) => fits(skill.t, m.give.need) && levelGap(skill.lv, m.give.needLv) >= 0);
    const n = partners.length;
    return {
      n: withLevel(skill.t, skill.lv), s: n ? 'current' : 'next',
      state: n ? plural(n, 'swap', 'swaps') : 'No swaps yet',
      text: (n ? 'Classmates who need this can help you back.' : 'When a classmate needs this and can help you back, they’ll show up here.')
        + (levelOk(skill.lv) ? ` You can teach it up to ${levelLabel(skill.lv)} level.` : ' Pick a level for it in Adjust your topics.'),
      facts: [[n, n === 1 ? 'mutual swap' : 'mutual swaps']],
      helpers: n ? `Could swap with you: <strong>${names(partners)}</strong>`
        : profile.suggest === false ? 'You turned off “Suggest me for swaps” in Settings.' : 'Classmates can find you for this topic.',
      action: n ? { href: '#need-title', text: 'See my mutual swaps' } : { href: '#topics', text: 'Adjust my topics' }
    };
  }).sort((a, b) => Number(b.s === 'current') - Number(a.s === 'current'));
}

function renderRoadmap() {
  if (window.StudySwapRoadmap) window.StudySwapRoadmap.show({ learn: learnSteps(), teach: teachSteps() });
}

function renderTopicsLink() {
  const n = (profile.skills || []).length, w = (profile.wants || []).length;
  $('go-topics').textContent = n || w
    ? `Right now you can help with ${plural(n, 'topic', 'topics')} and need help with ${plural(w, 'topic', 'topics')}.`
    : 'You haven’t added any topics yet.';
}

function renderAll() {
  swaps = swapsFor(mySides()).filter((m) => !notInterested().includes(m.uid));
  renderTopicsLink(); renderSwaps(); renderMine(); renderRoadmap();
  // The small notes at the top (js/home-extras.js) use the same data
  document.dispatchEvent(new CustomEvent('studyswap:home-data', { detail: { me, profile, requests, classmates, swaps } }));
}

// "Adjust your topics": the button, any link to #topics, and arriving at index.html#topics
function showTopics(from) {
  if (!me || !profile) return;
  openTopics(me, profile, (next) => { profile = next; renderAll(); }, from || $('topics-open'));
}
$('topics-open').addEventListener('click', (e) => showTopics(e.currentTarget));
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href="#topics"]');
  if (!a) return;
  e.preventDefault();
  showTopics(a);
});

// ---------- Study time: timer, Learning hours, Time by subject ----------
let sessions = [], timer = null, tick = 0;
const DAY = 86400000;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const mondayOf = (t) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const shortDate = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const round1 = (h) => Math.round(h * 10) / 10;

// A tidy y-axis: about 2 to 4 gridlines, at least 1 hour tall.
function axis(maxHours) {
  const m = Math.max(maxHours, 1);
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((x) => Math.ceil(m / x) <= 4) || 100;
  const max = Math.ceil(m / step) * step;
  const ticks = [];
  for (let t = 0; t <= max + 1e-9; t += step) ticks.push(Math.round(t * 10) / 10);
  return { max, ticks };
}

function subjectsIn(list) {
  const by = new Map();
  for (const x of list) {
    const k = key(x.topic);
    const had = by.get(k) || { name: x.topic, hours: 0 };
    had.hours += x.minutes / 60;
    by.set(k, had);
  }
  const all = [...by.values()].sort((a, b) => b.hours - a.hours);
  const top = all.slice(0, 4).map((x, i) => ({ ...x, c: i }));
  const rest = all.slice(4).reduce((a, x) => a + x.hours, 0);
  if (rest) top.push({ name: 'Other', hours: rest, c: 4 });
  return top.map((x) => ({ ...x, hours: round1(x.hours) }));
}

function view(from, buckets, labelOf, size, caption, today) {
  const items = [];
  const inRange = sessions.filter((x) => x.startMs >= from && x.startMs < from + buckets * size);
  for (let i = 0; i < buckets; i++) {
    const a = from + i * size, b = a + size;
    const these = inRange.filter((x) => x.startMs >= a && x.startMs < b);
    const sum = (kind) => round1(these.filter((x) => x.kind === kind).reduce((n, x) => n + x.minutes, 0) / 60);
    items.push([labelOf(a, i), sum('helping'), sum('learning')]);
  }
  return { caption, today, items, subjects: subjectsIn(inRange), ...axis(Math.max(...items.map((it) => it[1] + it[2]))) };
}

function renderStudy() {
  if (!window.StudySwapStudy) return;
  const now = Date.now();
  const week = mondayOf(now);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  window.StudySwapStudy.show({
    week: view(week, 7, (a, i) => days[i], DAY, 'This week, Monday to Sunday', (new Date(now).getDay() + 6) % 7),
    month: view(week - 21 * DAY, 4, (a) => shortDate(a), 7 * DAY, 'Last 4 weeks, by week', 3)
  });
}

const clock = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
};

function renderTimer() {
  const running = !!timer;
  $('timer-run').hidden = !running;
  $('timer-idle').hidden = running || !$('timer-form').hidden;
  if (running) $('timer-form').hidden = true;
  clearInterval(tick);
  if (!running) return;
  $('timer-now').textContent = timer.topic;
  $('timer-kind').textContent = KINDS[timer.kind] || '';
  const draw = () => {
    const ms = Date.now() - timer.startMs;
    $('timer-clock').textContent = clock(Math.min(ms, MAX_MINUTES * 60000));
    if (ms >= MAX_MINUTES * 60000) stop(true);
  };
  draw();
  tick = setInterval(draw, 1000);
}

function fillTopics() {
  const seen = new Set();
  const list = [...(profile.wants || []), ...myOpenPosts().map((r) => r.topic), ...profile.skills,
    ...sessions.slice(0, 20).map((x) => x.topic)]
    .filter((t) => { const k = key(t); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  $('timer-topics').innerHTML = list.map((t) => `<option value="${esc(t)}"></option>`).join('');
}

let stopping = false;
async function stop(auto) {
  if (!timer || stopping) return;
  stopping = true;
  const was = timer;
  try {
    const saved = await stopTimer(me.uid, was);
    if (!saved) { toast('That was under a minute, so it wasn’t saved.', 'info'); return; }
    sessions.unshift(saved);
    renderStudy();
    const msg = auto ? `Your timer hit ${MAX_MINUTES / 60} hours, so we stopped it and saved ${MAX_MINUTES / 60} hours of ${saved.topic}.`
      : `Saved ${saved.minutes < 60 ? saved.minutes + ' min' : round1(saved.minutes / 60) + ' hrs'} of ${saved.topic}.`;
    toast(msg, 'success', {
      action: 'Undo',
      onAction: async () => {
        try { await deleteSession(saved.id); sessions = sessions.filter((x) => x.id !== saved.id); renderStudy(); toast('Removed that session.', 'info'); }
        catch (err) { console.error(err); toast('Couldn’t remove it. Check your connection and try again.', 'error'); }
      }
    });
  } catch (err) {
    console.error(err);
    toast('Couldn’t save your study time. Check your connection and press Stop again.', 'error');
  } finally { stopping = false; }
}

$('timer-open').addEventListener('click', () => {
  fillTopics();
  $('timer-idle').hidden = true;
  $('timer-form').hidden = false;
  $('timer-topic').focus();
});
$('timer-cancel').addEventListener('click', () => {
  $('timer-form').hidden = true;
  $('timer-idle').hidden = false;
  $('timer-open').focus();
});
$('timer-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const topic = $('timer-topic').value.trim();
  const kind = e.target.elements.kind.value;
  if (!topic) { $('timer-topic').focus(); return; }
  const btn = e.target.querySelector('[type="submit"]');
  btn.disabled = true;
  try {
    await startTimer(me.uid, topic, kind);
    $('timer-topic').value = '';
    $('timer-form').hidden = true;
    toast(`Timer started for ${topic}. Press Stop when you’re done.`, 'success');
  } catch (err) {
    console.error(err);
    toast('Couldn’t start the timer. Check your connection and try again.', 'error');
  } finally { btn.disabled = false; }
});
$('timer-stop').addEventListener('click', () => stop(false));

async function startStudy() {
  watchTimer(me.uid, (t) => { timer = t; renderTimer(); }, (err) => {
    console.error('Timer unavailable', err);
    $('timer').innerHTML = '<p class="timer-note">The study timer isn’t available right now. Reload to try again.</p>';
  });
  try { sessions = await loadSessions(me.uid); }
  catch (err) { console.error('Could not load study sessions', err); sessions = []; }
  renderStudy();
}

async function refreshRequests() {
  requests = await loadSwapPosts(me);
  renderAll();
}

$('need-more').addEventListener('click', () => { showAll = !showAll; renderSwaps(); });

// After "Done": a quick, private 1 to 5 star rating (Skip is fine). Same pop-up as after calls.
function askSwapRating(id) {
  askRating({
    title: 'How did this swap go?',
    body: 'Your rating is private. Nobody else sees it. It helps us make StudySwap better.',
    legend: 'Rate the swap from 1 to 5 stars',
    hint: 'Did someone make you uncomfortable? Use Report on their profile or in the chat, so a StudySwap admin sees it.',
    extras: true,   // "Could you explain it now?" + "My partner didn't show up"
    send: (stars, note, extra) => sendSwapFeedback(me, id, stars, note, extra),
    thanks: 'Thanks! Did you help them back yet? A swap goes both ways: tick it in your chat.'
  });
}

$('mine-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-status]');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  const status = btn.dataset.status;
  try {
    await setRequestStatus(btn.dataset.id, status);
    await refreshRequests();
    toast('renew' in btn.dataset ? `Renewed. Classmates can see it for ${POST_DAYS} more days.`
      : { solved: 'Marked as done. Nice work!', closed: 'Swap post closed.', open: 'Your swap post is open again.' }[status], 'success');
    if (status === 'solved') askSwapRating(btn.dataset.id);
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    toast('Couldn’t update that. Check your internet connection and try again.', 'error');
  }
});

// Pause all / Resume all (exams, vacation): open posts become 'paused' (hidden), and back
$('pause-all').addEventListener('click', async () => {
  const btn = $('pause-all');
  const openMine = requests.filter((r) => r.uid === me.uid && r.status === 'open' && !isStale(r));
  const target = openMine.length ? openMine : requests.filter((r) => r.uid === me.uid && r.status === 'paused');
  const next = openMine.length ? 'paused' : 'open';
  btn.disabled = true;
  try {
    for (const r of target) await setRequestStatus(r.id, next);
    await refreshRequests();
    toast(next === 'paused' ? 'Your posts are paused. Nobody sees them until you press Resume all.' : 'Your posts are back.', 'success');
  } catch (err) {
    console.error(err);
    toast('Couldn’t update your posts. Check your internet connection and try again.', 'error');
  } finally { btn.disabled = false; }
});

// Share a swap post: a short message + the StudySwap link (the phone's share menu, or copy)
async function shareText(text) {
  const url = location.origin + '/welcome.html';
  try {
    if (navigator.share) { await navigator.share({ title: 'StudySwap', text, url }); return; }
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast('Copied. Paste it in your class group chat or send it to a friend.', 'success');
  } catch (err) { if (err && err.name !== 'AbortError') toast('Couldn’t share. Copy the link from your address bar instead.', 'error'); }
}
export { shareText };

// Helping hours log (for service hours like National Honor Society): your "Helping someone"
// study timer sessions as a CSV file. Self-reported: it's what you timed, not checked by anyone.
$('hours-export').addEventListener('click', () => {
  const helping = (sessions || []).filter((x) => x.kind === 'helping').sort((a, b) => a.startMs - b.startMs);
  if (!helping.length) { toast('No helping time yet. Start the study timer and pick “Helping someone” when you help a classmate.', 'info'); return; }
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const total = helping.reduce((n, x) => n + (x.minutes || 0), 0);
  const rows = [['Date', 'Topic', 'Minutes'], ...helping.map((x) => [new Date(x.startMs).toLocaleDateString('en-US'), x.topic, x.minutes]),
    [], ['Total hours', '', (total / 60).toFixed(2)],
    [`Self-reported with the StudySwap study timer by ${me.first} ${me.last} (${me.school}). Not verified by StudySwap.`]];
  const blob = new Blob([rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'studyswap-helping-hours.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(`Downloaded: ${(total / 60).toFixed(1)} hours of helping. Ask your adviser if they accept it.`, 'success');
});

// Accept swap / Suggest swap / Swap / Report
async function connect(btn, them, topic) {
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    const myCard = { firstName: me.first, lastInitial: (me.last || '').charAt(0), avatarColor: profile.avatarColor };
    const res = await requestConnection(me, myCard, them, topic);
    const name = shortName(them);
    // Either way there's now a connection with them, so stop suggesting them
    taken.add(them.uid);
    renderAll();
    if (res.sent) { toast(`Swap request sent to ${name}. When they accept, you can chat.`, 'success'); return; }
    toast(res.already === 'accepted' ? `You’re already connected with ${name}. Find them in Connections.`
      : res.already === 'pending' ? `There’s already a request between you and ${name}. Check Connections.`
        : `${name} isn’t available to connect right now.`, 'info');
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    toast('Couldn’t send the request. Check your internet connection and try again.', 'error');
  }
}
document.addEventListener('click', (e) => {
  const swap = e.target.closest('[data-swap]');
  const report = e.target.closest('[data-report]');
  const hide = e.target.closest('[data-hide-swap]');
  const share = e.target.closest('[data-share-post]');
  if (!me || !profile) return;
  if (hide) {
    const uid = hide.dataset.hideSwap;
    store.set('studyswap-hide-swaps', [...notInterested(), uid].join(','));
    renderAll();
    toast('Hidden from your suggestions.', 'info', { action: 'Undo', onAction: () => { store.set('studyswap-hide-swaps', notInterested().filter((x) => x !== uid).join(',')); renderAll(); } });
    return;
  }
  if (share) {
    const r = requests.find((x) => x.id === share.dataset.sharePost);
    if (r) shareText(`I need help with ${r.topic} and can help with ${(r.offers || []).join(', ')}. Swap with me on StudySwap!`);
    return;
  }
  if (swap) {
    const post = requests.find((r) => r.id === swap.dataset.post);
    const list = post ? swapsFor(postSides(post)) : swaps;
    const m = list.find((x) => x.uid === swap.dataset.swap);
    if (m) connect(swap, cardOf(m), `Swap: ${m.get.need} / ${m.give.need}`);
  }
  if (report) {
    const m = swaps.find((x) => x.uid === report.dataset.report);
    if (m) {
      const target = m.post ? { uid: m.uid, type: 'request', id: m.post.id, card: cardOf(m) } : { uid: m.uid, type: 'user', id: m.uid, card: cardOf(m) };
      openReport(me, target, shortName(m), report);
    }
  }
});
document.addEventListener('studyswap:blocked', (e) => { hidden.add(e.detail.uid); if (me && profile) renderAll(); });

async function start(detail) {
  me = detail;
  try {
    let blocks, conns;
    [profile, requests, classmates, wants, blocks, conns] = await Promise.all([
      loadMine(me.uid),
      loadSwapPosts(me),
      loadPeople(me),
      loadWants(me).catch(() => new Map()),
      loadBlocks(me.uid).catch(() => ({ hidden: new Set() })),
      loadConnections(me.uid).catch(() => [])
    ]);
    hidden = blocks.hidden;
    taken = new Set(conns.map((c) => otherOf(c, me.uid)));
    renderAll();
    if (location.hash === '#topics') { history.replaceState(null, '', location.pathname); showTopics(); }
    startStudy();
  } catch (err) {
    console.error('Could not load Home', err);
    $('home-requests').innerHTML = '<p class="empty-note">Couldn’t load this. Check your connection and reload.</p>';
    $('mine-list').innerHTML = '<li class="empty-note">Couldn’t load your swap posts. Check your connection and reload.</li>';
    $('road-empty').innerHTML = '<p>Couldn’t load your roadmap. Check your connection and reload.</p>';
  }
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });

// The "Calendar" card: this week + your next call (js/calendar-ui.js)
mountCalendarPreview($('go-cal'));
