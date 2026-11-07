// Connections page: Connected / Requests / Sent / Recommended, live from Firestore.
//   Recommended = mutual swaps at your school (same rules as Home): you can help them
//   AND they can help you. People you're already connected with (or asked) aren't repeated.
// Every name opens that person's profile (profile.html?u=...).
import { watchConnections, answerConnection, removeConnection, requestConnection, loadBlocks, otherOf } from './social.js';
import { loadMine } from './profile-data.js';
import {
  loadSchoolRequests, loadSchoolProfiles, loadSchoolWants, findSwaps, swapReason, uniqueTopics, isSwap, LEVELS
} from './requests.js';
import { openReport, confirmBlock, confirmAction } from './safety-ui.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const name = (c) => c.firstName + (c.lastInitial ? ' ' + c.lastInitial + '.' : '');
const initials = (c) => ((c.firstName || '?').charAt(0) + (c.lastInitial || '')).toUpperCase();
const profileUrl = (uid) => 'profile.html?u=' + encodeURIComponent(uid);
const MENU_DOTS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

let me = null, mine = null, conns = [], hidden = new Set(), classmates = new Map(), recs = [];
let view = ['connected', 'requests', 'sent', 'recommended'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'connected';

function cardFor(c) {
  const uid = otherOf(c, me.uid);
  return { uid, ...(c.cards && c.cards[uid]) };
}
const coverOf = (uid) => (classmates.get(uid) && classmates.get(uid).cover) || 'graph';
const levelOf = (uid) => (classmates.get(uid) && LEVELS[classmates.get(uid).level]) || '';

function personBlock(p, cls = '') {
  return `<a class="person-link" href="${profileUrl(p.uid)}">
      <span class="conn-avatar ${cls} av-${esc(p.avatarColor || 'blue')}" aria-hidden="true">${esc(initials(p))}</span>
    </a>`;
}

function render() {
  const visible = conns.filter((c) => !hidden.has(otherOf(c, me.uid)));
  const connected = visible.filter((c) => c.status === 'accepted');
  const incoming = visible.filter((c) => c.status === 'pending' && c.addressee === me.uid);
  const sent = visible.filter((c) => c.status !== 'accepted' && c.requester === me.uid);   // declined still looks "sent" (they aren't told)

  $('conn-connected').innerHTML = connected.map((c) => {
    const p = cardFor(c);
    return `<li class="conn-card" data-search="${esc((name(p) + ' ' + (c.topic || '')).toLowerCase())}">
      <div class="conn-cover" data-cover="${esc(coverOf(p.uid))}"></div>
      ${personBlock(p)}
      <a class="conn-name person-link" href="${profileUrl(p.uid)}">${esc(name(p))}</a>
      ${c.topic ? `<p class="conn-why">Connected about <strong>${esc(c.topic)}</strong></p>` : '<p class="conn-why">Study partner</p>'}
      <div class="conn-actions">
        <a class="btn btn--primary btn--sm" href="chat.html?c=${encodeURIComponent(c.id)}">Message</a>
        <a class="btn btn--ghost" href="${profileUrl(p.uid)}">Profile</a>
        <div class="menu-wrap">
          <button class="icon-btn" type="button" data-silent aria-haspopup="menu" aria-expanded="false" aria-label="More options for ${esc(name(p))}" data-cmenu>${MENU_DOTS}</button>
          <div class="menu" role="menu" aria-label="Options for ${esc(name(p))}" hidden>
            <button class="menu-item" role="menuitem" type="button" data-silent data-do="remove" data-id="${esc(c.id)}">Remove connection</button>
            <button class="menu-item" role="menuitem" type="button" data-silent data-do="block" data-id="${esc(c.id)}">Block</button>
            <button class="menu-item menu-item--danger" role="menuitem" type="button" data-silent data-do="report" data-id="${esc(c.id)}">Report</button>
          </div>
        </div>
      </div>
    </li>`;
  }).join('');

  const row = (c, text, actions, ring) => {
    const p = cardFor(c);
    return `<li class="req-row" data-search="${esc((name(p) + ' ' + (c.topic || '')).toLowerCase())}">
      ${ring ? `<span class="ring-av">${personBlock(p, 'conn-avatar--sm')}</span>` : personBlock(p, 'conn-avatar--sm')}
      <div class="req-row-text">
        <p>${text(`<a class="person-link" href="${profileUrl(p.uid)}"><strong>${esc(name(p))}</strong></a>`)}</p>
        ${c.topic ? `<p class="person-sub">About ${esc(c.topic)}</p>` : ''}
      </div>
      ${actions}
    </li>`;
  };
  $('conn-requests').innerHTML = incoming.map((c) => row(c, (n) => `${n} wants to study together`, `
      <div class="row row--tight">
        <button class="btn btn--primary btn--sm" type="button" data-silent data-do="accept" data-id="${esc(c.id)}">Accept</button>
        <button class="btn btn--ghost" type="button" data-silent data-do="decline" data-id="${esc(c.id)}">Decline</button>
      </div>`, true)).join('');
  $('conn-sent').innerHTML = sent.map((c) => row(c, (n) => `You asked ${n} to study together`,
    `<button class="btn btn--ghost" type="button" data-silent data-do="cancel" data-id="${esc(c.id)}">Cancel request</button>`)).join('');

  // Recommended: mutual swaps, minus anyone you already have a connection (or request) with
  const taken = new Set(conns.map((c) => otherOf(c, me.uid)));
  const shownRecs = recs.filter((m) => !taken.has(m.uid) && !hidden.has(m.uid));
  $('conn-recommended').innerHTML = shownRecs.map((m) => `
    <li class="conn-card conn-card--rec" data-search="${esc((name(m) + ' ' + m.give.need + ' ' + m.get.need).toLowerCase())}">
      <div class="conn-cover" data-cover="${esc(coverOf(m.uid))}"></div>
      ${personBlock(m)}
      <a class="conn-name person-link" href="${profileUrl(m.uid)}">${esc(name(m))}</a>
      <p class="conn-level">${esc(LEVELS[m.level] || levelOf(m.uid))}</p>
      <p class="conn-swap"><span class="badge badge--swap">${m.post ? 'Swap post' : 'Profile topics'}</span></p>
      <p class="conn-why">${esc(swapReason(m))}</p>
      <div class="conn-actions">
        <button class="btn btn--primary btn--sm" type="button" data-silent data-connect="${esc(m.uid)}">Connect</button>
        <a class="btn btn--ghost" href="${profileUrl(m.uid)}">Profile</a>
      </div>
    </li>`).join('');

  $('count-connected').textContent = connected.length;
  $('count-requests').textContent = incoming.length;
  document.querySelectorAll('[data-conn-badge]').forEach((b) => { b.hidden = !incoming.length; b.textContent = incoming.length > 9 ? '9+' : incoming.length; });
  $('count-sent').textContent = sent.length;
  $('count-recommended').textContent = shownRecs.length;
  filter();
}

// Tabs + search
function filter() {
  const q = $('conn-q').value.trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll('.conn-view').forEach((v) => {
    const active = v.dataset.view === view;
    v.hidden = !active;
    if (!active) return;
    v.querySelectorAll('[data-search]').forEach((li) => {
      const match = !q || li.dataset.search.includes(q);
      li.hidden = !match;
      if (match) shown++;
    });
  });
  $('conn-note').hidden = view !== 'connected' || !shown;
  $('conn-empty').hidden = shown > 0;
  $('conn-empty').innerHTML = q ? `No one matches “${esc($('conn-q').value.trim())}”. Try a name or a topic.` : {
    connected: 'No connections yet. Check <strong>Recommended</strong> for classmates you can swap with.',
    requests: 'No requests waiting for you.',
    sent: 'You haven’t sent any requests.',
    recommended: mine && (!(mine.skills || []).length || !(mine.wants || []).length)
      ? 'Add what you can help with and what you need in <a class="text-link" href="index.html#topics">Adjust your topics</a>, and mutual swaps will show up here.'
      : 'No new mutual swaps right now. Check back when more classmates join or post swaps.'
  }[view];
}
function setView(v) {
  view = v;
  document.querySelectorAll('.conn-tabs .seg-btn').forEach((b) => {
    if (b.dataset.value === v && b.getAttribute('aria-pressed') !== 'true') b.click();   // ui.js slides the pill
  });
  // phones: slide the tab row so the chosen tab is in view (after the page has drawn)
  requestAnimationFrame(() => {
    const tabs = document.querySelector('.conn-tabs');
    const b = tabs.querySelector(`[data-value="${v}"]`);
    if (b.offsetLeft + b.offsetWidth > tabs.scrollLeft + tabs.clientWidth || b.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = b.offsetLeft - 8;
  });
  history.replaceState(null, '', v === 'connected' ? location.pathname : '#' + v);
  closeMenus();
  filter();
}
document.querySelectorAll('.conn-tabs .seg-btn').forEach((b) => b.addEventListener('click', () => { if (view !== b.dataset.value) setView(b.dataset.value); }));
$('conn-q').addEventListener('input', filter);

// "⋯" menus
function closeMenus() {
  document.querySelectorAll('[data-cmenu][aria-expanded="true"]').forEach((b) => { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; });
}
document.addEventListener('click', (e) => {
  const toggle = e.target.closest('[data-cmenu]');
  if (toggle) {
    const menu = toggle.nextElementSibling;
    const open = menu.hidden;
    closeMenus();
    if (open) { menu.hidden = false; toggle.setAttribute('aria-expanded', 'true'); menu.querySelector('[role=menuitem]').focus(); }
    return;
  }
  if (!e.target.closest('.menu-wrap')) closeMenus();
});
document.addEventListener('keydown', (e) => {
  const menu = e.target.closest && e.target.closest('.menu');
  if (!menu) return;
  const items = [...menu.querySelectorAll('[role=menuitem]')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); const t = menu.previousElementSibling; closeMenus(); t.focus(); }
  else if (e.key === 'Tab') closeMenus();
}, true);

// Actions
document.addEventListener('click', async (e) => {
  const connectBtn = e.target.closest('[data-connect]');
  if (connectBtn && me && !connectBtn.disabled) {
    const m = recs.find((x) => x.uid === connectBtn.dataset.connect);
    if (!m) return;
    connectBtn.disabled = true;
    try {
      const myCard = { firstName: me.first, lastInitial: (me.last || '').charAt(0), avatarColor: mine.avatarColor };
      const res = await requestConnection(me, myCard, { uid: m.uid, firstName: m.firstName, lastInitial: m.lastInitial || '', avatarColor: m.avatarColor }, `${m.give.need} ⇄ ${m.get.need}`);
      toast(res.sent ? `Request sent to ${name(m)}. It’s in your Sent tab.` : `There’s already a request between you and ${name(m)}.`, res.sent ? 'success' : 'info');
    } catch (err) {
      console.error(err);
      connectBtn.disabled = false;
      toast('Couldn’t send the request. Check your internet connection and try again.', 'error');
    }
    return;
  }

  const btn = e.target.closest('[data-do]');
  if (!btn || !me || btn.disabled) return;
  const c = conns.find((x) => x.id === btn.dataset.id);
  if (!c) return;
  const p = cardFor(c);
  const who = name(p);
  const menuBtn = btn.closest('.menu-wrap') ? btn.closest('.menu-wrap').querySelector('[data-cmenu]') : null;
  closeMenus();
  try {
    if (btn.dataset.do === 'accept' || btn.dataset.do === 'decline') {
      btn.disabled = true;
      await answerConnection(c.id, btn.dataset.do === 'accept');
      toast(btn.dataset.do === 'accept' ? `You’re connected with ${who}. Say hi in Chat.` : 'Request declined. They aren’t told.', 'success');
    } else if (btn.dataset.do === 'cancel') {
      btn.disabled = true;
      await removeConnection(c.id);
      toast('Request canceled.', 'success');
    } else if (btn.dataset.do === 'remove') {
      if (!(await confirmAction({ title: `Remove ${who}?`, body: `Your chat with ${who} ends. They aren’t told, and you can connect again later.`, yes: 'Remove', danger: true }, menuBtn))) return;
      await removeConnection(c.id);
      toast(`${who} was removed.`, 'success');
    } else if (btn.dataset.do === 'block') {
      await confirmBlock(me, p, who, menuBtn);
    } else if (btn.dataset.do === 'report') {
      openReport(me, { uid: p.uid, type: 'user', id: p.uid, card: p }, who, menuBtn);
    }
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    toast('That didn’t work. Check your internet connection and try again.', 'error');
  }
});
document.addEventListener('studyswap:blocked', (e) => { hidden.add(e.detail.uid); render(); });

async function loadRecommended() {
  const [d, posts, profiles, wants] = await Promise.all([
    loadMine(me.uid),
    loadSchoolRequests(me.school).catch(() => []),
    loadSchoolProfiles(me.school, me.uid).catch(() => []),
    loadSchoolWants(me.school).catch(() => new Map())
  ]);
  mine = d;
  classmates = new Map(profiles.map((p) => [p.uid, p]));
  const open = posts.filter((r) => r.status === 'open' && isSwap(r));
  const myPosts = open.filter((r) => r.uid === me.uid);
  const sides = {
    offers: uniqueTopics([...(d.skills || []), ...myPosts.flatMap((r) => r.offers || [])]),
    needs: uniqueTopics([...(d.wants || []), ...myPosts.map((r) => r.topic)])
  };
  recs = findSwaps(sides, open.filter((r) => r.uid !== me.uid && !hidden.has(r.uid)), profiles.filter((p) => !hidden.has(p.uid)), wants);
}

async function start(detail) {
  if (me) return;
  me = detail;
  setView(view);
  try { hidden = (await loadBlocks(me.uid)).hidden; } catch (err) { console.error(err); }
  try { await loadRecommended(); } catch (err) { console.error('Could not load recommendations', err); }
  watchConnections(me.uid, (list) => { conns = list; render(); }, (err) => {
    console.error(err);
    $('conn-connected').innerHTML = '<li class="empty-note">Couldn’t load your connections. Check your connection and reload.</li>';
  });
}
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
