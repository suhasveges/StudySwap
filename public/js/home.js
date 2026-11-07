// Home: two real lists from your school, plus quick links.
//   "Classmates who need help": every open request at your school.
//      Swap first (you know their topic AND they know one you want help with),
//      then "You can tutor" (you know their topic), then everything else.
//   "My questions": your requests, with classmates who could help right under each one.
import { loadMine } from './profile-data.js';
import {
  loadSchoolRequests, loadSchoolProfiles, setRequestStatus, findHelpers, matchReason,
  initialsOf, shortName, timeAgo, LEVELS
} from './requests.js';
import { requestConnection, loadBlocks, loadConnections } from './social.js';
import { openReport } from './safety-ui.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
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

function renderAll() { renderRequests(); renderMine(); }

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
  } catch (err) {
    console.error('Could not load Home', err);
    $('home-requests').innerHTML = '<p class="empty-note">Couldn’t load this. Check your connection and reload.</p>';
    $('mine-list').innerHTML = '<li class="empty-note">Couldn’t load your questions. Check your connection and reload.</li>';
  }
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
