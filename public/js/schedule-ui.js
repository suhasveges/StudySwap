// Scheduling calls: what you see. (The Firestore + time math part is js/schedule.js.)
//   - "Schedule a call" window (calendar button in a chat): pick a day on a small calendar, set
//     the time like an alarm (type it or use the arrows), pick how long, and send an invite.
//     It checks the time is valid (7:00 AM to 10:30 PM, at least 10 minutes away, within 2 weeks,
//     not overlapping another call). It can be maximized, or minimized to a button in the corner.
//   - "My free times": its own window, a weekly grid where you mark when you're usually free.
//   - Invite cards (in the chat, and "Upcoming calls" on Connections): Accept / Decline / Cancel.
//   - While StudySwap is open: a pop-up 5 minutes before a confirmed call, and a "Call now"
//     button when it starts. Only the person who sent the invite gets "Call now", so you two
//     never call each other at the same moment.
//   - Small notes (toasts) when someone invites you, accepts, declines or cancels.
// js/auth-guard.js starts this on every signed-in page. js/connections.js shows the cards.
import {
  DAYS, SLOTS, FIRST_HOUR, LENGTHS, MAX_OPEN, DAYS_AHEAD, SOONEST_MS, myZone, emptyDays, bookable,
  loadAvailability, saveAvailability, watchInvites, sendInvite, answerInvite, cancelInvite, dismissInvite, tidyOld
} from './schedule.js';
import { loadBlocks } from './social.js';
import { onConnections } from './unread.js';   // the one shared live list of connections (fewer reads)
import { placeCall } from './call-ui.js';
import { canCall, current as currentCall } from './calls.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k, o) => (window.StudySwapToast || (() => {}))(m, k, o);
const nameOf = (p) => (p && p.firstName ? p.firstName + (p.lastInitial ? ' ' + p.lastInitial + '.' : '') : 'Your classmate');
const firstOf = (p) => (p && p.firstName) || 'They';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
};
const SOON_MS = 5 * 60000;   // the "starting soon" pop-up shows 5 minutes before

const svg = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON_CAL = svg('<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>');
const ICON_X = svg('<path d="M18 6 6 18M6 6l12 12"/>');
const ICON_PHONE = svg('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>');

// ---------- Dates in words ----------
const timeFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const longDateFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const monFmt = new Intl.DateTimeFormat('en-US', { month: 'short' });
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
function dayWord(t, long) {
  const now = Date.now();
  if (sameDay(t, now)) return 'Today';
  if (sameDay(t, now + 86400000)) return 'Tomorrow';
  return (long ? longDateFmt : dateFmt).format(new Date(t));
}
const hm = (t) => timeFmt.format(new Date(t));
// "4:00–4:30 PM" (or "11:30 AM–12:30 PM")
function range(start, end) {
  const a = hm(start), b = hm(end);
  const am = (s) => s.slice(-2);
  return am(a) === am(b) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
}
const when = (inv, long) => `${dayWord(inv.startMs, long)} · ${range(inv.startMs, inv.endMs)}`;
function zoneName(tz, t = Date.now()) {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'long' }).formatToParts(new Date(t)).find((x) => x.type === 'timeZoneName');
    return p ? p.value : tz;
  } catch (e) { return tz; }
}

// ---------- Shared state (one listener per page) ----------
let me = null;
let invites = [];            // every invite I'm part of
let conns = new Map();       // my connections, by id
let hidden = new Set();      // people blocked either way
let gotInvites = false, gotConns = false;
const subs = new Set();      // pages that show invite cards (js/connections.js)
let remindEl = null;

const cardOf = (inv) => {
  const c = conns.get(inv.connId);
  const uid = inv.from === me.uid ? inv.to : inv.from;
  return { uid, ...((c && c.cards && c.cards[uid]) || {}) };
};
const live = (inv) => {   // still connected with them, and nobody blocked?
  const c = conns.get(inv.connId);
  return !!c && c.status === 'accepted' && !hidden.has(inv.from === me.uid ? inv.to : inv.from);
};

// What an invite looks like to me right now (or null = don't show it)
function stateOf(inv, now = Date.now()) {
  if (!live(inv)) return null;
  const mineSent = inv.from === me.uid;
  if (inv.status === 'pending') {
    if (now < inv.startMs) return mineSent ? 'waiting' : 'invited';
    return now < inv.endMs ? 'expired' : null;
  }
  if (inv.status === 'accepted') {
    if (now < inv.startMs) return inv.startMs - now <= SOON_MS ? 'soon' : 'confirmed';
    return now < inv.endMs ? 'now' : null;
  }
  if (inv.status === 'declined') return mineSent && now < inv.endMs ? 'declined' : null;
  if (inv.status === 'cancelled') return inv.cancelledBy !== me.uid && now < inv.endMs ? 'cancelled' : null;
  return null;
}

// Invites to show, soonest first. connId (optional) = only the ones with that person.
export function visibleInvites(connId) {
  if (!me) return [];
  const now = Date.now();
  return invites.filter((i) => (!connId || i.connId === connId) && stateOf(i, now))
    .sort((a, b) => a.startMs - b.startMs);
}
// js/connections.js: call fn() whenever the invites change. Returns a function that stops it.
export function onInvites(fn) { subs.add(fn); fn(); return () => subs.delete(fn); }

// ---------- For the calendar (js/calendar-ui.js) ----------
export const whoAmI = () => me;
export const isReady = () => gotInvites && gotConns;
// Every call to draw on the calendar, including calls that already happened ('past').
// -> [{ inv, st, p (their card), name, first }]
export function calendarItems() {
  if (!me) return [];
  const now = Date.now();
  return invites.map((inv) => {
    let st = stateOf(inv, now);
    if (!st && inv.status === 'accepted' && live(inv) && now >= inv.endMs) st = 'past';
    if (!st) return null;
    const p = cardOf(inv);
    return { inv, st, p, name: nameOf(p), first: firstOf(p) };
  }).filter(Boolean).sort((a, b) => a.inv.startMs - b.inv.startMs);
}
// The classmates you can call or schedule with: accepted connections, nobody blocked.
// -> [{ conn, p, name }], sorted by name
export function myPartners() {
  if (!me) return [];
  const out = [];
  conns.forEach((c) => {
    if (c.status !== 'accepted' || !Array.isArray(c.members)) return;
    const uid = c.members.find((u) => u !== me.uid);
    if (!uid || hidden.has(uid)) return;
    const p = { uid, ...((c.cards && c.cards[uid]) || {}) };
    out.push({ conn: c, p, name: nameOf(p) });
  });
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
export const describeWhen = (inv, long) => when(inv, long);
export { openChatFor };
const changed = () => { subs.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); paintReminder(); };

// ---------- Invite cards ----------
export function inviteCard(inv, { withName = true } = {}) {
  const st = stateOf(inv);
  if (!st) return '';
  const p = cardOf(inv);
  const n = nameOf(p), first = firstOf(p);
  const id = esc(inv.id);
  const mins = Math.max(1, Math.round((inv.startMs - Date.now()) / 60000));
  const status = {
    waiting: `Waiting for ${esc(first)} to accept`,
    invited: `${esc(first)} invited you`,
    expired: inv.from === me.uid ? `${esc(first)} didn’t answer in time` : 'You didn’t answer in time',
    confirmed: 'Confirmed',
    soon: `Starts in ${mins} min`,
    now: 'Happening now',
    declined: `${esc(first)} can’t make it`,
    cancelled: `${esc(first)} cancelled`
  }[st];
  const tone = { waiting: '', invited: 'new', expired: 'off', confirmed: 'ok', soon: 'ok', now: 'live', declined: 'off', cancelled: 'off' }[st];
  const btn = (act, label, kind = 'ghost') => `<button class="btn btn--${kind}${kind === 'ghost' ? '' : ' btn--sm'}" type="button" data-silent data-plan="${act}" data-id="${id}">${label}</button>`;
  let actions = '';
  if (st === 'invited') actions = btn('accept', 'Accept', 'primary') + btn('decline', 'Decline');
  else if (st === 'waiting' || st === 'confirmed' || st === 'soon') actions = btn('resched', 'Reschedule') + btn('cancel', st === 'waiting' ? 'Cancel invite' : 'Cancel call');
  else if (st === 'now') actions = inv.from === me.uid && canCall() ? btn('call', ICON_PHONE + '<span>Call now</span>', 'primary') : '';
  else if (st === 'declined') actions = btn('again', 'Pick another time', 'secondary') + btn('dismiss', 'Dismiss');
  else actions = btn('dismiss', 'Dismiss');
  const note = st === 'now' && inv.from !== me.uid ? `<p class="plan-note">${esc(first)} will call you here. Keep StudySwap open.</p>` : '';
  const d = new Date(inv.startMs);
  return `<li class="plan" data-state="${st}">
    <span class="plan-cal" aria-hidden="true"><span class="plan-mon">${esc(monFmt.format(d))}</span><span class="plan-day">${d.getDate()}</span></span>
    <div class="plan-main">
      <p class="plan-when">${esc(when(inv))}</p>
      <p class="plan-sub">${withName ? `With <a class="person-link" href="profile.html?u=${encodeURIComponent(p.uid)}">${esc(n)}</a>` : ''}${withName && inv.topic ? ' · ' : ''}${inv.topic ? esc(inv.topic) : ''}${!withName && !inv.topic ? `${inv.minutes} min audio call` : ''}</p>
      <p class="plan-status plan-status--${tone}">${status}</p>
      ${note}
    </div>
    <div class="plan-actions">${actions}</div>
  </li>`;
}

// Buttons on the cards (anywhere on the page)
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-plan]');
  if (!b || !me || b.disabled) return;
  const inv = invites.find((i) => i.id === b.dataset.id);
  if (!inv) return;
  const p = cardOf(inv), first = firstOf(p);
  const act = b.dataset.plan;
  if (act === 'again') { const c = conns.get(inv.connId); if (c) openScheduler(c, p, b); return; }
  if (act === 'call') { placeCall(inv.connId, p); return; }
  b.disabled = true;
  try {
    if (act === 'accept') {
      if (Date.now() >= inv.startMs) { toast('That time has already passed. Ask for a new time in the chat.', 'error'); b.disabled = false; return; }
      await answerInvite(inv.id, true);
      toast(`Call confirmed: ${when(inv)}. We’ll remind you here 5 minutes before.`, 'success');
    } else if (act === 'decline') {
      await answerInvite(inv.id, false);
      toast(`Declined. ${first} will see you can’t make it.`, 'success');
    } else if (act === 'cancel') {
      if (!(await confirmCancel(inv, p, b))) { b.disabled = false; return; }
      await cancelInvite(inv.id, me.uid);
      toast(`Call cancelled. ${first} will see it.`, 'success');
    } else if (act === 'dismiss') {
      await dismissInvite(inv.id);
    } else if (act === 'resched') {
      // Reschedule = cancel this one (they see it was cancelled) and send a new invite
      const c = conns.get(inv.connId);
      if (!c) { b.disabled = false; return; }
      await cancelInvite(inv.id, me.uid);
      toast(`Pick a new time. ${first} will see the old one was cancelled.`, 'info');
      openScheduler(c, p, b);
    }
  } catch (err) {
    console.error(err);
    b.disabled = false;
    toast(act === 'accept' ? 'Couldn’t accept. The time may have passed, or this chat ended.' : 'That didn’t work. Check your internet connection and try again.', 'error');
  }
});

function confirmCancel(inv, p, returnFocus) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    dlg.setAttribute('aria-labelledby', 'cc-title');
    dlg.innerHTML = `<form method="dialog">
      <h2 id="cc-title">Cancel this call?</h2>
      <p>${esc(when(inv, true))} with ${esc(nameOf(p))}. ${esc(firstOf(p))} will see that you cancelled.</p>
      <div class="dialog-actions">
        <button class="btn btn--ghost" value="no" data-silent>Keep it</button>
        <button class="btn btn--danger btn--sm" value="yes" data-silent>Cancel call</button>
      </div></form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'yes');
      dlg.remove();
      if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
    });
    dlg.showModal();
  });
}

// ---------- Toasts when something changes ----------
let pendingChanges = [];
function seenKey() { return 'studyswap-invites-seen:' + me.uid; }
function noteChanges(list, first) {
  if (!gotConns) { pendingChanges.push(...list.map((x) => ({ ...x, first }))); return; }
  const seen = new Set((store.get(seenKey()) || '').split(',').filter(Boolean));
  const fresh = [];
  list.forEach(({ type, invite: inv, first: wasFirst }) => {
    if (!live(inv)) return;
    const p = cardOf(inv), first = firstOf(p);
    if (inv.status === 'pending' && inv.to === me.uid && inv.startMs > Date.now() && !seen.has(inv.id) && type === 'added') {
      fresh.push(inv);
      seen.add(inv.id);
    } else if (type === 'modified' && !wasFirst) {
      if (inv.from === me.uid && inv.status === 'accepted') toast(`${first} accepted your call: ${when(inv)}.`, 'success');
      else if (inv.from === me.uid && inv.status === 'declined') toast(`${first} can’t make it ${when(inv)}. Try another time.`, 'info');
      else if (inv.status === 'cancelled' && inv.cancelledBy !== me.uid) toast(`${first} cancelled the call ${when(inv)}.`, 'info');
    }
  });
  if (fresh.length) {
    const msg = fresh.length === 1 ? `${firstOf(cardOf(fresh[0]))} invited you to a call: ${when(fresh[0])}.` : `You have ${fresh.length} new call invites.`;
    toast(msg, 'info', { action: 'View', onAction: () => openChatFor(fresh[0].connId) });
    store.set(seenKey(), [...seen].slice(-200).join(','));
  }
}
function openChatFor(connId) {
  const ev = new CustomEvent('studyswap:open-chat', { detail: { id: connId }, cancelable: true });
  if (document.dispatchEvent(ev)) location.href = 'connections.html?c=' + encodeURIComponent(connId);   // not on Connections: go there
}

// ---------- Reminder pop-up (5 minutes before, and when it starts) ----------
const dismissed = new Set();
function paintReminder() {
  if (!remindEl) return;
  const now = Date.now();
  const inv = visibleInvites().find((i) => {
    const st = stateOf(i, now);
    return (st === 'soon' && !dismissed.has(i.id + ':soon')) || (st === 'now' && !dismissed.has(i.id + ':now'));
  });
  if (!inv || currentCall()) { remindEl.hidden = true; remindEl.dataset.id = ''; return; }
  const st = stateOf(inv, now);
  const p = cardOf(inv), n = nameOf(p), first = firstOf(p);
  const key = inv.id + ':' + st;
  const organizer = inv.from === me.uid;
  const mins = Math.max(1, Math.round((inv.startMs - now) / 60000));
  remindEl.querySelector('.rem-title').textContent = st === 'soon' ? `Call with ${n} in ${mins} min` : `Your call with ${n} is starting`;
  remindEl.querySelector('.rem-sub').textContent = (inv.topic ? inv.topic + ' · ' : '') + range(inv.startMs, inv.endMs)
    + (st === 'now' && !organizer ? ` · ${first} will call you here` : '');
  const call = remindEl.querySelector('[data-rem="call"]');
  call.hidden = !(st === 'now' && organizer && canCall());
  remindEl.querySelector('[data-rem="chat"]').hidden = !!document.querySelector('#cx') && new URLSearchParams(location.search).get('c') === inv.connId;
  if (remindEl.dataset.key !== key) {   // a new reminder: say it out loud for screen readers once
    remindEl.dataset.key = key;
    const live = remindEl.querySelector('.rem-live');
    live.textContent = '';
    setTimeout(() => { live.textContent = remindEl.querySelector('.rem-title').textContent; }, 60);
  }
  remindEl.dataset.id = inv.id;
  remindEl.dataset.st = st;
  remindEl.hidden = false;
}
function buildReminder() {
  remindEl = document.createElement('aside');
  remindEl.className = 'sched-remind';
  remindEl.setAttribute('aria-label', 'Call reminder');
  remindEl.hidden = true;
  remindEl.innerHTML = `
    <span class="rem-icon">${ICON_CAL}</span>
    <div class="rem-text"><p class="rem-title"></p><p class="rem-sub"></p></div>
    <div class="rem-actions">
      <button class="btn btn--primary btn--sm" type="button" data-silent data-rem="call">${ICON_PHONE}<span>Call now</span></button>
      <button class="btn btn--secondary btn--sm" type="button" data-silent data-rem="chat">Open chat</button>
      <button class="icon-btn rem-x" type="button" data-silent data-rem="close" aria-label="Dismiss reminder">${ICON_X}</button>
    </div>
    <p class="sr-only rem-live" role="status"></p>`;
  document.body.appendChild(remindEl);
  remindEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rem]');
    if (!b) return;
    const inv = invites.find((i) => i.id === remindEl.dataset.id);
    if (!inv) return;
    if (b.dataset.rem === 'close') dismissed.add(inv.id + ':' + remindEl.dataset.st);
    else if (b.dataset.rem === 'chat') openChatFor(inv.connId);
    else if (b.dataset.rem === 'call') { dismissed.add(inv.id + ':now'); placeCall(inv.connId, cardOf(inv)); }
    paintReminder();
  });
  document.addEventListener('studyswap:call', paintReminder);
  // Check every 15 seconds (and right away when you come back to the tab)
  setInterval(changed, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) changed(); });
}

// ---------- Start (every signed-in page) ----------
export async function initScheduleUI(who) {
  if (me) return;
  me = who;
  buildReminder();
  try { hidden = (await loadBlocks(me.uid)).hidden; } catch (e) { /* nothing hidden */ }
  document.addEventListener('studyswap:blocked', (e) => { if (e.detail) { hidden.add(e.detail.uid); changed(); } });
  let firstInv = true;
  watchInvites(me.uid, (list, changes) => {
    invites = list;
    gotInvites = true;
    noteChanges(changes, firstInv);
    if (firstInv) tidyOld(list);
    firstInv = false;
    changed();
  }, (err) => console.error('Could not load call invites', err));
  onConnections((list) => {
    conns = new Map(list.map((c) => [c.id, c]));
    if (!gotConns) {
      gotConns = true;
      const queued = pendingChanges;
      pendingChanges = [];
      if (queued.length) noteChanges(queued.map(({ type, invite, first }) => ({ type, invite, first })), false);
    }
    changed();
  });
}

// ---------- The "Schedule a call" window ----------
// Simple on purpose: pick a day on a small calendar, set the time like an alarm (type it, or use
// the ▲ ▼ buttons / arrow keys), pick how long, and send. The other person accepts or declines.
// conn = the connection ({ id, topic, ... }), other = { uid, firstName, lastInitial, avatarColor }.
// startMs (optional) = a time to fill in for you (from clicking the calendar).
// The window can be maximized or minimized to a button in the corner (your picks are kept).
let opening = false;
let sched = null;    // the open or minimized window: { dlg, key, restore, destroy, isOpen }
let schedChip = null;

const ICON_MAX = svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>');
const ICON_RESTORE = svg('<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>');
const ICON_MIN = svg('<path d="M5 12h14"/>');
const ICON_PREV = svg('<path d="m15 18-6-6 6-6"/>');
const ICON_NEXT = svg('<path d="m9 18 6-6-6-6"/>');
const ICON_UP = svg('<path d="m18 15-6-6-6 6"/>');
const ICON_DOWN = svg('<path d="m6 9 6 6 6-6"/>');

// Calls can start between 7:00 AM and 10:30 PM (so they end by midnight; users may be minors)
const EARLIEST_MIN = 7 * 60, LATEST_MIN = 22 * 60 + 30;
const DAY_MS = 86400000;
const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const midnight = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const addDays = (t, k) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + k).getTime(); };
const clockWords = (mins) => { const h = Math.floor(mins / 60), m = mins % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

export async function openScheduler(conn, other, returnFocus, tab = 'pick', startMs = 0) {
  if (!me || opening) return;
  if (!conn) return openFreeTimes(returnFocus);
  if (sched) {
    if (sched.key === conn.id) { sched.restore(startMs); return; }
    if (sched.isOpen()) return;   // a window is already open on top (it's modal, so this is rare)
    sched.destroy();              // a minimized window for someone else: replace it
  }
  opening = true;
  theirZone = null;
  // Their time zone (from their free times) so a Texas + Florida pair sees both clocks
  loadAvailability(other.uid).then((a) => { theirZone = a && a.tz ? { tz: a.tz, first: firstOf(other) } : null; }).catch(() => {});
  try { sched = buildScheduler(conn, other, returnFocus, startMs); } finally { opening = false; }
}
let theirZone = null;
function theirTime(t) {
  if (!theirZone || theirZone.tz === myZone()) return '';
  try {
    const hm2 = new Intl.DateTimeFormat('en-US', { timeZone: theirZone.tz, hour: 'numeric', minute: '2-digit' }).format(new Date(t));
    return ` · ${hm2} for ${theirZone.first} (${zoneName(theirZone.tz, t)})`;
  } catch (e) { return ''; }
}

function buildScheduler(conn, other, returnFocus, startMs) {
  const n = nameOf(other), first = firstOf(other);
  let max = store.get('studyswap-sched-max') === '1';

  // ----- what's picked -----
  const today = midnight(Date.now());
  const lastDay = addDays(today, DAYS_AHEAD - 1);   // the next 2 weeks
  let day = 0, hour = 4, minute = 0, pm = true, len = 30;
  function setFrom(t) {   // fill the picker from a moment
    const d = new Date(t);
    day = midnight(t);
    pm = d.getHours() >= 12;
    hour = d.getHours() % 12 || 12;
    minute = d.getMinutes();
  }
  function defaultStart() {   // 4:00 PM today if there's still time, else the next half hour, else tomorrow 4:00 PM
    const four = today + 16 * 3600000;
    if (bookable(four)) return new Date(new Date(today).setHours(16, 0, 0, 0)).getTime();
    const soon = new Date(Date.now() + 15 * 60000);
    soon.setMinutes(soon.getMinutes() < 30 ? 30 : 60, 0, 0);
    const mins = soon.getHours() * 60 + soon.getMinutes();
    if (midnight(soon.getTime()) === today && mins >= EARLIEST_MIN && mins <= LATEST_MIN) return soon.getTime();
    return new Date(new Date(addDays(today, 1)).setHours(16, 0, 0, 0)).getTime();
  }
  setFrom(startMs && bookable(startMs) ? startMs : defaultStart());
  let month = new Date(day).getMonth(), year = new Date(day).getFullYear();
  const mins24 = () => ((hour % 12) + (pm ? 12 : 0)) * 60 + minute;
  const startAt = () => { const d = new Date(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(mins24() / 60), minute).getTime(); };

  const dlg = document.createElement('dialog');
  dlg.className = 'dialog dialog--sched';
  dlg.setAttribute('aria-labelledby', 'sched-title');
  dlg.innerHTML = `
    <header class="sched-head">
      <h2 id="sched-title">Schedule a call with ${esc(n)}</h2>
      <span class="sched-win">
        <button class="icon-btn" type="button" data-silent data-win="min" aria-label="Minimize" title="Minimize (keeps your picks)">${ICON_MIN}</button>
        <button class="icon-btn sched-max-btn" type="button" data-silent data-win="max"></button>
        <button class="icon-btn" type="button" data-silent data-close aria-label="Close" title="Close">${ICON_X}</button>
      </span>
    </header>
    <div class="sched-scroll">
      <div class="sc-grid">
        <section class="sc-cal" aria-labelledby="sc-month">
          <div class="sc-cal-head">
            <button class="icon-btn" type="button" data-silent data-month="-1" aria-label="Previous month">${ICON_PREV}</button>
            <h3 class="sc-month" id="sc-month" aria-live="polite"></h3>
            <button class="icon-btn" type="button" data-silent data-month="1" aria-label="Next month">${ICON_NEXT}</button>
          </div>
          <div class="sc-wk" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
          <div class="sc-days" role="group" aria-label="Day"></div>
          <div class="sc-taken" aria-live="polite"></div>
        </section>

        <section class="sc-side">
          <h3 class="sc-label" id="sc-time-label">Time</h3>
          <div class="alarm" role="group" aria-labelledby="sc-time-label">
            <div class="alarm-col">
              <button class="alarm-step" type="button" data-silent data-step="h" data-by="1" aria-label="Hour up" tabindex="-1">${ICON_UP}</button>
              <input class="alarm-num" id="sc-hour" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Hour (1 to 12)">
              <button class="alarm-step" type="button" data-silent data-step="h" data-by="-1" aria-label="Hour down" tabindex="-1">${ICON_DOWN}</button>
            </div>
            <span class="alarm-colon" aria-hidden="true">:</span>
            <div class="alarm-col">
              <button class="alarm-step" type="button" data-silent data-step="m" data-by="5" aria-label="Minutes up" tabindex="-1">${ICON_UP}</button>
              <input class="alarm-num" id="sc-min" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Minutes (0 to 59)">
              <button class="alarm-step" type="button" data-silent data-step="m" data-by="-5" aria-label="Minutes down" tabindex="-1">${ICON_DOWN}</button>
            </div>
            <div class="alarm-ampm" role="group" aria-label="AM or PM">
              <button type="button" data-silent data-ampm="am">AM</button>
              <button type="button" data-silent data-ampm="pm">PM</button>
            </div>
          </div>
          <p class="sc-hint">Type it or use the arrows. Calls can start 7:00 AM to 10:30 PM.</p>

          <h3 class="sc-label" id="sc-len-label">How long</h3>
          <div class="sched-lens" role="group" aria-labelledby="sc-len-label">
            ${LENGTHS.map((m) => `<button type="button" data-silent data-len="${m}">${m < 60 ? m + ' min' : m === 60 ? '1 hr' : '1.5 hr'}</button>`).join('')}
          </div>
        </section>
      </div>

      <div class="field sc-topic">
        <label class="field-label" for="sched-topic">What will you cover? <span class="field-opt">(optional)</span></label>
        <input class="input" id="sched-topic" maxlength="60" autocomplete="off" placeholder="e.g. 20 min factoring, then 20 min bio flashcards">
        <p class="field-hint">Tip: split the time so you each get a turn. Explaining something out loud is one of the best ways to learn it.</p>
      </div>
    </div>
    <footer class="sched-foot">
      <div class="sched-foot-text">
        <p class="sched-summary" id="sched-summary" aria-live="polite"></p>
        <p class="sc-problem" id="sched-err" role="alert"></p>
      </div>
      <div class="sched-foot-btns">
        <button class="btn btn--ghost" type="button" data-silent data-close>Cancel</button>
        <button class="btn btn--primary btn--sm" type="button" data-silent id="sched-send">Send invite</button>
      </div>
    </footer>`;
  document.body.appendChild(dlg);
  const q = (s) => dlg.querySelector(s);
  const hourIn = q('#sc-hour'), minIn = q('#sc-min');
  q('#sched-topic').value = conn.topic ? String(conn.topic).slice(0, 60) : '';

  // ----- what's wrong with the picked time (or '' if it's fine) -----
  const clashAt = (t) => {
    const now = Date.now(), end = t + len * 60000;
    return invites.find((i) => ['pending', 'accepted'].includes(i.status) && i.endMs > now && i.startMs < end && t < i.endMs && live(i));
  };
  function problem() {
    const t = startAt(), m = mins24();
    if (m < EARLIEST_MIN || m > LATEST_MIN) return 'Pick a time between 7:00 AM and 10:30 PM.';
    if (t < Date.now() + SOONEST_MS) return 'That’s too soon. Pick a time at least 10 minutes from now.';
    if (!bookable(t)) return 'Pick a day in the next 2 weeks.';
    const clash = clashAt(t);
    if (clash) {
      const p = cardOf(clash);
      return clash.connId === conn.id ? `You already have a call with ${first} then (${when(clash)}).` : `That overlaps your call with ${nameOf(p)} (${when(clash)}).`;
    }
    const open = invites.filter((i) => i.connId === conn.id && ['pending', 'accepted'].includes(i.status) && i.endMs > Date.now());
    if (open.length >= MAX_OPEN) return `You already have ${MAX_OPEN} calls planned or waiting with ${first}. Cancel one first.`;
    return '';
  }

  // ----- calls already planned (pending or accepted, any classmate): those times are taken -----
  const takenOn = (d) => invites.filter((i) => ['pending', 'accepted'].includes(i.status) && i.endMs > Date.now()
    && live(i) && midnight(i.startMs) === d).sort((a, b) => a.startMs - b.startMs);
  function paintTaken() {
    const list = takenOn(day);
    q('.sc-taken').innerHTML = list.length
      ? `<p class="sc-label">Already taken that day</p><ul class="sc-taken-list">${list.map((i) => `<li><strong>${esc(range(i.startMs, i.endMs))}</strong> with ${esc(firstOf(cardOf(i)))}${i.status === 'pending' ? ' (waiting for an answer)' : ''}</li>`).join('')}</ul>`
      : '<p class="sc-hint">Nothing planned that day yet.</p>';
  }

  // ----- drawing -----
  function paintCal() {
    q('#sc-month').textContent = monthFmt.format(new Date(year, month, 1));
    const firstOfMonth = new Date(year, month, 1).getTime();
    const prevEnd = new Date(year, month, 0).getTime();          // last day of the month before
    const nextStart = new Date(year, month + 1, 1).getTime();
    q('[data-month="-1"]').disabled = prevEnd < today;
    q('[data-month="1"]').disabled = nextStart > lastDay;
    const todayOpen = Date.now() + SOONEST_MS <= today + LATEST_MIN * 60000;   // any time left today?
    const lead = (new Date(firstOfMonth).getDay() + 6) % 7;      // Monday first
    const count = new Date(year, month + 1, 0).getDate();
    let html = '<span class="sc-pad"></span>'.repeat(lead);
    for (let i = 1; i <= count; i++) {
      const d = new Date(year, month, i).getTime();
      const ok = d >= today && d <= lastDay && (d !== today || todayOpen);
      const n = takenOn(d).length;
      const label = (d === today ? 'Today, ' : d === addDays(today, 1) ? 'Tomorrow, ' : '') + longDateFmt.format(new Date(d))
        + (n ? `, ${n} call${n > 1 ? 's' : ''} planned` : '');
      html += `<button class="sc-day${d === today ? ' is-today' : ''}${n ? ' has-call' : ''}" type="button" data-silent data-day="${d}" aria-pressed="${d === day}"${ok ? '' : ' disabled'} aria-label="${esc(label)}">${i}</button>`;
    }
    q('.sc-days').innerHTML = html;
  }
  function paintTime() {
    if (document.activeElement !== hourIn) hourIn.value = String(hour);
    if (document.activeElement !== minIn) minIn.value = String(minute).padStart(2, '0');
    dlg.querySelectorAll('[data-ampm]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.ampm === 'pm') === pm)));
    dlg.querySelectorAll('[data-len]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.len === len)));
  }
  function paintSummary() {
    const t = startAt();
    const bad = problem();
    q('#sched-summary').innerHTML = `<strong>${esc(dayWord(t, true))}</strong> · ${esc(range(t, t + len * 60000))}${esc(theirTime(t))}`;
    q('#sched-err').textContent = bad;
    q('#sched-send').disabled = !!bad;
    q('.alarm').classList.toggle('is-bad', !!bad);
  }
  const paint = () => { paintCal(); paintTaken(); paintTime(); paintSummary(); };

  // ----- the alarm-style time picker -----
  const stepHour = (by) => {   // 11 AM -> 12 PM -> 1 PM, like a clock
    const m = (mins24() + by * 60 + 1440) % 1440;
    pm = m >= 720; hour = Math.floor(m / 60) % 12 || 12;
  };
  const stepMin = (by) => { minute = (Math.round(minute / 5) * 5 + by + 60) % 60; };
  function readTyped() {
    const h = parseInt(hourIn.value, 10), m = parseInt(minIn.value, 10);
    if (h >= 1 && h <= 12) hour = h;
    else if (h === 0 || (h >= 13 && h <= 23)) { hour = h % 12 || 12; pm = h >= 12; }   // 24-hour typing works too
    if (m >= 0 && m <= 59) minute = m;
  }
  [hourIn, minIn].forEach((el) => {
    el.addEventListener('input', () => { el.value = el.value.replace(/\D/g, ''); readTyped(); paintSummary(); paintAmPmOnly(); });
    el.addEventListener('focus', () => el.select());
    el.addEventListener('blur', () => { readTyped(); paint(); });
    el.addEventListener('keydown', (e) => {
      const by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (by) { e.preventDefault(); if (el === hourIn) stepHour(by); else stepMin(by * 5); hourIn.value = String(hour); minIn.value = String(minute).padStart(2, '0'); paint(); el.select(); }
      else if (e.key === 'Enter') { e.preventDefault(); readTyped(); paint(); if (!problem()) q('#sched-send').focus(); }
      else if ((e.key === 'a' || e.key === 'p') && !e.metaKey && !e.ctrlKey) { e.preventDefault(); pm = e.key === 'p'; paint(); }
    });
  });
  const paintAmPmOnly = () => dlg.querySelectorAll('[data-ampm]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.ampm === 'pm') === pm)));

  // ----- window: maximize / minimize -----
  function paintMax() {
    dlg.classList.toggle('is-max', max);
    const b = q('.sched-max-btn');
    b.innerHTML = max ? ICON_RESTORE : ICON_MAX;
    b.setAttribute('aria-label', max ? 'Make smaller' : 'Maximize');
    b.title = max ? 'Make smaller' : 'Maximize';
  }
  paintMax();
  function minimize() {
    if (dlg.open) dlg.close('min');
    if (!schedChip) {
      schedChip = document.createElement('button');
      schedChip.type = 'button';
      schedChip.className = 'sched-chip';
      schedChip.dataset.silent = '';
      schedChip.addEventListener('click', () => { if (sched) sched.restore(); });
      document.body.appendChild(schedChip);
    }
    const t = startAt();
    const label = `Call with ${n} · ${dayWord(t)} ${hm(t)}`;
    schedChip.innerHTML = `${ICON_CAL}<span>${esc(label)}</span>`;
    schedChip.setAttribute('aria-label', `Open again: ${label}`);
    schedChip.classList.toggle('sched-chip--up', !!document.querySelector('.cal-chip:not([hidden])'));   // don't cover the calendar's button
    schedChip.hidden = false;
    schedChip.focus();
  }
  function restore(start) {
    if (schedChip) schedChip.hidden = true;
    if (start && bookable(start)) { setFrom(start); month = new Date(day).getMonth(); year = new Date(day).getFullYear(); }
    if (!dlg.open) dlg.showModal();
    paint();
    hourIn.focus();
  }

  // ----- clicks -----
  dlg.addEventListener('click', (e) => {
    const t = e.target;
    const win = t.closest('[data-win]'), mo = t.closest('[data-month]'), d = t.closest('[data-day]');
    const st = t.closest('[data-step]'), ap = t.closest('[data-ampm]'), ln = t.closest('[data-len]');
    if (win) {
      if (win.dataset.win === 'min') minimize();
      else { max = !max; store.set('studyswap-sched-max', max ? '1' : '0'); paintMax(); }
    } else if (mo && !mo.disabled) {
      const m = new Date(year, month + +mo.dataset.month, 1);
      month = m.getMonth(); year = m.getFullYear();
      paintCal();
      (q(`[data-month="${mo.dataset.month}"]:not(:disabled)`) || q('.sc-day:not(:disabled)')).focus();
    } else if (d && !d.disabled) {
      day = +d.dataset.day;
      paint();
      q(`[data-day="${day}"]`).focus();
    } else if (st) {
      readTyped();
      if (st.dataset.step === 'h') stepHour(+st.dataset.by); else stepMin(+st.dataset.by);
      hourIn.value = String(hour); minIn.value = String(minute).padStart(2, '0');
      paint();
    } else if (ap) {
      pm = ap.dataset.ampm === 'pm';
      paint();
    } else if (ln) {
      len = +ln.dataset.len;
      paint();
    } else if (t.closest('[data-close]')) dlg.close();
  });

  // Hold an arrow button to keep stepping (like setting an alarm)
  let holdTimer = 0;
  dlg.addEventListener('pointerdown', (e) => {
    const st = e.target.closest('[data-step]');
    if (!st) return;
    clearTimeout(holdTimer);
    const again = () => { st.click(); holdTimer = setTimeout(again, 90); };
    holdTimer = setTimeout(again, 450);
  });
  const stopHold = () => clearTimeout(holdTimer);
  dlg.addEventListener('pointerup', stopHold);
  dlg.addEventListener('pointerleave', stopHold);
  dlg.addEventListener('pointercancel', stopHold);

  q('#sched-send').addEventListener('click', async () => {
    readTyped();
    const bad = problem();
    if (bad) { paint(); return; }
    const btn = q('#sched-send');
    const t = startAt();
    btn.disabled = true;
    btn.textContent = 'Sending…';
    try {
      await sendInvite(me, conn.id, other, t, len, q('#sched-topic').value);
      dlg.close();
      toast(`Invite sent for ${dayWord(t)}, ${hm(t)}. ${first} can accept it in your chat.`, 'success');
    } catch (e2) {
      console.error(e2);
      q('#sched-err').textContent = e2.code === 'permission-denied'
        ? 'Calls (and scheduled calls) are only between students at the same school, or this chat ended. You can still chat.'
        : 'Couldn’t send the invite. Check your internet connection, or this chat may have ended.';
      btn.disabled = false;
      btn.textContent = 'Send invite';
    }
  });

  // Re-check when calls change (a new call elsewhere can make this time overlap) and as time passes
  // (and redraw the taken days + times, so a call scheduled anywhere shows up here right away)
  const onChange = () => { if (dlg.open) { paintCal(); paintTaken(); paintSummary(); } };
  subs.add(onChange);

  // ----- close / clean up -----
  let gone = false;
  function destroy() {
    if (gone) return;
    gone = true;
    subs.delete(onChange);
    clearTimeout(holdTimer);
    if (schedChip) { schedChip.remove(); schedChip = null; }
    if (dlg.open) dlg.close();
    dlg.remove();
    if (sched && sched.dlg === dlg) sched = null;
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
  }
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'min') { dlg.returnValue = ''; return; }   // minimized, not closed
    destroy();
  });
  dlg.addEventListener('cancel', () => { dlg.returnValue = ''; });     // Esc closes it for real

  dlg.showModal();
  paint();
  hourIn.focus();
  hourIn.select();
  return { dlg, key: conn.id, restore, destroy, isOpen: () => dlg.open };
}

// ---------- "My free times" (its own window) ----------
// A weekly grid where you mark when you're usually free (saves by itself). Used by the
// calendar's light "you're usually free" shading. Only your connections can read it.
let freeOpen = false;
export async function openFreeTimes(returnFocus) {
  if (!me || freeOpen) return;
  freeOpen = true;
  try { await buildFreeTimes(returnFocus); } catch (e) { console.error(e); freeOpen = false; }
}
async function buildFreeTimes(returnFocus) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog dialog--sched dialog--free';
  dlg.setAttribute('aria-labelledby', 'ft-title');
  dlg.innerHTML = `
    <header class="sched-head">
      <h2 id="ft-title">My free times</h2>
      <span class="sched-win"><button class="icon-btn" type="button" data-silent data-close aria-label="Close" title="Close">${ICON_X}</button></span>
    </header>
    <div class="sched-scroll">
      <p class="sched-lead">Mark when you’re usually free each week. Only your connections can see it. Times are in your time zone (<strong>${esc(zoneName(myZone()))}</strong>).</p>
      <div class="sched-presets" role="group" aria-label="Quick picks">
        <button class="chip-btn" type="button" data-silent data-preset="school">+ Weekdays 3–6 PM</button>
        <button class="chip-btn" type="button" data-silent data-preset="evening">+ Weekdays 6–9 PM</button>
        <button class="chip-btn" type="button" data-silent data-preset="weekend">+ Weekends 12–5 PM</button>
        <button class="chip-btn chip-btn--clear" type="button" data-silent data-preset="clear">Clear all</button>
      </div>
      <p class="field-hint">${window.matchMedia('(pointer: coarse)').matches ? 'Tap a box to mark it free. Tap again to undo.' : 'Click a box, or click and drag to mark many. Keyboard: arrow keys to move, Space to mark.'}</p>
      <div class="ft-wrap">
        <div class="ft" role="grid" aria-label="Your free times each week" aria-describedby="ft-status"></div>
      </div>
    </div>
    <footer class="sched-foot">
      <p class="sched-saved" id="ft-status" aria-live="polite"></p>
      <button class="btn btn--primary btn--sm" type="button" data-silent data-close>Done</button>
    </footer>`;
  document.body.appendChild(dlg);
  const q = (s) => dlg.querySelector(s);
  const mine = await loadAvailability(me.uid);
  let days = (mine && mine.days.slice()) || emptyDays();

  const grid = q('.ft');
  const short = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const slotLabel = (i) => clockWords(FIRST_HOUR * 60 + i * 30);
  let html = `<div class="ft-row ft-row--head" role="row"><span class="ft-corner" role="columnheader"><span class="sr-only">Time</span></span>${short.map((d, j) => `<span class="ft-day" role="columnheader" aria-label="${DAYS[j]}"><span class="ft-day-long">${d}</span><span class="ft-day-short" aria-hidden="true">${d.charAt(0)}</span></span>`).join('')}</div>`;
  for (let i = 0; i < SLOTS; i++) {
    html += `<div class="ft-row${i % 2 ? '' : ' ft-row--hour'}" role="row"><span class="ft-time" role="rowheader">${i % 2 ? '<span class="sr-only">' + slotLabel(i) + '</span>' : slotLabel(i).replace(':00', '')}</span>`;
    for (let j = 0; j < 7; j++) html += `<span role="gridcell"><button class="ft-cell" type="button" data-silent data-d="${j}" data-s="${i}" tabindex="-1" aria-pressed="false" aria-label="${DAYS[j]} ${slotLabel(i)}"></button></span>`;
    html += '</div>';
  }
  grid.innerHTML = html;
  const cellAt = (d, s) => grid.querySelector(`[data-d="${d}"][data-s="${s}"]`);
  const isOn = (d, s) => days[d].charAt(s) === '1';
  const setCell = (d, s, on) => {
    days[d] = days[d].slice(0, s) + (on ? '1' : '0') + days[d].slice(s + 1);
    cellAt(d, s).setAttribute('aria-pressed', String(on));
  };
  const paintGrid = () => { for (let d = 0; d < 7; d++) for (let s = 0; s < SLOTS; s++) cellAt(d, s).setAttribute('aria-pressed', String(isOn(d, s))); };
  paintGrid();

  let focusD = 0, focusS = 16;   // start the keyboard on Monday 3:00 PM
  cellAt(focusD, focusS).tabIndex = 0;
  const moveFocus = (d, s) => {
    cellAt(focusD, focusS).tabIndex = -1;
    focusD = Math.max(0, Math.min(6, d));
    focusS = Math.max(0, Math.min(SLOTS - 1, s));
    const c = cellAt(focusD, focusS);
    c.tabIndex = 0;
    c.focus();
  };

  // saving (by itself, a moment after you stop changing things)
  let saveTimer = 0, dirty = false;
  const status = q('#ft-status');
  const countFree = () => days.reduce((k, d) => k + d.split('1').length - 1, 0);
  const hoursText = () => { const h = countFree() / 2; return `${h} hour${h === 1 ? '' : 's'} a week`; };
  const paintStatus = (text) => { status.textContent = text || (countFree() ? `${hoursText()} marked free` : 'No free times marked yet'); };
  paintStatus();
  function saveNow() {
    clearTimeout(saveTimer);
    if (!dirty) return;
    dirty = false;
    const snapshot = days.slice();
    paintStatus('Saving…');
    saveAvailability(me.uid, snapshot)
      .then(() => { document.dispatchEvent(new CustomEvent('studyswap:free-times', { detail: { days: snapshot, tz: myZone() } })); if (!dirty) paintStatus(`Saved · ${hoursText()} free`); })
      .catch((e2) => { console.error(e2); dirty = true; paintStatus('Couldn’t save. Check your internet connection; we’ll try again.'); saveTimer = setTimeout(saveNow, 5000); });
  }
  const changedGrid = () => { dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 700); paintStatus('Saving…'); };

  // Mouse: press and drag to paint. Touch: tap toggles (so you can still scroll the grid).
  let paint = null, lastPointer = '';
  grid.addEventListener('pointerdown', (e) => {
    lastPointer = e.pointerType;
    const c = e.target.closest('.ft-cell');
    if (!c || e.pointerType === 'touch' || e.button !== 0) return;
    e.preventDefault();
    const d = +c.dataset.d, s = +c.dataset.s;
    paint = !isOn(d, s);
    setCell(d, s, paint);
    moveFocus(d, s);
    changedGrid();
  });
  grid.addEventListener('pointerover', (e) => {
    if (paint === null) return;
    const c = e.target.closest('.ft-cell');
    if (!c) return;
    const d = +c.dataset.d, s = +c.dataset.s;
    if (isOn(d, s) !== paint) { setCell(d, s, paint); changedGrid(); }
  });
  const endPaint = () => { paint = null; };
  window.addEventListener('pointerup', endPaint);
  window.addEventListener('pointercancel', endPaint);
  grid.addEventListener('click', (e) => {
    const c = e.target.closest('.ft-cell');
    if (!c) return;
    if (e.detail !== 0 && lastPointer !== 'touch') return;   // the mouse already did it on press
    const d = +c.dataset.d, s = +c.dataset.s;
    setCell(d, s, !isOn(d, s));
    moveFocus(d, s);
    changedGrid();
  });
  grid.addEventListener('keydown', (e) => {
    const k = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (k) { e.preventDefault(); moveFocus(focusD + k[0], focusS + k[1]); }
    else if (e.key === 'Home') { e.preventDefault(); moveFocus(0, focusS); }
    else if (e.key === 'End') { e.preventDefault(); moveFocus(6, focusS); }
  });
  q('.sched-presets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    const set = (dayList, fromH, toH) => dayList.forEach((d) => { for (let s = (fromH - FIRST_HOUR) * 2; s < (toH - FIRST_HOUR) * 2; s++) setCell(d, s, true); });
    if (b.dataset.preset === 'school') set([0, 1, 2, 3, 4], 15, 18);
    else if (b.dataset.preset === 'evening') set([0, 1, 2, 3, 4], 18, 21);
    else if (b.dataset.preset === 'weekend') set([5, 6], 12, 17);
    else { days = emptyDays(); paintGrid(); }
    changedGrid();
  });
  dlg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) dlg.close(); });
  dlg.addEventListener('close', () => {
    saveNow();
    window.removeEventListener('pointerup', endPaint);
    window.removeEventListener('pointercancel', endPaint);
    dlg.remove();
    freeOpen = false;
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
  });
  dlg.showModal();
  // Open the grid at your first marked time (or 3:00 PM), since most people are free after school
  const wrap = q('.ft-wrap');
  const firstOn = Math.min(...days.map((d) => (d.indexOf('1') < 0 ? SLOTS : d.indexOf('1'))));
  const r = cellAt(0, firstOn < SLOTS ? firstOn : 16).closest('.ft-row');
  wrap.scrollTop = Math.max(0, r.offsetTop - q('.ft-row--head').offsetHeight - 12);
  cellAt(focusD, focusS).focus({ preventScroll: true });
}
