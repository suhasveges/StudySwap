// The Profile page, for anyone you can find (your school, or "Anywhere" at your level) and your connections.
//   profile.html          = your own profile (Edit profile, Privacy settings)
//   profile.html?u=<uid>  = a classmate's profile, showing only what their privacy choices allow.
// The main button depends on how you know each other:
//   connected -> Message, not connected -> Connect, they asked you -> Accept / Decline,
//   you asked them -> Request sent (Cancel). Report and Block are always there.
import { loadMine, loadPublicProfile, paintAvatar } from './profile-data.js';
import {
  loadConnectionWith, loadConnections, requestConnection, answerConnection, removeConnection, loadBlocks
} from './social.js';
import { loadSwapPosts, findsAnywhere, findSwaps, swapRows, isSwap, isStale, LEVELS, shortName, initialsOf, sidesOf, paired, levelOk, levelLabel, levelTag } from './requests.js';
import { openReport, confirmBlock, confirmAction } from './safety-ui.js';
import { gradeLabel } from './grades.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const LOCK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
const locked = (what) => `<p class="pf-locked">${LOCK}<span>${esc(what)} only for connections.</span></p>`;
// list = [{ t, lv }]: each chip shows the topic and its level
const chips = (list, cls, empty) => list.length ? list.map(({ t, lv }) => `<span class="${cls}">${esc(t)}${levelTag(lv, esc)}</span>`).join('') : `<span class="empty-note">${empty}</span>`;

let me = null, person = null, conn = null, swap = null, mine = null;
const viewing = new URLSearchParams(location.search).get('u');

function cardOf(p) { return { uid: p.uid, firstName: p.firstName, lastInitial: p.lastInitial || '', avatarColor: p.avatarColor || 'blue' }; }

function renderHero(p, self) {
  const name = shortName(p);
  document.title = (self ? 'Your profile' : name) + ' | StudySwap';
  $('pf-name').textContent = self ? `${name} (you)` : name;
  $('pf-avatar').textContent = initialsOf(p);
  $('pf-avatar').className = 'avatar avatar--lg av-' + (p.avatarColor || 'blue');
  paintAvatar($('pf-avatar'), p.photo);   // their photo, if they have one and you're allowed to see it
  $('pf-cover').setAttribute('data-cover', p.cover || 'graph');
  $('pf-sub').textContent = [LEVELS[p.level], gradeLabel(p.level, p.grade), p.school].filter(Boolean).join(', ');
}

function renderBody(p, self) {
  // About: the bio (hidden from non-connections if they chose "Only people I've connected with").
  // Headline and courses were removed from Edit profile (PR #32), so they aren't shown.
  if (p.moreLocked) $('pf-about').innerHTML = locked('Their bio is');
  else {
    const bio = (p.more && p.more.bio) || '';
    $('pf-about').innerHTML = bio ? `<p class="profile-bio">${esc(bio)}</p>`
      : `<span class="empty-note">${self ? 'No bio yet. <a class="text-link" href="settings.html#profile">Write one</a>' : 'No bio yet.'}</span>`;
  }
  // Wants help with
  $('want-title').textContent = self ? 'Topics I want help with' : 'Wants help with';
  // A note under the title on your own profile, so this card lines up with "Topics I can help with"
  $('pf-wants-note').textContent = self ? 'Mutual swaps are built from these.' : '';
  $('pf-wants-note').hidden = !self;
  $('pf-wants').innerHTML = p.wantsLocked ? locked('Topics they want help with are')
    : chips(paired(p.wants, p.wantLevels), 'chip chip--want', self ? 'None yet. <a class="text-link" href="index.html#topics">Add topics</a>' : 'None listed');
  // Can help with (flip cards on your own profile, chips on others)
  const skills = paired(p.skills, p.skillLevels);
  $('know-title').textContent = self ? 'Topics I can help with' : 'Can help with';
  $('pf-skills-note').textContent = self ? (findsAnywhere(me) ? 'Students at your school, and at your level at other schools in your country, can find you for these.' : 'Classmates at your school can find you for these.') : '';
  $('pf-skills-note').hidden = !self;
  if (self) {
    $('pf-skills').innerHTML = skills.length ? skills.map(({ t, lv }) => `
      <div class="flip" tabindex="0" aria-label="${esc(t)}${levelOk(lv) ? ', up to ' + esc(levelLabel(lv)) + ' level' : ''}. ${p.suggest !== false ? 'Shown in mutual swap suggestions' : 'Swap suggestions are off'}.">
        <div class="flip-inner">
          <div class="flip-face flip-front">
            <span class="flip-topic">${esc(t)}</span>
            <span class="flip-course">${levelOk(lv) ? 'Up to ' + esc(levelLabel(lv)) : 'You can help'}</span>
            <svg class="flip-corner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/></svg>
          </div>
          <div class="flip-face flip-back"><strong>${p.suggest !== false ? 'Visible' : 'Hidden'}</strong><span>${p.suggest !== false ? 'in mutual swap suggestions' : 'You turned off swap suggestions'}</span></div>
        </div>
      </div>`).join('') : '<span class="empty-note">None yet. <a class="text-link" href="index.html#topics">Add topics</a></span>';
    $('pf-skills-hint').hidden = !skills.length;
  } else {
    $('pf-skills').className = 'chips';
    $('pf-skills').innerHTML = chips(skills, 'chip', 'None listed');
  }
}

// ---------- The buttons ----------
function actionsHtml() {
  if (!conn) return `<button class="btn btn--primary" type="button" data-silent data-act="connect">Connect</button>`;
  const iAsked = conn.requester === me.uid;
  if (conn.status === 'accepted') {
    return `<a class="btn btn--primary" href="connections.html?c=${encodeURIComponent(conn.id)}">Message</a>`
      + `<button class="btn btn--ghost" type="button" data-silent data-act="remove">Remove</button>`;
  }
  if (iAsked) {   // pending, or declined (they aren't told, so it still looks "sent")
    return `<button class="btn btn--secondary" type="button" disabled>Request sent</button>`
      + `<button class="btn btn--ghost" type="button" data-silent data-act="cancel">Cancel request</button>`;
  }
  if (conn.status === 'pending') {
    return `<button class="btn btn--primary" type="button" data-silent data-act="accept">Accept</button>`
      + `<button class="btn btn--ghost" type="button" data-silent data-act="decline">Decline</button>`;
  }
  return `<button class="btn btn--primary" type="button" data-silent data-act="reconnect">Connect</button>`;   // you declined them earlier
}

function statusText() {
  if (!conn) return '';
  if (conn.status === 'accepted') return 'You’re connected' + (conn.topic ? ` · about ${conn.topic}` : '');
  if (conn.requester === me.uid) return 'Waiting for them to accept';
  if (conn.status === 'pending') return `${person.firstName} wants to study together` + (conn.topic ? ` · about ${conn.topic}` : '');
  return '';
}

function renderActions() {
  const box = $('pf-actions');
  box.innerHTML = actionsHtml() + `
    <span class="pf-safety">
      <button class="report" type="button" data-silent data-act="report">Report</button>
      <button class="report" type="button" data-silent data-act="block">Block</button>
    </span>`;
  const st = statusText();
  $('pf-status').hidden = !st;
  $('pf-status').textContent = st;
}

function renderSwap() {
  $('pf-swap-card').hidden = !swap;
  if (swap) $('pf-swap').innerHTML = swapRows(swap, esc);
}

async function refresh(reloadProfile) {
  conn = await loadConnectionWith(me.uid, person.uid);
  if (reloadProfile) {   // accepting can unlock the "connections only" parts
    const fresh = await loadPublicProfile(person.uid);
    if (fresh) { person = fresh; renderHero(person, false); renderBody(person, false); }
  }
  renderActions();
}

$('pf-actions').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled || !person) return;
  const act = btn.dataset.act;
  const name = shortName(person);
  if (act === 'report') { openReport(me, { uid: person.uid, type: 'user', id: person.uid, card: cardOf(person) }, name, btn); return; }
  if (act === 'block') {
    if (await confirmBlock(me, cardOf(person), name, btn)) showMissing();
    return;
  }
  btn.disabled = true;
  try {
    if (act === 'connect' || act === 'reconnect') {
      if (act === 'reconnect') await removeConnection(conn.id);
      const myCard = { firstName: me.first, lastInitial: (me.last || '').charAt(0), avatarColor: mine.avatarColor };
      const topic = swap ? `${swap.give.need} ⇄ ${swap.get.need}` : '';
      const res = await requestConnection(me, myCard, cardOf(person), topic);
      toast(res.sent ? `Request sent to ${name}. When they accept, you can chat.` : `There’s already a request between you and ${name}.`, res.sent ? 'success' : 'info');
      await refresh(false);
    } else if (act === 'accept' || act === 'decline') {
      await answerConnection(conn.id, act === 'accept');
      toast(act === 'accept' ? `You’re connected with ${name}. Say hi in Connections.` : 'Request declined. They aren’t told.', 'success');
      await refresh(act === 'accept');
    } else if (act === 'cancel') {
      await removeConnection(conn.id);
      toast('Request canceled.', 'success');
      await refresh(false);
    } else if (act === 'remove') {
      btn.disabled = false;
      if (!(await confirmAction({ title: `Remove ${name}?`, body: `Your chat with ${name} ends. They aren’t told, and you can connect again later.`, yes: 'Remove', danger: true }, btn))) return;
      await removeConnection(conn.id);
      toast(`${name} was removed.`, 'success');
      await refresh(true);
    }
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    toast('That didn’t work. Check your internet connection and try again.', 'error');
  }
});

function showMissing() {
  $('pf-layout').hidden = true;
  $('pf-missing').hidden = false;
  document.title = 'Profile not available | StudySwap';
}

// ---------- Start ----------
async function showSelf() {
  const d = await loadMine(me.uid);
  mine = d;
  const p = {
    uid: me.uid, firstName: me.first, lastInitial: (me.last || '').charAt(0), level: me.levelKey, grade: me.grade, school: me.school,
    avatarColor: d.avatarColor, photo: d.photo, cover: d.cover, skills: d.skills, skillLevels: d.skillLevels, suggest: d.suggest,
    more: { bio: d.bio }, wants: d.wants, wantLevels: d.wantLevels
  };
  renderHero(p, true);
  renderBody(p, true);
  const conns = await loadConnections(me.uid).catch(() => []);
  const n = conns.filter((c) => c.status === 'accepted').length;
  $('pf-status').hidden = false;
  $('pf-status').innerHTML = `<a class="text-link" href="connections.html"><strong>${n}</strong> ${n === 1 ? 'connection' : 'connections'}</a>`;
  $('pf-actions').innerHTML = '<a class="btn btn--ghost" href="settings.html#privacy">Privacy settings</a><a class="btn btn--secondary" href="settings.html#profile">Edit profile</a>';
  $('pf-privacy-card').hidden = false;
  $('pf-privacy').textContent = (d.profileVis === 'connections'
    ? 'Classmates you aren’t connected with see your name, school and the topics you can help with. Your connections see everything.'
    : (findsAnywhere(me) ? 'Students at your school, and students at your level at other schools in your country, can see your profile.' : 'Students at your school can see your profile.'))
    + ' Change this with “Where to find swaps” in Privacy settings.'
    + (d.photo ? (d.photoVis === 'class' ? ' Your photo is visible to your school.' : ' Only your connections see your photo.') : '')
    + ' Your email and birthdate always stay private.';
}

async function showOther(uid) {
  const [p, blocks, d] = await Promise.all([
    loadPublicProfile(uid),
    loadBlocks(me.uid).catch(() => ({ hidden: new Set() })),
    loadMine(me.uid)
  ]);
  mine = d;
  // The Security Rules decide who I can see (my school, Anywhere at my level, or my connections)
  if (!p || blocks.hidden.has(uid)) { showMissing(); return; }
  person = p;
  renderHero(p, false);
  renderBody(p, false);
  // Is this a mutual swap? (same rules as Home)
  const posts = await loadSwapPosts(me).catch(() => []);
  const open = posts.filter((r) => r.status === 'open' && isSwap(r) && !isStale(r));
  const myPosts = open.filter((r) => r.uid === me.uid);
  swap = findSwaps(sidesOf(d, myPosts), open.filter((r) => r.uid === uid), [{ ...p, suggest: true }], new Map([[uid, paired(p.wants, p.wantLevels)]]))[0] || null;
  renderSwap();
  await refresh(false);
}

async function start(detail) {
  me = detail;
  try {
    if (!viewing || viewing === me.uid) await showSelf();
    else await showOther(viewing);
  } catch (err) {
    console.error('Could not load this profile', err);
    $('pf-about').innerHTML = '<span class="empty-note">Couldn’t load this. Check your connection and reload.</span>';
    $('pf-wants').innerHTML = '';
    $('pf-skills').innerHTML = '';
  }
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
