// Scheduling calls: your weekly free times + call invites between two connected classmates.
// No buttons or pop-ups here (that's js/schedule-ui.js); this file only talks to Firestore
// and does the time math.
//
//   availability/{uid}     your usual free times each week, in YOUR time zone:
//                          { days: [7 strings, Monday first], tz: 'America/Chicago', updatedAt }
//                          Each day string has 32 characters, one per half hour from 7:00 AM to
//                          11:00 PM: '1' = free, '0' = not free. Only you and your accepted
//                          connections can read it (firestore.rules).
//   scheduledCalls/{id}    one call invite: { from, to, members, connId, startAt, minutes, topic,
//                          status, cancelledBy, createdAt, updatedAt }
//                          status: pending -> accepted | declined, or cancelled by either person.
//                          Only the two people can see it. Only the invited person can accept.
//
// Times are saved as real moments (Firestore timestamps), so each person sees them in their own
// time zone. No emails or phone notifications (those would need a paid server): reminders only
// show while StudySwap is open (js/schedule-ui.js).
import {
  collection, doc, query, where, limit, onSnapshot, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  serverTimestamp, Timestamp
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';

export const FIRST_HOUR = 7;                 // the grid starts at 7:00 AM
export const LAST_HOUR = 23;                 // ...and ends at 11:00 PM
export const SLOTS = (LAST_HOUR - FIRST_HOUR) * 2;   // 32 half hours a day
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const LENGTHS = [30, 45, 60, 90];     // call lengths you can pick (minutes)
export const DAYS_AHEAD = 14;                // the calendar shows the next 2 weeks
export const MAX_OPEN = 5;                   // at most 5 waiting/upcoming invites with one person
const HALF = 30 * 60000;

export const myZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } };
const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);
export const emptyDays = () => DAYS.map(() => '0'.repeat(SLOTS));
const pairId = (a, b) => (a < b ? a + '_' + b : b + '_' + a);

// ---------- Time zones ----------
// What day and time is it in time zone `tz` at moment `t`? -> { day: 0 (Mon) .. 6 (Sun), hour, minute }
const partsCache = new Map();
function zoneParts(t, tz) {
  let f = partsCache.get(tz);
  if (!f) {
    try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }); }
    catch (e) { f = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }); }   // unknown zone: use ours
    partsCache.set(tz, f);
  }
  const p = {};
  f.formatToParts(new Date(t)).forEach((x) => { p[x.type] = x.value; });
  return { day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), hour: +p.hour % 24, minute: +p.minute };
}

// Is this person free during the half hour that starts at moment t?
export function freeAt(avail, t) {
  if (!avail || !avail.days) return false;
  const { day, hour, minute } = zoneParts(t, avail.tz || myZone());
  const i = (hour - FIRST_HOUR) * 2 + (minute >= 30 ? 1 : 0);
  return day >= 0 && i >= 0 && i < SLOTS && avail.days[day].charAt(i) === '1';
}
// Free for the whole call (every half hour from start to end)?
export function freeFor(avail, start, minutes) {
  for (let t = start; t < start + minutes * 60000; t += HALF) if (!freeAt(avail, t)) return false;
  return true;
}
export const hasAny = (avail) => !!(avail && avail.days && avail.days.some((d) => d.includes('1')));

// The start times on one day of YOUR calendar: every half hour from 7:00 AM to 10:30 PM.
// (Built from the date, not by adding minutes, so clock changes in spring/fall stay correct.)
export function startsOn(date) {
  const out = [];
  for (let i = 0; i < SLOTS; i++) {
    out.push(new Date(date.getFullYear(), date.getMonth(), date.getDate(), FIRST_HOUR + Math.floor(i / 2), (i % 2) * 30).getTime());
  }
  return out;
}
// The next 14 days, starting today (midnight of each day, your time)
export function nextDays(now = Date.now()) {
  const d = new Date(now);
  return Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + i));
}
// A start time must be at least 10 minutes from now (so the other person has a chance to see it)
export const SOONEST_MS = 10 * 60000;
export const bookable = (t, now = Date.now()) => t >= now + SOONEST_MS && t < now + DAYS_AHEAD * 86400000;

// ---------- Free times ----------
export async function loadAvailability(uid) {
  try {
    const s = await getDoc(doc(db, 'availability', uid));
    if (!s.exists()) return null;
    const d = s.data();
    return Array.isArray(d.days) && d.days.length === 7 ? d : null;
  } catch (err) { return null; }   // not allowed (not connected) or offline: treat as "no free times"
}
export async function saveAvailability(uid, days) {
  await setDoc(doc(db, 'availability', uid), { days, tz: myZone().slice(0, 64), updatedAt: serverTimestamp() });
}

// ---------- Invites ----------
const shape = (d) => {
  const x = d.data({ serverTimestamps: 'estimate' });
  return { id: d.id, ...x, startMs: ms(x.startAt), endMs: ms(x.startAt) + (x.minutes || 0) * 60000 };
};
// All invites you're part of (sent or received). Calls onChange(list) now and on every change.
export function watchInvites(uid, onChange, onError) {
  return onSnapshot(query(collection(db, 'scheduledCalls'), where('members', 'array-contains', uid), limit(300)),
    (snap) => onChange(snap.docs.map(shape), snap.docChanges().map((c) => ({ type: c.type, invite: shape(c.doc) }))), onError);
}

// other = { uid }. Returns the new invite's id.
export async function sendInvite(me, connId, other, startMs, minutes, topic) {
  const ref = await addDoc(collection(db, 'scheduledCalls'), {
    from: me.uid, to: other.uid, members: [me.uid, other.uid].sort(), connId,
    startAt: Timestamp.fromMillis(startMs), minutes, topic: (topic || '').trim().slice(0, 60),
    status: 'pending', cancelledBy: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  return ref.id;
}
export async function answerInvite(id, accept) {
  await updateDoc(doc(db, 'scheduledCalls', id), { status: accept ? 'accepted' : 'declined', updatedAt: serverTimestamp() });
}
export async function cancelInvite(id, uid) {
  await updateDoc(doc(db, 'scheduledCalls', id), { status: 'cancelled', cancelledBy: uid, updatedAt: serverTimestamp() });
}
export async function dismissInvite(id) { await deleteDoc(doc(db, 'scheduledCalls', id)); }

// Removing or blocking someone cancels every upcoming invite with them.
export async function cancelAllWith(myUid, otherUid) {
  const connId = pairId(myUid, otherUid);
  const snap = await getDocs(query(collection(db, 'scheduledCalls'), where('members', 'array-contains', myUid), limit(300)));
  await Promise.all(snap.docs.map(shape)
    .filter((i) => i.connId === connId && ['pending', 'accepted'].includes(i.status))
    .map((i) => cancelInvite(i.id, myUid).catch(() => {})));
}

// Old invites (ended more than a week ago) are tidied away.
export function tidyOld(list, now = Date.now()) {
  list.filter((i) => i.endMs && i.endMs < now - 7 * 86400000).forEach((i) => dismissInvite(i.id).catch(() => {}));
}

// Account deletion: your free times and every invite you're part of.
export async function deleteMySchedule(uid) {
  const snap = await getDocs(query(collection(db, 'scheduledCalls'), where('members', 'array-contains', uid)));
  for (const d of snap.docs) await deleteDoc(d.ref).catch(() => {});
  await deleteDoc(doc(db, 'availability', uid)).catch(() => {});
}
