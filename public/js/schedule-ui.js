// Scheduling calls: what you see. (The Firestore + time math part is js/schedule.js.)
//   - "Schedule a call" window (calendar button in a chat): the next 14 days, with the times
//     you're BOTH free highlighted. Pick a time + length + what you'll study, and send an invite.
//   - "My free times": a weekly grid where you mark when you're usually free (saves by itself).
//   - Invite cards (in the chat, and "Upcoming calls" on Connections): Accept / Decline / Cancel.
//   - While StudySwap is open: a pop-up 5 minutes before a confirmed call, and a "Call now"
//     button when it starts. Only the person who sent the invite gets "Call now", so you two
//     never call each other at the same moment.
//   - Small notes (toasts) when someone invites you, accepts, declines or cancels.
// js/auth-guard.js starts this on every signed-in page. js/connections.js shows the cards.
import {
  DAYS, SLOTS, FIRST_HOUR, LENGTHS, MAX_OPEN, myZone, emptyDays, freeAt, freeFor, hasAny, startsOn, nextDays, bookable,
  loadAvailability, saveAvailability, watchInvites, sendInvite, answerInvite, cancelInvite, dismissInvite, tidyOld
} from './schedule.js';
import { watchConnections, loadBlocks } from './social.js';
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
const wdFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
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
function theirClock(t, tz) {   // "5:00 PM" in their time zone, or '' if it's the same as ours
  try {
    const theirs = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(new Date(t));
    const ours = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(new Date(t));
    return theirs === ours ? '' : theirs;
  } catch (e) { return ''; }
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
  else if (st === 'waiting' || st === 'confirmed' || st === 'soon') actions = btn('cancel', st === 'waiting' ? 'Cancel invite' : 'Cancel call');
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
  watchConnections(me.uid, (list) => {
    conns = new Map(list.map((c) => [c.id, c]));
    if (!gotConns) {
      gotConns = true;
      const queued = pendingChanges;
      pendingChanges = [];
      if (queued.length) noteChanges(queued.map(({ type, invite, first }) => ({ type, invite, first })), false);
    }
    changed();
  }, (err) => console.error('Could not load connections for invites', err));
}

// ---------- The "Schedule a call" window ----------
// conn = the connection ({ id, topic, ... }), other = { uid, firstName, lastInitial, avatarColor }.
// tab = 'pick' (default) or 'free'. With conn = null it only shows "My free times".
let myAvail = null, opening = false;
// startMs (optional) = a start time to pick for you (from clicking the calendar).
export async function openScheduler(conn, other, returnFocus, tab = 'pick', startMs = 0) {
  if (!me || opening || document.querySelector('.dialog--sched')) return;
  opening = true;
  try { await buildScheduler(conn, other, returnFocus, tab, startMs); } finally { opening = false; }
}
async function buildScheduler(conn, other, returnFocus, tab, startMs) {
  const onlyFree = !conn;
  const n = nameOf(other), first = firstOf(other);
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog dialog--sched';
  dlg.setAttribute('aria-labelledby', 'sched-title');
  dlg.innerHTML = `
    <div class="sched-head">
      <h2 id="sched-title">${onlyFree ? 'My free times' : `Schedule a call with ${esc(n)}`}</h2>
      <button class="icon-btn" type="button" data-silent data-close aria-label="Close">${ICON_X}</button>
    </div>
    <div class="sched-tabs" role="tablist" aria-label="Scheduling"${onlyFree ? ' hidden' : ''}>
      <button class="sched-tab" type="button" role="tab" id="st-pick" aria-controls="sp-pick" data-silent data-tab="pick">Pick a time</button>
      <button class="sched-tab" type="button" role="tab" id="st-free" aria-controls="sp-free" data-silent data-tab="free">My free times</button>
    </div>

    <section class="sched-panel" id="sp-pick" role="tabpanel" aria-labelledby="st-pick" hidden>
      <div class="sched-info" id="sched-info"></div>
      <div class="sched-best" id="sched-best" hidden>
        <p class="field-label" id="sched-best-label">Times that fit you both</p>
        <div class="sched-best-list" role="group" aria-labelledby="sched-best-label"></div>
      </div>
      <div class="field">
        <p class="field-label" id="sched-day-label">Day</p>
        <div class="sched-days" role="group" aria-labelledby="sched-day-label"></div>
      </div>
      <div class="sched-row">
        <div class="field sched-len">
          <label class="field-label" for="sched-len">How long</label>
          <select class="input input--sm" id="sched-len">${LENGTHS.map((m) => `<option value="${m}">${m < 60 ? m + ' minutes' : m === 60 ? '1 hour' : '1.5 hours'}</option>`).join('')}</select>
        </div>
        <ul class="sched-legend" aria-label="Colors">
          <li><i class="key key--both" aria-hidden="true"></i>You’re both free</li>
          <li><i class="key key--one" aria-hidden="true"></i>One of you is free</li>
        </ul>
      </div>
      <div class="field">
        <p class="field-label" id="sched-time-label">Start time</p>
        <div class="sched-times" role="group" aria-labelledby="sched-time-label"></div>
      </div>
      <div class="field">
        <label class="field-label" for="sched-topic">What will you study? <span class="field-opt">(optional)</span></label>
        <input class="input" id="sched-topic" maxlength="60" autocomplete="off" placeholder="e.g. Practice problems for Friday’s quiz">
      </div>
      <p class="sched-summary" id="sched-summary" aria-live="polite"></p>
      <p class="field-error" id="sched-err" role="alert"></p>
      <div class="dialog-actions">
        <button class="btn btn--ghost" type="button" data-silent data-close>Cancel</button>
        <button class="btn btn--primary btn--sm" type="button" data-silent id="sched-send">Send invite</button>
      </div>
    </section>

    <section class="sched-panel" id="sp-free" role="tabpanel" aria-labelledby="st-free" hidden>
      <p>Mark the times you’re usually free each week, so classmates can pick a time that works for you. Only your connections can see them.</p>
      <p class="field-hint">Times are in your time zone: <strong>${esc(zoneName(myZone()))}</strong>.</p>
      <div class="sched-presets" role="group" aria-label="Quick picks">
        <button class="chip-btn" type="button" data-silent data-preset="school">+ Weekdays 3–6 PM</button>
        <button class="chip-btn" type="button" data-silent data-preset="evening">+ Weekdays 6–9 PM</button>
        <button class="chip-btn" type="button" data-silent data-preset="weekend">+ Weekends 12–5 PM</button>
        <button class="chip-btn chip-btn--clear" type="button" data-silent data-preset="clear">Clear all</button>
      </div>
      <p class="field-hint ft-tip">${window.matchMedia('(pointer: coarse)').matches ? 'Tap a box to mark it free. Tap again to undo.' : 'Click a box to mark it free, or click and drag to mark many. Keyboard: arrow keys to move, Space to mark.'}</p>
      <div class="ft-wrap">
        <div class="ft" role="grid" aria-label="Your free times each week" aria-describedby="ft-status"></div>
      </div>
      <div class="dialog-actions dialog-actions--split">
        <p class="sched-saved" id="ft-status" aria-live="polite"></p>
        <button class="btn btn--primary btn--sm" type="button" data-silent id="ft-done">${onlyFree ? 'Done' : 'Done, pick a time'}</button>
      </div>
    </section>`;
  document.body.appendChild(dlg);
  const q = (s) => dlg.querySelector(s);

  // ----- load both people's free times -----
  const [mineA, theirs] = await Promise.all([loadAvailability(me.uid), onlyFree ? null : loadAvailability(other.uid)]);
  myAvail = mineA;
  let days = (myAvail && myAvail.days.slice()) || emptyDays();
  const meAvail = () => ({ days, tz: myZone() });

  // ----- tabs -----
  function showTab(t) {
    dlg.querySelectorAll('.sched-tab').forEach((b) => {
      const on = b.dataset.tab === t;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    q('#sp-pick').hidden = t !== 'pick';
    q('#sp-free').hidden = t !== 'free';
    if (t === 'pick') paintPick();
    else if (!scrolled) requestAnimationFrame(scrollGrid);
  }
  dlg.querySelectorAll('.sched-tab').forEach((b) => {
    b.addEventListener('click', () => { showTab(b.dataset.tab); });
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const other2 = dlg.querySelector(`.sched-tab:not([data-tab="${b.dataset.tab}"])`);
      other2.focus();
      showTab(other2.dataset.tab);
    });
  });

  // ----- Pick a time -----
  const allDays = nextDays();
  let len = 30, dayI = -1, pick = 0;
  if (startMs && bookable(startMs)) {   // a time picked on the calendar
    const i = allDays.findIndex((d) => sameDay(d, startMs));
    if (i >= 0) { dayI = i; pick = startMs; }
  }
  const lenSel = q('#sched-len');
  q('#sched-topic').value = conn && conn.topic ? String(conn.topic).slice(0, 60) : '';
  const kind = (t) => {
    const a = freeFor(meAvail(), t, len), b = freeFor(theirs, t, len);
    return a && b ? 'both' : a ? 'me' : b ? 'them' : '';
  };
  const fitsOn = (d) => startsOn(d).filter((t) => bookable(t) && kind(t) === 'both');
  function paintPick() {
    if (onlyFree) return;
    const mineHas = hasAny(meAvail()), theirsHas = hasAny(theirs);
    const info = [];
    if (!theirsHas) info.push(`${esc(first)} hasn’t marked their free times yet, so only yours are shown. Pick any time and ${esc(first)} can accept or decline.`);
    if (!mineHas) info.push(`Mark your free times in <button class="text-link" type="button" data-silent data-goto="free">My free times</button> so StudySwap can show when you’re both free.`);
    if (theirs && theirs.tz && theirClock(Date.now(), theirs.tz)) info.push(`${esc(first)} is in a different time zone (${esc(zoneName(theirs.tz))}). All times here are yours.`);
    q('#sched-info').innerHTML = info.map((t) => `<p>${t}</p>`).join('');
    q('#sched-info').hidden = !info.length;

    // best times: the earliest time that fits on each of the next days (up to 4)
    const best = [];
    for (const d of allDays) { const f = fitsOn(d); if (f.length) best.push(f[0]); if (best.length === 4) break; }
    q('#sched-best').hidden = !best.length;
    q('#sched-best .sched-best-list').innerHTML = best.map((t) => `<button class="chip-btn chip-btn--both" type="button" data-silent data-best="${t}" aria-pressed="${t === pick}">${esc(dayWord(t))}, ${esc(hm(t))}</button>`).join('');

    if (dayI < 0) {   // first time: open the first day with a time that fits, else the first day with any time left
      dayI = allDays.findIndex((d) => fitsOn(d).length);
      if (dayI < 0) dayI = allDays.findIndex((d) => startsOn(d).some((t) => bookable(t)));
      if (dayI < 0) dayI = 0;
    }
    q('.sched-days').innerHTML = allDays.map((d, i) => {
      const fit = theirsHas && mineHas ? fitsOn(d).length : 0;
      const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : wdFmt.format(d);
      return `<button class="sched-day" type="button" data-silent data-day="${i}" aria-pressed="${i === dayI}"
        aria-label="${esc(longDateFmt.format(d))}${fit ? `, ${fit} time${fit > 1 ? 's' : ''} you’re both free` : ''}">
        <span class="sd-wd">${esc(label)}</span><span class="sd-date">${esc(monFmt.format(d))} ${d.getDate()}</span>
        <span class="sd-fit">${fit ? `${fit} fit` : ''}</span></button>`;
    }).join('');

    const starts = startsOn(allDays[dayI]).filter((t) => bookable(t));
    q('.sched-times').innerHTML = starts.length ? starts.map((t) => {
      const k = kind(t);
      const words = { both: 'you’re both free', me: `only you’re free${theirsHas ? '' : ` (${first}’s free times unknown)`}`, them: `only ${first} is free`, '': theirsHas || mineHas ? 'neither of you marked this time free' : '' }[k];
      return `<button class="sched-time${k ? ' sched-time--' + (k === 'both' ? 'both' : 'one') : ''}" type="button" data-silent data-time="${t}" aria-pressed="${t === pick}"
        aria-label="${esc(hm(t))}${words ? ', ' + esc(words) : ''}">${esc(hm(t))}</button>`;
    }).join('') : '<p class="empty-note">No more times today. Pick another day.</p>';
    paintSummary();
  }
  function paintSummary() {
    const s = q('#sched-summary');
    if (!pick) { s.textContent = 'Pick a day and a start time.'; return; }
    const end = pick + len * 60000;
    const k = kind(pick);
    const theirT = theirs && theirs.tz ? theirClock(pick, theirs.tz) : '';
    s.innerHTML = `<strong>${esc(dayWord(pick, true))}, ${esc(range(pick, end))}</strong>`
      + (theirT ? ` <span class="sched-their">(${esc(theirT)} for ${esc(first)})</span>` : '')
      + (k === 'both' ? ' <span class="plan-status plan-status--ok">You’re both free</span>' : '');
  }
  dlg.addEventListener('click', (e) => {
    const t = e.target;
    const day = t.closest('[data-day]'), time = t.closest('[data-time]'), best = t.closest('[data-best]'), go = t.closest('[data-goto]');
    if (day) {
      dayI = +day.dataset.day;
      if (pick && !sameDay(pick, allDays[dayI])) pick = 0;
      paintPick();
      q(`[data-day="${dayI}"]`).focus();
    } else if (time) {
      pick = +time.dataset.time;
      q('#sched-err').textContent = '';
      paintPick();
      q(`[data-time="${pick}"]`).focus();
    } else if (best) {
      pick = +best.dataset.best;
      dayI = allDays.findIndex((d) => sameDay(d, pick));
      q('#sched-err').textContent = '';
      paintPick();
      const tb = q(`[data-time="${pick}"]`);
      if (tb) { tb.focus(); tb.scrollIntoView({ block: 'nearest' }); }
    } else if (go) {
      showTab('free');
      q('#st-free').focus();
    } else if (t.closest('[data-close]')) dlg.close();
  });
  lenSel.addEventListener('change', () => { len = +lenSel.value; paintPick(); });

  q('#sched-send').addEventListener('click', async () => {
    const err = q('#sched-err');
    const btn = q('#sched-send');
    if (!pick) { err.textContent = 'Pick a start time first.'; q('.sched-times button, .sched-days button').focus(); return; }
    if (!bookable(pick)) { err.textContent = 'That time is too soon or has passed. Pick a later time.'; pick = 0; paintPick(); return; }
    const open = invites.filter((i) => i.connId === conn.id && ['pending', 'accepted'].includes(i.status) && i.endMs > Date.now());
    if (open.length >= MAX_OPEN) { err.textContent = `You already have ${MAX_OPEN} calls planned or waiting with ${first}. Cancel one first.`; return; }
    const end = pick + len * 60000;
    const clash = invites.find((i) => ['pending', 'accepted'].includes(i.status) && i.startMs < end && pick < i.endMs && i.endMs > Date.now());
    if (clash) {
      err.textContent = clash.connId === conn.id
        ? `You already have a call with ${first} at that time (${when(clash)}).`
        : `That overlaps another call you have planned (${when(clash)}). Pick a different time.`;
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Sending…';
    try {
      await sendInvite(me, conn.id, other, pick, len, q('#sched-topic').value);
      dlg.close();
      toast(`Invite sent for ${dayWord(pick)}, ${hm(pick)}. ${first} can accept it in your chat.`, 'success');
    } catch (e2) {
      console.error(e2);
      err.textContent = 'Couldn’t send the invite. Check your internet connection, or this chat may have ended.';
      btn.disabled = false;
      btn.textContent = 'Send invite';
    }
  });

  // ----- My free times (weekly grid) -----
  const grid = q('.ft');
  const short = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const slotLabel = (i) => {
    const h = FIRST_HOUR + Math.floor(i / 2), m = i % 2 ? '30' : '00';
    return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
  };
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
    const c = cellAt(d, s);
    c.setAttribute('aria-pressed', String(on));
  };
  const paintGrid = () => { for (let d = 0; d < 7; d++) for (let s = 0; s < SLOTS; s++) cellAt(d, s).setAttribute('aria-pressed', String(isOn(d, s))); };
  paintGrid();
  // Open the grid at your first marked time (or 3:00 PM), since most people are free after school
  let scrolled = false;
  function scrollGrid() {
    const wrap = q('.ft-wrap');
    if (!wrap.clientHeight) return;
    scrolled = true;
    const firstOn = Math.min(...days.map((d) => (d.indexOf('1') < 0 ? SLOTS : d.indexOf('1'))));
    const row = cellAt(0, firstOn < SLOTS ? firstOn : 16).closest('.ft-row');
    wrap.scrollTop = Math.max(0, row.offsetTop - q('.ft-row--head').offsetHeight - 12);
  }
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
  let saveTimer = 0, dirty = false, saving = null;
  const status = q('#ft-status');
  const countFree = () => days.reduce((n, d) => n + d.split('1').length - 1, 0);
  function paintStatus(text) {
    const hrs = countFree() / 2;
    status.textContent = text || (hrs ? `${hrs} hour${hrs === 1 ? '' : 's'} a week marked free` : 'No free times marked yet');
  }
  paintStatus();
  async function saveNow() {
    clearTimeout(saveTimer);
    if (!dirty) return saving;
    dirty = false;
    const snapshot = days.slice();
    paintStatus('Saving…');
    saving = saveAvailability(me.uid, snapshot)
      .then(() => { myAvail = { days: snapshot, tz: myZone() }; document.dispatchEvent(new CustomEvent('studyswap:free-times', { detail: myAvail })); if (!dirty) paintStatus(`Saved · ${countFree() / 2} hour${countFree() === 2 ? '' : 's'} a week free`); })
      .catch((e2) => { console.error(e2); dirty = true; paintStatus('Couldn’t save. Check your internet connection; we’ll try again.'); saveTimer = setTimeout(saveNow, 5000); });
    return saving;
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
  q('#ft-done').addEventListener('click', async () => {
    saveNow();
    if (onlyFree) dlg.close();
    else { showTab('pick'); q('#st-pick').focus(); }
  });

  dlg.addEventListener('close', () => {
    saveNow();
    window.removeEventListener('pointerup', endPaint);
    window.removeEventListener('pointercancel', endPaint);
    dlg.remove();
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
  });
  showTab(onlyFree ? 'free' : tab);
  dlg.showModal();
  if (!q('#sp-free').hidden) scrollGrid();
  if (!onlyFree && tab === 'pick') {
    const first2 = (pick && q(`[data-time="${pick}"]`)) || q('.sched-best-list button') || q('.sched-day[aria-pressed="true"]');
    if (first2) first2.focus({ preventScroll: true });
    dlg.scrollTop = 0;
  } else cellAt(focusD, focusS).focus({ preventScroll: true });
}

export const openFreeTimes = (returnFocus) => openScheduler(null, null, returnFocus, 'free');
