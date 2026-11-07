// Home: two real lists from your school, plus quick links.
//   "Classmates who need help": every open request at your school.
//      Swap first (you know their topic AND they know one you want help with),
//      then "You can tutor" (you know their topic), then everything else.
//   "My questions": your requests, with classmates who could help right under each one.
//   "Skills roadmap" (3D cubes, drawn by js/ui.js), two views:
//      I'm learning: topics you want help with + topics you asked about.
//         Solved = done, asked and waiting = in progress, not asked yet = up next.
//      I can teach: your "can help with" topics, and who's asking about each right now.
//   "Learning hours" + "Time by subject": your real study time from the study timer
//      (js/sessions.js). Charts are drawn by js/ui.js.
import { loadMine } from './profile-data.js';
import {
  loadSchoolRequests, loadSchoolProfiles, setRequestStatus, findHelpers, matchReason,
  initialsOf, shortName, timeAgo, LEVELS
} from './requests.js';
import { requestConnection, loadBlocks, loadConnections } from './social.js';
import { openReport } from './safety-ui.js';
import { watchTimer, startTimer, stopTimer, deleteSession, loadSessions, MAX_MINUTES, KINDS } from './sessions.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k, opts) => (window.StudySwapToast || (() => {}))(m, k, opts);
const SHOW = 6;   // requests shown before "Show all"
let me = null, profile = null, requests = [], classmates = [], hidden = new Set(), showAll = false;
const visible = (uid) => !hidden.has(uid);
const cardOf = (p) => ({ uid: p.uid, firstName: p.firstName, lastInitial: p.lastInitial || '', avatarColor: p.avatarColor || 'blue' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Which of my topics matches theirs? '' if none.
function iKnow(topic) {
  for (const s of profile.skills) if (matchReason(s, topic)) return s;
  return '';
}

// What I want help with: "Topics I want help with" from Settings, plus my open requests.
function myNeeds() {
  const mine = requests.filter((r) => r.uid === me.uid && r.status === 'open').map((r) => r.topic);
  const seen = new Set();
  return [...(profile.wants || []), ...mine].filter((t) => {
    const k = String(t).toLowerCase().trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Can this classmate help me back? Returns { skill, need } or null.
function theyCanHelpMe(uid, needs) {
  const p = classmates.find((x) => x.uid === uid);
  if (!p) return null;
  for (const need of needs) {
    for (const skill of p.skills || []) if (matchReason(skill, need)) return { skill, need };
  }
  return null;
}

// kind: 'swap' (help each other), 'tutor' (you can help), 'open' (anyone can offer)
function classmateRequests() {
  const needs = myNeeds();
  const rank = { swap: 0, tutor: 1, open: 2 };
  return requests.filter((r) => r.uid !== me.uid && r.status === 'open' && visible(r.uid))
    .map((r) => {
      const know = iKnow(r.topic);
      const back = know ? theyCanHelpMe(r.uid, needs) : null;
      return { ...r, know, back, kind: back ? 'swap' : know ? 'tutor' : 'open' };
    })
    .sort((a, b) => rank[a.kind] - rank[b.kind]);
}

function reasonLine(r) {
  if (r.kind === 'swap') return `<p class="req-why"><span class="badge badge--swap">Swap</span> You know “${esc(r.know)}”, and they can help you with “${esc(r.back.need)}”.</p>`;
  if (r.kind === 'tutor') return `<p class="req-why"><span class="badge">You can tutor</span> You know “${esc(r.know)}”.</p>`;
  return '';
}

function renderRequests() {
  const box = $('home-requests');
  const list = classmateRequests();
  const canHelp = list.filter((r) => r.kind !== 'open').length;
  $('go-need').textContent = list.length
    ? (canHelp ? `${plural(canHelp, 'classmate', 'classmates')} you can help` : plural(list.length, 'classmate needs help', 'classmates need help'))
    : 'See who needs help';

  const hint = $('need-hint');
  hint.hidden = profile.skills.length > 0;
  hint.innerHTML = 'Tip: add topics you’re good at in <a class="text-link" href="settings.html#profile">Settings</a> so we can show which requests you can help with.';

  const shown = showAll ? list : list.slice(0, SHOW);
  box.innerHTML = shown.length ? shown.map((r) => `
    <article class="req card--action${r.kind === 'swap' ? ' req--swap' : ''}">
      <div class="person">
        <span class="avatar av-${esc(r.avatarColor || 'blue')}" aria-hidden="true">${esc(initialsOf(r))}</span>
        <div>
          <p class="person-name">${esc(shortName(r))}</p>
          <p class="person-sub">${esc(LEVELS[r.level] || '')}, ${esc(timeAgo(r.createdAt))}</p>
        </div>
      </div>
      <h3 class="req-topic">${esc(r.topic)}</h3>
      ${r.deadline ? `<p class="req-text">Needs it before ${esc(r.deadline)}</p>` : ''}
      ${reasonLine(r)}
      <div class="req-foot">
        <button class="btn btn--${r.kind === 'open' ? 'secondary' : 'primary'} btn--sm" type="button" data-silent data-offer="${esc(r.id)}">Offer to help</button>
        <button class="report" type="button" data-silent data-report="${esc(r.id)}">Report</button>
      </div>
    </article>`).join('')
    : '<p class="empty-note">Nobody at your school needs help right now. Check back later!</p>';

  const more = $('need-more');
  more.hidden = list.length <= SHOW;
  more.textContent = showAll ? 'Show fewer' : `Show all ${list.length}`;
}

const STATUS = {
  open: ['status--waiting', 'Waiting for a helper'],
  solved: ['status--done', 'Solved'],
  closed: ['', 'Closed']
};

function helpersFor(topic) {
  const list = findHelpers(classmates.filter((p) => visible(p.uid)), topic, 2);
  if (!list.length) return '<p class="mine-help">No one has listed this topic yet. Everyone at your school can still see it.</p>';
  return `<p class="mine-help">Classmates who could help:</p>` + list.map((p) => `
    <div class="helper">
      <span class="avatar avatar--sm av-${esc(p.avatarColor || 'blue')}" aria-hidden="true">${esc(initialsOf(p))}</span>
      <div class="grow">
        <p class="person-name">${esc(shortName(p))}</p>
        <p class="helper-why">${esc(p.reason)}</p>
      </div>
      <button class="btn btn--secondary btn--sm" type="button" data-silent data-ask="${esc(p.uid)}" data-topic="${esc(topic)}" aria-label="Ask ${esc(shortName(p))} for help">Ask</button>
    </div>`).join('');
}

function renderMine() {
  const mine = requests.filter((r) => r.uid === me.uid)
    .sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open'));
  $('mine-list').innerHTML = mine.length ? mine.slice(0, 5).map((r) => {
    const [cls, label] = STATUS[r.status] || STATUS.closed;
    const open = r.status === 'open';
    const actions = open
      ? `<button class="btn btn--ghost" type="button" data-silent data-status="solved" data-id="${esc(r.id)}">It’s solved</button><button class="btn btn--ghost" type="button" data-silent data-status="closed" data-id="${esc(r.id)}">Close</button>`
      : `<button class="btn btn--ghost" type="button" data-silent data-status="open" data-id="${esc(r.id)}">Ask again</button>`;
    return `<li class="mine-row">
      <div class="mine-main">
        <p class="mine-topic">${esc(r.topic)}</p>
        <span class="status ${cls}"><span class="status-dot" aria-hidden="true"></span>${label}</span>
      </div>
      <div class="req-actions">${actions}</div>
      ${open ? `<div class="mine-helpers">${helpersFor(r.topic)}</div>` : ''}
    </li>`;
  }).join('') : '<li class="empty-note">You haven’t asked anything yet.<br><a class="btn btn--primary btn--sm mine-cta" href="help.html">Ask for help</a></li>';
}

// ---------- Skills roadmap ----------
const key = (t) => String(t || '').toLowerCase().trim();
const names = (list) => list.slice(0, 3).map((p) => esc(shortName(p))).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
const topicLink = (t) => 'help.html?topic=' + encodeURIComponent(t);

function learnSteps() {
  const mine = requests.filter((r) => r.uid === me.uid);   // newest first
  const topics = new Map();                                 // key -> { n, req }
  for (const r of mine) {
    const k = key(r.topic);
    const had = topics.get(k);
    // an open request wins over older solved/closed ones
    if (!had) topics.set(k, { n: r.topic, req: r });
    else if (r.status === 'open' && had.req.status !== 'open') had.req = r;
  }
  for (const w of profile.wants || []) if (!topics.has(key(w))) topics.set(key(w), { n: w, req: null });

  const others = requests.filter((r) => r.uid !== me.uid && r.status === 'open' && visible(r.uid));
  const steps = [];
  for (const [k, { n, req }] of topics) {
    const status = req ? req.status : '';
    if (status === 'closed' && !(profile.wants || []).some((w) => key(w) === k)) continue;   // you gave up on it
    const helpers = findHelpers(classmates.filter((p) => visible(p.uid)), n, 50);
    const stuck = others.filter((r) => matchReason(r.topic, n)).length;
    const s = status === 'solved' ? 'done' : status === 'open' ? 'current' : 'next';
    steps.push({
      n, s,
      state: { done: 'Solved', current: 'Asked, waiting', next: 'Not asked yet' }[s],
      text: s === 'done' ? 'You marked this solved. Nice work!'
        : s === 'current' ? `You asked ${timeAgo(req.createdAt)}. Everyone at your school can see it.`
          : 'It’s on your list of topics you want help with. Ask when you’re ready.',
      facts: [[helpers.length, helpers.length === 1 ? 'classmate can help' : 'classmates can help'], [stuck, stuck === 1 ? 'classmate also stuck' : 'classmates also stuck']],
      helpers: helpers.length ? `Classmates who know this: <strong>${names(helpers)}</strong>` : 'No one at your school has listed this topic yet.',
      action: s === 'current' ? { href: '#mine-title', text: 'See my question' }
        : s === 'done' ? { href: topicLink(n), text: 'Ask again' }
          : { href: topicLink(n), text: 'Ask for help with this' }
    });
  }
  const order = { done: 0, current: 1, next: 2 };
  return steps.sort((a, b) => order[a.s] - order[b.s]);
}

function teachSteps() {
  const needs = myNeeds();
  const open = requests.filter((r) => r.uid !== me.uid && r.status === 'open' && visible(r.uid));
  return profile.skills.map((skill) => {
    const asking = open.filter((r) => matchReason(skill, r.topic));
    const people = [...new Map(asking.map((r) => [r.uid, r])).values()];
    const swaps = people.filter((r) => theyCanHelpMe(r.uid, needs)).length;
    const n = people.length;
    return {
      n: skill, s: n ? 'current' : 'next',
      state: n ? `${n} asking` : 'No one asking',
      text: n ? 'Classmates at your school need help with this right now.' : 'When a classmate asks about this, they’ll show up here.',
      facts: [[n, n === 1 ? 'classmate asking' : 'classmates asking'], [swaps, swaps === 1 ? 'could help you back' : 'could help you back']],
      helpers: n ? `Asking now: <strong>${names(people)}</strong>`
        : profile.suggest === false ? 'You turned off “Suggest me as a helper” in Settings.' : 'Classmates can find you for this topic.',
      action: n ? { href: '#need-title', text: 'See their requests' } : { href: 'settings.html#profile', text: 'Edit my topics' }
    };
  }).sort((a, b) => Number(b.s === 'current') - Number(a.s === 'current'));
}

function renderRoadmap() {
  if (window.StudySwapRoadmap) window.StudySwapRoadmap.show({ learn: learnSteps(), teach: teachSteps() });
}

function renderAll() { renderRequests(); renderMine(); renderRoadmap(); }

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
  const list = [...(profile.wants || []), ...requests.filter((r) => r.uid === me.uid && r.status === 'open').map((r) => r.topic), ...profile.skills,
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
  requests = await loadSchoolRequests(me.school);
  renderAll();
}

$('need-more').addEventListener('click', () => { showAll = !showAll; renderRequests(); });

$('mine-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-status]');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  const status = btn.dataset.status;
  try {
    await setRequestStatus(btn.dataset.id, status);
    await refreshRequests();
    toast({ solved: 'Marked as solved. Nice work!', closed: 'Question closed.', open: 'Your question is open again.' }[status], 'success');
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    toast('Couldn’t update that. Check your internet connection and try again.', 'error');
  }
});

// Offer to help / Ask / Report
async function connect(btn, them, topic) {
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    const myCard = { firstName: me.first, lastInitial: (me.last || '').charAt(0), avatarColor: profile.avatarColor };
    const res = await requestConnection(me, myCard, them, topic);
    const name = shortName(them);
    if (res.sent) { toast(`Request sent to ${name}. When they accept, you can chat.`, 'success'); btn.textContent = 'Sent'; return; }
    toast(res.already === 'accepted' ? `You’re already connected with ${name}. Find them in My chats.`
      : res.already === 'pending' ? `There’s already a request between you and ${name}. Check Settings > Connections.`
        : `${name} isn’t available to connect right now.`, 'info');
    btn.disabled = false;
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    toast('Couldn’t send the request. Check your internet connection and try again.', 'error');
  }
}
document.addEventListener('click', (e) => {
  const offer = e.target.closest('[data-offer]');
  const ask = e.target.closest('[data-ask]');
  const report = e.target.closest('[data-report]');
  if (!me || !profile) return;
  if (offer) { const r = requests.find((x) => x.id === offer.dataset.offer); if (r) connect(offer, cardOf(r), r.topic); }
  if (ask) { const p = classmates.find((x) => x.uid === ask.dataset.ask); if (p) connect(ask, cardOf(p), ask.dataset.topic || ''); }
  if (report) {
    const r = requests.find((x) => x.id === report.dataset.report);
    if (r) openReport(me, { uid: r.uid, type: 'request', id: r.id, card: cardOf(r) }, shortName(r), report);
  }
});
document.addEventListener('studyswap:blocked', (e) => { hidden.add(e.detail.uid); if (me && profile) renderAll(); });

async function showChatCount() {
  try {
    const n = (await loadConnections(me.uid)).filter((c) => c.status === 'accepted' && visible(c.members.find((m) => m !== me.uid))).length;
    $('go-chat').textContent = n ? `Talk with ${plural(n, 'classmate', 'classmates')}` : 'No chats yet';
  } catch { /* keep the default text */ }
}

async function start(detail) {
  me = detail;
  try {
    let blocks;
    [profile, requests, classmates, blocks] = await Promise.all([
      loadMine(me.uid),
      loadSchoolRequests(me.school),
      loadSchoolProfiles(me.school, me.uid),
      loadBlocks(me.uid).catch(() => ({ hidden: new Set() }))
    ]);
    hidden = blocks.hidden;
    renderAll();
    showChatCount();
    startStudy();
  } catch (err) {
    console.error('Could not load Home', err);
    $('home-requests').innerHTML = '<p class="empty-note">Couldn’t load this. Check your connection and reload.</p>';
    $('mine-list').innerHTML = '<li class="empty-note">Couldn’t load your questions. Check your connection and reload.</li>';
    $('road-empty').innerHTML = '<p>Couldn’t load your roadmap. Check your connection and reload.</p>';
  }
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
