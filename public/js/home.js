// Home: real help requests at your school, your own requests, helper suggestions,
// and how many classmates are asking about each topic you can teach.
import { loadMine } from './profile-data.js';
import {
  loadSchoolRequests, loadSchoolProfiles, setRequestStatus, findHelpers, matchReason,
  initialsOf, shortName, timeAgo, LEVELS
} from './requests.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
let me = null, profile = null, requests = [], classmates = [];

function bestMatch(topic) {
  for (const s of profile.skills) { const r = matchReason(s, topic); if (r) return s; }
  return '';
}

function renderRequests() {
  const others = requests.filter((r) => r.uid !== me.uid && r.status === 'open')
    .map((r) => ({ ...r, match: bestMatch(r.topic) }))
    .sort((a, b) => Number(!!b.match) - Number(!!a.match));
  const box = $('home-requests');
  box.innerHTML = others.length ? others.slice(0, 6).map((r) => `
    <article class="req card--action">
      <div class="person">
        <span class="avatar av-${esc(r.avatarColor || 'blue')}" aria-hidden="true">${esc(initialsOf(r))}</span>
        <div>
          <p class="person-name">${esc(shortName(r))}</p>
          <p class="person-sub">${esc(LEVELS[r.level] || '')}, ${esc(timeAgo(r.createdAt))}</p>
        </div>
      </div>
      ${(r.course || r.deadline) ? `<div class="chips">${r.course ? `<span class="chip">${esc(r.course)}</span>` : ''}${r.deadline ? `<span class="chip chip--due">Before ${esc(r.deadline)}</span>` : ''}</div>` : ''}
      <h3 class="req-topic">${esc(r.topic)}</h3>
      ${r.details ? `<p class="req-text">${esc(r.details)}</p>` : ''}
      ${r.match ? `<p class="req-match">Matches “${esc(r.match)}”, a topic you can help with</p>` : ''}
      <div class="req-foot">
        <button class="btn btn--secondary btn--sm" type="button" data-toast="Offering help arrives with connections in the next update.">Offer to help</button>
        <button class="report" type="button" data-toast="Reporting arrives with the next update. If you feel unsafe, tell a trusted adult now.">Report</button>
      </div>
    </article>`).join('')
    : '<p class="empty-note">No open requests at your school right now. When classmates ask for help, they’ll show up here.</p>';
}

const STATUS = {
  open: ['status--waiting', 'Waiting for a helper'],
  solved: ['status--done', 'Solved'],
  closed: ['', 'Closed']
};
function renderMine() {
  const mine = requests.filter((r) => r.uid === me.uid)
    .sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open'));
  const open = mine.filter((r) => r.status === 'open').length;
  $('stat-open').textContent = open;
  $('stat-open-label').textContent = open === 1 ? 'open request' : 'open requests';
  $('mine-list').innerHTML = mine.length ? mine.slice(0, 8).map((r) => {
    const [cls, label] = STATUS[r.status] || STATUS.closed;
    const sub = [r.course, (r.course ? 'posted ' : 'Posted ') + timeAgo(r.createdAt), r.deadline ? 'before ' + r.deadline : ''].filter(Boolean).join(', ');
    const actions = r.status === 'open'
      ? `<button class="btn btn--ghost" type="button" data-silent data-status="solved" data-id="${esc(r.id)}">Mark solved</button><button class="btn btn--ghost" type="button" data-silent data-status="closed" data-id="${esc(r.id)}">Close</button>`
      : `<button class="btn btn--ghost" type="button" data-silent data-status="open" data-id="${esc(r.id)}">Reopen</button>`;
    return `<li class="mine-row">
      <div>
        <p class="mine-topic">${esc(r.topic)}</p>
        <p class="mine-sub">${esc(sub)}.</p>
        <span class="status ${cls}"><span class="status-dot" aria-hidden="true"></span>${label}</span>
      </div>
      <div class="req-actions">${actions}</div>
    </li>`;
  }).join('') : '<li class="empty-note">You haven’t asked for help yet. <a class="text-link" href="help.html">Ask for help</a></li>';
}

function renderHelpers() {
  const latest = requests.find((r) => r.uid === me.uid && r.status === 'open');
  const box = $('home-helpers');
  if (!latest) {
    $('helpers-title').textContent = 'Who might help';
    box.innerHTML = '<p class="empty-note">Post a request and we’ll suggest students at your school who listed that topic.</p>';
    return;
  }
  $('helpers-title').textContent = 'Who might help with ' + latest.topic;
  const list = findHelpers(classmates, latest.topic);
  box.innerHTML = list.length ? list.map((p) => `
    <div class="helper">
      <span class="avatar av-${esc(p.avatarColor || 'blue')}" aria-hidden="true">${esc(initialsOf(p))}</span>
      <div>
        <p class="person-name">${esc(shortName(p))}</p>
        <p class="helper-why">${esc(p.reason)}</p>
      </div>
    </div>`).join('')
    : '<p class="empty-note">No one at your school has listed this topic yet. Your request is still visible to everyone at your school.</p>';
}

function renderTeach() {
  const box = $('teach-grid');
  const open = requests.filter((r) => r.uid !== me.uid && r.status === 'open');
  box.innerHTML = profile.skills.length ? profile.skills.map((s) => {
    const n = open.filter((r) => matchReason(s, r.topic)).length;
    const asking = n === 1 ? 'classmate asking' : 'classmates asking';
    return `<div class="flip" tabindex="0" aria-label="${esc(s)}. ${n} ${asking}.">
      <div class="flip-inner">
        <div class="flip-face flip-front">
          <span class="flip-topic">${esc(s)}</span>
          <span class="flip-course">You can help</span>
          <svg class="flip-corner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/></svg>
        </div>
        <div class="flip-face flip-back"><strong>${n}</strong><span>${asking}</span></div>
      </div>
    </div>`;
  }).join('') : '<p class="empty-note">Add topics you’re good at in <a class="text-link" href="settings.html#profile">Settings</a>, and we’ll show how many classmates are asking.</p>';
  $('teach-hint').hidden = !profile.skills.length;
}

function renderAll() { renderRequests(); renderMine(); renderHelpers(); renderTeach(); }

async function refreshRequests() {
  requests = await loadSchoolRequests(me.school);
  renderAll();
}

$('mine-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-status]');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  const status = btn.dataset.status;
  try {
    await setRequestStatus(btn.dataset.id, status);
    await refreshRequests();
    toast({ solved: 'Marked as solved. Nice work!', closed: 'Request closed.', open: 'Request reopened.' }[status], 'success');
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    toast('Couldn’t update that request. Check your internet connection and try again.', 'error');
  }
});

async function start(detail) {
  me = detail;
  try {
    [profile, requests, classmates] = await Promise.all([
      loadMine(me.uid),
      loadSchoolRequests(me.school),
      loadSchoolProfiles(me.school, me.uid)
    ]);
    renderAll();
  } catch (err) {
    console.error('Could not load requests', err);
    ['home-requests', 'home-helpers'].forEach((id) => { $(id).innerHTML = '<p class="empty-note">Couldn’t load this. Check your connection and reload.</p>'; });
    $('mine-list').innerHTML = '<li class="empty-note">Couldn’t load your requests. Check your connection and reload.</li>';
    $('teach-grid').innerHTML = '';
  }
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
