// Connections page: your people AND your chats.
//   Tabs: Connected / Requests / Sent / Recommended (+ search, press "/" to jump there).
//   Recommended = mutual swaps at your school + anywhere at your level (same rules as Home), minus people you already
//   have a connection or request with.
//   Upcoming calls (scheduled with js/schedule-ui.js) show above the tabs, and in each chat.
//   Chat opens next to the list (connections.html?c=<connection id>). Report / Block / Close are in
//   the chat's "⋯" menu; their photo or name opens their profile. On phones the chat is full screen with Back.
// Every name opens that person's profile (profile.html?u=...).
import {
  watchConnections, answerConnection, removeConnection, requestConnection, loadBlocks, otherOf,
  watchMessages, sendMessage
} from './social.js';
import { loadMine } from './profile-data.js';
import {
  loadSwapPosts, loadPeople, loadWants, otherSchool, findSwaps, swapRows, sidesOf, isSwap, isStale, LEVELS
} from './requests.js';
import { openReport, confirmBlock, confirmAction } from './safety-ui.js';
import { contactProblem, contactMessage } from './chat-safety.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';
import { placeCall, ICON_PHONE } from './call-ui.js';
import { canCall, current as currentCall } from './calls.js';
import { openScheduler, openFreeTimes, onInvites, visibleInvites, inviteCard } from './schedule-ui.js';
import { cancelAllWith } from './schedule.js';
import { openCalendar } from './calendar-ui.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const name = (c) => c.firstName + (c.lastInitial ? ' ' + c.lastInitial + '.' : '');
const initials = (c) => ((c.firstName || '?').charAt(0) + (c.lastInitial || '')).toUpperCase();
const profileUrl = (uid) => 'profile.html?u=' + encodeURIComponent(uid);
const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : Date.now());
const store = {   // small per-device conveniences (list hidden, unsent drafts); never required
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { if (v == null || v === '') localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
};
const phone = window.matchMedia('(max-width: 767px)');
// Declined requests can only be removed by the person who declined (the rules stop the asker from
// asking again and again). "Cancel request" on one just hides it here, so you still aren't told.
const hiddenSent = () => (store.get('studyswap-hidden-sent') || '').split(',').filter(Boolean);

let me = null, mine = null, conns = [], hidden = new Set(), classmates = new Map(), recs = [];
let view = ['connected', 'requests', 'sent', 'recommended'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'connected';
let chatId = new URLSearchParams(location.search).get('c'), stopMessages = null, sending = false, firstLoad = true;

const cardFor = (c) => { const uid = otherOf(c, me.uid); return { uid, ...(c.cards && c.cards[uid]) }; };
const levelOf = (uid) => (classmates.get(uid) && LEVELS[classmates.get(uid).level]) || '';

// ---------- Which school is each connection from? ----------
// The connection record keeps the requester's school. When I sent the request, look up their
// profile card (connections can always read it). undefined = not known yet.
const schools = new Map();
function schoolOf(c) {
  const uid = otherOf(c, me.uid);
  if (c.requester === uid && c.school) return c.school;
  if (schools.has(uid)) return schools.get(uid);
  if (classmates.has(uid)) return classmates.get(uid).school;
  return undefined;
}
// true = another school, false = mine, null = not known (treated as another school for safety)
function fromOtherSchool(c) {
  const sc = schoolOf(c);
  return sc === undefined || sc === '' ? null : sc !== me.school;
}
async function lookUpSchools() {
  const missing = conns.filter((c) => schoolOf(c) === undefined).map((c) => otherOf(c, me.uid));
  if (!missing.length) return;
  await Promise.all([...new Set(missing)].map(async (uid) => {
    try {
      const d = await getDoc(doc(db, 'profiles', uid));
      schools.set(uid, d.exists() ? (d.data().school || '') : '');
    } catch (err) { schools.set(uid, ''); }
  }));
  render();
  if (chatId) { paintSafety(); paintCallBtn(); }
}
// " · From Plano West High School" for someone at another school
const schoolNote = (c) => (fromOtherSchool(c) === true ? ` · <span class="pcard-school">From ${esc(schoolOf(c))}</span>` : '');

// ---------- The list ----------
function personCard(p, { search, sub, extra = '', actions, active = false, ring = false }) {
  return `<li class="pcard${active ? ' is-active' : ''}" data-search="${esc(search.toLowerCase())}">
    <a class="pcard-av person-link${ring ? ' ring-av' : ''}" href="${profileUrl(p.uid)}" tabindex="-1" aria-hidden="true">
      <span class="conn-avatar conn-avatar--sm av-${esc(p.avatarColor || 'blue')}" data-photo-uid="${esc(p.uid)}">${esc(initials(p))}</span>
    </a>
    <div class="pcard-main">
      <a class="pcard-name person-link" href="${profileUrl(p.uid)}">${esc(name(p))}</a>
      ${sub ? `<p class="pcard-sub">${sub}</p>` : ''}
      ${extra}
    </div>
    <div class="pcard-actions">${actions}</div>
  </li>`;
}

function lists() {
  const visible = conns.filter((c) => !hidden.has(otherOf(c, me.uid)));
  return {
    connected: visible.filter((c) => c.status === 'accepted').sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt)),
    incoming: visible.filter((c) => c.status === 'pending' && c.addressee === me.uid),
    // declined still looks "sent" (they aren't told), until you cancel it (then it's hidden on this device)
    sent: visible.filter((c) => c.status !== 'accepted' && c.requester === me.uid && !hiddenSent().includes(c.id))
  };
}

function render() {
  const { connected, incoming, sent } = lists();

  $('conn-connected').innerHTML = connected.map((c) => {
    const p = cardFor(c);
    const active = c.id === chatId;
    return personCard(p, {
      search: name(p) + ' ' + (c.topic || ''),
      sub: (c.topic ? `About <strong>${esc(c.topic)}</strong>` : 'Study partner') + schoolNote(c),
      active,
      actions: `<button class="btn ${active ? 'btn--secondary' : 'btn--primary'} btn--sm" type="button" data-silent data-chat="${esc(c.id)}"${active ? ' aria-current="true"' : ''}>${active ? 'Chatting' : 'Message'}</button>`   // Remove / Block / Report are in the chat's ⋯ menu
    });
  }).join('');

  $('conn-requests').innerHTML = incoming.map((c) => {
    const p = cardFor(c);
    return personCard(p, {
      search: name(p) + ' ' + (c.topic || ''), ring: true,
      sub: 'Wants to study together' + (c.topic ? ` · about <strong>${esc(c.topic)}</strong>` : '') + schoolNote(c),
      actions: `<button class="btn btn--primary btn--sm" type="button" data-silent data-do="accept" data-id="${esc(c.id)}">Accept</button>
        <button class="btn btn--ghost" type="button" data-silent data-do="decline" data-id="${esc(c.id)}">Decline</button>`
    });
  }).join('');

  $('conn-sent').innerHTML = sent.map((c) => {
    const p = cardFor(c);
    return personCard(p, {
      search: name(p) + ' ' + (c.topic || ''),
      sub: 'Waiting for them to accept' + (c.topic ? ` · about <strong>${esc(c.topic)}</strong>` : '') + schoolNote(c),
      actions: `<button class="btn btn--ghost" type="button" data-silent data-do="cancel" data-id="${esc(c.id)}">Cancel request</button>`
    });
  }).join('');

  const taken = new Set(conns.map((c) => otherOf(c, me.uid)));
  const shownRecs = recs.filter((m) => !taken.has(m.uid) && !hidden.has(m.uid));
  $('conn-recommended').innerHTML = shownRecs.map((m) => personCard(m, {
    search: name(m) + ' ' + m.give.need + ' ' + m.get.need,
    sub: `<span class="badge badge--swap">${m.post ? 'Swap post' : 'Profile topics'}</span> ${esc((LEVELS[m.level] || levelOf(m.uid)) + otherSchool(m, me))}`,
    extra: `<div class="pcard-why">${swapRows(m, esc, false)}</div>`,
    actions: `<button class="btn btn--primary btn--swap" type="button" data-silent data-connect="${esc(m.uid)}">Connect</button>`
  })).join('');

  $('count-connected').textContent = connected.length;
  $('count-requests').textContent = incoming.length;
  $('count-sent').textContent = sent.length;
  $('count-recommended').textContent = shownRecs.length;
  document.querySelectorAll('[data-conn-badge]').forEach((b) => { b.hidden = !incoming.length; b.textContent = incoming.length > 9 ? '9+' : incoming.length; });
  filter();
}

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
  requestAnimationFrame(() => {   // phones: slide the tab row so the chosen tab is in view
    const tabs = document.querySelector('.conn-tabs');
    const b = tabs.querySelector(`[data-value="${v}"]`);
    if (b.offsetLeft + b.offsetWidth > tabs.scrollLeft + tabs.clientWidth || b.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = b.offsetLeft - 8;
  });
  updateUrl();
  closeMenus();
  filter();
}
document.querySelectorAll('.conn-tabs .seg-btn').forEach((b) => b.addEventListener('click', () => { if (view !== b.dataset.value) setView(b.dataset.value); }));
$('conn-q').addEventListener('input', filter);
$('conn-q').addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('conn-q').value) { e.stopPropagation(); $('conn-q').value = ''; filter(); } });

function updateUrl() {
  const q = chatId ? '?c=' + encodeURIComponent(chatId) : '';
  history.replaceState(null, '', location.pathname + q + (view === 'connected' ? '' : '#' + view));
}

// ---------- Chat ----------
const msgBox = $('messages'), input = $('message'), sendBtn = $('send-btn');
const timeFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
function dayLabel(t) {
  const d = new Date(t), today = new Date(), y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return dayFmt.format(d);
}
// Links in messages become clickable (http/https only, open in a new tab). Everything else stays plain text.
function linkify(text) {
  return esc(text).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer nofollow">${url}</a>`);
}
const nearBottom = () => msgBox.scrollHeight - msgBox.scrollTop - msgBox.clientHeight < 80;

let lastMsgs = [];   // the open chat's messages (a copy of the last 10 goes with a report)
function renderMessages(list, other) {
  lastMsgs = list;
  const stick = nearBottom() || firstLoad;
  const before = msgBox.querySelectorAll('.msg').length;
  let html = '', lastDay = '';
  if (!list.length) html = `<p class="empty-note chat-empty">You and ${esc(name(other))} are connected. Say hi and share what you’re working on.</p>`;
  list.forEach((m, i) => {
    const t = ms(m.sentAt);
    const day = dayLabel(t);
    if (day !== lastDay) { html += `<p class="day">${day}</p>`; lastDay = day; }
    const mineMsg = m.from === me.uid;
    if (m.call) {   // a call note from js/calls.js: "Missed call" / "Call · 4:12"
      const text = m.call === 'missed' ? (mineMsg ? `You called ${name(other)}, no answer` : `Missed call from ${name(other)}`) : m.text;
      html += `<p class="msg-call${m.call === 'missed' && !mineMsg ? ' msg-call--missed' : ''}">${ICON_PHONE}<span>${esc(text)} · ${timeFmt.format(new Date(t))}</span></p>`;
      return;
    }
    html += `<p class="msg ${mineMsg ? 'msg--me' : 'msg--them'}">${linkify(m.text)}</p>`;
    const next = list[i + 1];
    if (!next || next.call || next.from !== m.from || ms(next.sentAt) - t > 5 * 60000) {
      html += `<p class="msg-time${mineMsg ? ' msg-time--me' : ''}">${mineMsg ? 'You, ' : ''}${timeFmt.format(new Date(t))}</p>`;
    }
  });
  msgBox.innerHTML = html;
  if (stick) { msgBox.scrollTop = msgBox.scrollHeight; $('cx-jump').hidden = true; }
  else if (list.length > before && before > 0) $('cx-jump').hidden = false;   // new message while you were reading older ones
  firstLoad = false;
}
msgBox.addEventListener('scroll', () => { if (nearBottom()) $('cx-jump').hidden = true; });
$('cx-jump').addEventListener('click', () => { msgBox.scrollTo({ top: msgBox.scrollHeight, behavior: 'smooth' }); $('cx-jump').hidden = true; input.focus(); });

function setLayout() {
  const open = !!chatId && !$('cx-chat').hidden;
  const listHidden = open && phone.matches;   // phones: the chat is full screen (Back returns to the list)
  $('cx').classList.toggle('is-chatting', open);
  $('cx').classList.toggle('list-hidden', listHidden);
  document.body.classList.toggle('cx-chatting', open);   // phones hide the page title while chatting
  document.querySelector('.cx-list').hidden = listHidden;
}

function closeChat(focusBack) {
  saveDraft();
  if (stopMessages) { stopMessages(); stopMessages = null; }
  const was = chatId;
  chatId = null;
  $('cx-chat').hidden = true;
  setLayout();
  updateUrl();
  render();
  if (focusBack && was) { const b = document.querySelector(`[data-chat="${CSS.escape(was)}"]`); if (b) b.focus(); }
}

function openChat(id, focus) {
  const c = conns.find((x) => x.id === id && x.status === 'accepted');
  if (!c || hidden.has(otherOf(c, me.uid))) { if (chatId) closeChat(false); return; }
  saveDraft();
  if (stopMessages) { stopMessages(); stopMessages = null; }
  chatId = id;
  firstLoad = true;
  const p = cardFor(c);
  $('cx-chat').hidden = false;
  $('thread-title').innerHTML = `<a class="person-link" href="${profileUrl(p.uid)}">${esc(name(p))}</a>`;
  $('thread-sub').textContent = c.topic ? 'Studying ' + c.topic : 'Study partner';
  $('thread-avatar').className = 'avatar av-' + (p.avatarColor || 'blue');
  $('thread-avatar').textContent = initials(p);
  $('thread-avatar').dataset.photoUid = p.uid;   // their photo (js/auth-guard.js fills it in)
  $('thread-avatar-link').href = profileUrl(p.uid);   // their photo (and name) open their profile
  $('thread-avatar-link').setAttribute('aria-label', 'View ' + name(p) + '’s profile');
  $('thread-more').setAttribute('aria-label', 'More options for chat with ' + name(p));
  $('thread-remove').dataset.id = id;   // handled with the other data-do actions below
  $('message-label').textContent = 'Message ' + name(p);
  $('thread-call').setAttribute('aria-label', 'Audio call with ' + name(p));
  $('thread-call').title = 'Audio call with ' + name(p);
  $('thread-sched').setAttribute('aria-label', 'Schedule a call with ' + name(p));
  $('thread-sched').title = 'Schedule a call with ' + name(p);
  paintPlans();
  paintSafety();
  paintCallBtn();
  showSendError('');
  input.value = store.get('studyswap-draft:' + id) || '';
  growInput();
  $('cx-jump').hidden = true;
  lastMsgs = [];
  msgBox.innerHTML = '<p class="empty-note chat-empty">Loading messages…</p>';
  stopMessages = watchMessages(id, c.createdAt, (list) => renderMessages(list, p), (err) => {
    console.error(err);
    msgBox.innerHTML = '<p class="empty-note chat-empty">Couldn’t load messages. Check your connection and reload.</p>';
  });
  setLayout();
  updateUrl();
  render();
  if (focus) input.focus();
}


// The message box grows with what you type (up to about 6 lines), so there's no scrollbar for short messages.
function growInput() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight + 2, 160) + 'px';
  input.style.overflowY = input.scrollHeight > 158 ? 'auto' : 'hidden';
  const n = input.value.length;
  $('cx-count').hidden = n < 800;
  $('cx-count').textContent = `${n} / 1000`;
  sendBtn.disabled = !input.value.trim() || sending;
}
function saveDraft() { if (chatId) store.set('studyswap-draft:' + chatId, input.value); }

// ---------- Safety in chats with students from another school (js/chat-safety.js) ----------
const chatConn = () => conns.find((x) => x.id === chatId);
function paintSafety() {
  const c = chatConn();
  const other = c && fromOtherSchool(c) === true;
  $('thread-sub').textContent = (c && c.topic ? 'Studying ' + c.topic : 'Study partner') + (other ? ' · From ' + schoolOf(c) : '');
  $('cx-safety').hidden = !other || store.get('studyswap-safety-ok:' + c.id) === '1';
  if (other) $('cx-safety-title').textContent = 'From another school: ' + schoolOf(c);
}
$('cx-safety-ok').addEventListener('click', () => {
  if (chatId) store.set('studyswap-safety-ok:' + chatId, '1');
  $('cx-safety').hidden = true;
  input.focus();
});
function showSendError(msg) { $('cx-err').textContent = msg; $('cx-err').hidden = !msg; }
input.addEventListener('input', () => { growInput(); saveDraft(); if (!$('cx-err').hidden) showSendError(''); });
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('composer').requestSubmit(); }
});
$('composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || !chatId || sending) return;
  // Another school (or not known yet): contact info doesn't send. The text stays in the box to edit.
  const c = chatConn();
  const what = c && fromOtherSchool(c) !== false ? contactProblem(text) : '';
  if (what) { showSendError(contactMessage(what)); $('cx-safety').hidden = false; input.focus(); return; }
  showSendError('');
  sending = true;
  sendBtn.disabled = true;
  try {
    await sendMessage(chatId, me.uid, text);
    input.value = '';
    store.set('studyswap-draft:' + chatId, '');
    msgBox.scrollTop = msgBox.scrollHeight;
  } catch (err) {
    console.error(err);
    toast('Couldn’t send. Check your internet connection, or this chat may have ended.', 'error');
  } finally {
    sending = false;
    growInput();
    input.focus();
  }
});

$('cx-close').addEventListener('click', () => { closeMenus(); closeChat(true); });
$('cx-back').addEventListener('click', () => closeChat(true));
if (phone.addEventListener) phone.addEventListener('change', setLayout);
const current = () => { const c = conns.find((x) => x.id === chatId); return c ? { c, p: cardFor(c) } : null; };
// Report / Block live in the chat's "⋯" menu; focus goes back to the ⋯ button afterwards
$('thread-report').addEventListener('click', () => {
  closeMenus();
  const x = current();
  if (!x) return;
  // Only text messages from the two of you, newest 10 (call notes are left out)
  const messages = lastMsgs.filter((m) => !m.call && m.sentAt && (m.from === me.uid || m.from === x.p.uid))
    .slice(-10).map((m) => ({ from: m.from, text: String(m.text || '').slice(0, 1000), at: m.sentAt }));
  openReport(me, { uid: x.p.uid, type: 'message', id: x.c.id, card: x.p, messages }, name(x.p), $('thread-more'));
});
$('thread-block').addEventListener('click', async () => {
  closeMenus();
  const x = current();
  if (x) await confirmBlock(me, x.p, name(x.p), $('thread-more'));
});

// Audio call (js/call-ui.js). The button is off while you're already on a call.
// Calls (and scheduled calls) are only between students at the same school: a call connects the
// two browsers directly, which shares each person's internet address. Chat still works.
function paintCallBtn() {
  const btn = $('thread-call');
  const c = chatConn();
  const sameSchool = !!c && fromOtherSchool(c) === false;
  btn.hidden = !canCall() || !sameSchool;
  btn.disabled = !!currentCall();
  $('thread-sched').hidden = !sameSchool;
}
$('thread-call').addEventListener('click', () => {
  const x = current();
  if (x && x.c.status === 'accepted') placeCall(x.c.id, x.p);
});
document.addEventListener('studyswap:call', paintCallBtn);

// Scheduling calls (js/schedule-ui.js): calendar button, invites in the chat, Upcoming calls
$('thread-sched').addEventListener('click', () => {
  const x = current();
  if (x && x.c.status === 'accepted') openScheduler(x.c, x.p, $('thread-sched'));
});
$('free-times-btn').addEventListener('click', () => openFreeTimes($('free-times-btn')));
$('open-cal-btn').addEventListener('click', () => openCalendar($('open-cal-btn')));
// Fold "Upcoming calls" away (remembered on this device). Folded, the count still shows, and turns
// blue when an invite is waiting for your answer.
function paintFold(open) {
  $('upcoming-toggle').setAttribute('aria-expanded', String(open));
  $('upcoming-body').hidden = !open;
  $('cx-upcoming').classList.toggle('is-folded', !open);
}
paintFold(store.get('studyswap-upcoming-folded') !== '1');
$('upcoming-toggle').addEventListener('click', () => {
  const open = $('upcoming-toggle').getAttribute('aria-expanded') !== 'true';
  store.set('studyswap-upcoming-folded', open ? '' : '1');
  paintFold(open);
});
// Only redraw when something changed, so keyboard focus on a card's button isn't lost every 15 seconds
const setHtml = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };
function paintPlans() {
  if (!me) return;
  const all = visibleInvites();
  setHtml($('upcoming-list'), all.map((i) => inviteCard(i)).join(''));
  $('count-upcoming').textContent = all.length;
  const now = Date.now();
  const toAnswer = all.filter((i) => i.status === 'pending' && i.to === me.uid && i.startMs > now).length;
  $('count-upcoming').classList.toggle('seg-count--new', toAnswer > 0);
  $('upcoming-toggle').setAttribute('aria-label', `Upcoming calls, ${all.length}${toAnswer ? `, ${toAnswer} invite${toAnswer > 1 ? 's' : ''} to answer` : ''}`);
  $('upcoming-empty').hidden = all.length > 0;
  const mine = chatId ? all.filter((i) => i.connId === chatId) : [];
  setHtml($('cx-plans-list'), mine.map((i) => inviteCard(i, { withName: false })).join(''));
  $('cx-plans').hidden = !mine.length;
}
// "View" on an invite toast, or "Open chat" on a reminder, while you're already on this page
document.addEventListener('studyswap:open-chat', (e) => {
  const c = conns.find((x) => x.id === e.detail.id && x.status === 'accepted');
  if (!c) return;
  e.preventDefault();
  setView('connected');
  openChat(c.id, true);
});

// Keyboard: "/" jumps to search, Esc closes the chat (when you're not typing and no menu or pop-up is open)
document.addEventListener('keydown', (e) => {
  const el = document.activeElement;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
  const popup = document.querySelector('dialog[open]') || document.querySelector('[data-cmenu][aria-expanded="true"]');
  if (e.key === '/' && !typing && !popup) {
    e.preventDefault();
    if ($('cx').classList.contains('list-hidden')) closeChat(false);   // phones: back to the list first
    $('conn-q').focus();
  } else if (e.key === 'Escape' && !typing && chatId && !popup) {
    closeChat(true);
  }
});

// ---------- "⋯" menus ----------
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
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const t = menu.previousElementSibling; closeMenus(); t.focus(); }
  else if (e.key === 'Tab') closeMenus();
}, true);

// ---------- Actions ----------
document.addEventListener('click', async (e) => {
  const chatBtn = e.target.closest('[data-chat]');
  if (chatBtn) { openChat(chatBtn.dataset.chat, true); return; }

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
      if (btn.dataset.do === 'accept') {
        toast(`You’re connected with ${who}. Say hi!`, 'success');
        setView('connected');
        setTimeout(() => openChat(c.id, true), 50);   // straight into the chat
      } else toast('Request declined. They aren’t told.', 'success');
    } else if (btn.dataset.do === 'cancel') {
      btn.disabled = true;
      if (c.status === 'declined') { store.set('studyswap-hidden-sent', [...hiddenSent(), c.id].join(',')); render(); }
      else await removeConnection(c.id);
      toast('Request canceled.', 'success');
    } else if (btn.dataset.do === 'remove') {
      if (!(await confirmAction({ title: `Remove ${who}?`, body: `Your chat with ${who} ends, and any calls you scheduled are cancelled. They aren’t told, and you can connect again later.`, yes: 'Remove', danger: true }, menuBtn))) return;
      await cancelAllWith(me.uid, p.uid).catch(() => {});   // scheduled calls with them are cancelled too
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
document.addEventListener('studyswap:blocked', (e) => {
  hidden.add(e.detail.uid);
  const x = current();
  if (x && x.p.uid === e.detail.uid) closeChat(false);
  render();
});

// ---------- Start ----------
async function loadRecommended() {
  const [d, posts, profiles, wants] = await Promise.all([
    loadMine(me.uid),
    loadSwapPosts(me).catch(() => []),
    loadPeople(me).catch(() => []),
    loadWants(me).catch(() => new Map())
  ]);
  mine = d;
  classmates = new Map(profiles.map((p) => [p.uid, p]));
  const open = posts.filter((r) => r.status === 'open' && isSwap(r) && !isStale(r));
  const myPosts = open.filter((r) => r.uid === me.uid);
  recs = findSwaps(sidesOf(d, myPosts), open.filter((r) => r.uid !== me.uid && !hidden.has(r.uid)), profiles.filter((p) => !hidden.has(p.uid)), wants);
}

async function start(detail) {
  if (me) return;
  me = detail;
  setView(view);
  growInput();
  try { hidden = (await loadBlocks(me.uid)).hidden; } catch (err) { console.error(err); }
  try { await loadRecommended(); } catch (err) { console.error('Could not load recommendations', err); }
  onInvites(paintPlans);
  watchConnections(me.uid, (list) => {
    conns = list;
    lookUpSchools();
    const live = chatId && conns.some((c) => c.id === chatId && c.status === 'accepted' && !hidden.has(otherOf(c, me.uid)));
    if (chatId && live && !stopMessages) openChat(chatId, false);   // opened from a link (?c=...)
    else if (chatId && !live) {
      const wasOpen = !!stopMessages;
      closeChat(false);                                              // removed or blocked meanwhile
      if (wasOpen) toast('That chat has ended.', 'info');
    } else render();
  }, (err) => {
    console.error(err);
    $('conn-connected').innerHTML = '<li class="empty-note">Couldn’t load your connections. Check your connection and reload.</li>';
  });
}
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
