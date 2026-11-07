// Help requests and helper matching (Firestore). Used by Home and Ask for help.
//   requests/{id}  one help request. Students at the same school can read it (firestore.rules).
// Matching is plain rules, no scores: a helper is a student at your school who listed
// the topic you asked about (or a topic that shares a word with it) and has
// "Suggest me as a helper" on. Every match says why.
import {
  collection, query, where, limit, getDocs, addDoc, doc, updateDoc, deleteDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';

export const MAX_OPEN = 5;   // keep it fair: up to 5 open requests per person at a time

const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['and', 'the', 'of', 'in', 'for', 'to', 'a', 'an', 'with', 'on', 'how', 'i', 'my']);
// "quadratics" and "quadratic" count as the same word (drop a plural ending)
const stem = (w) => (w.length > 4 ? w.replace(/(es|s)$/, '') : w);
const words = (t) => norm(t).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map(stem);

// Why does `skill` fit `topic`? Returns '' if it doesn't.
export function matchReason(skill, topic) {
  const s = norm(skill);
  const t = norm(topic);
  if (!s || !t) return '';
  if (s === t) return `Listed “${skill}” as a topic they can help with.`;
  if (s.includes(t) || t.includes(s)) return `Listed “${skill}”, which covers “${topic}”.`;
  const tw = words(topic);
  const shared = words(skill).filter((w) => tw.includes(w));
  return shared.length ? `Listed “${skill}”, which is related to “${topic}”.` : '';
}

// All requests at my school, newest first.
export async function loadSchoolRequests(school) {
  const snap = await getDocs(query(collection(db, 'requests'), where('school', '==', school), limit(200)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
}

export async function postRequest(me, profile, fields) {
  return addDoc(collection(db, 'requests'), {
    uid: me.uid,
    firstName: me.first,
    lastInitial: (me.last || '').charAt(0).toUpperCase(),
    level: me.levelKey,
    school: me.school,
    avatarColor: profile.avatarColor || 'blue',
    topic: fields.topic.slice(0, 60),
    course: fields.course.slice(0, 40),
    deadline: fields.deadline.slice(0, 30),
    details: fields.details.slice(0, 300),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export async function setRequestStatus(id, status) {
  await updateDoc(doc(db, 'requests', id), { status, updatedAt: serverTimestamp() });
}

export async function deleteMyRequests(uid, school) {
  const snap = await getDocs(query(collection(db, 'requests'), where('school', '==', school), where('uid', '==', uid)));
  for (const d of snap.docs) await deleteDoc(d.ref);
}

// Students at my school (public profile part only), not including me.
export async function loadSchoolProfiles(school, myUid) {
  const snap = await getDocs(query(collection(db, 'profiles'), where('school', '==', school), limit(300)));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((p) => p.uid !== myUid);
}

// Classmates who could help with `topic`, best fits first, each with a reason.
export function findHelpers(profiles, topic, max = 5) {
  const out = [];
  for (const p of profiles) {
    if (p.suggest === false) continue;
    let reason = '';
    let exact = false;
    for (const skill of p.skills || []) {
      const r = matchReason(skill, topic);
      if (r) { reason = r; exact = norm(skill) === norm(topic); if (exact) break; }
    }
    if (reason) out.push({ ...p, reason, exact });
  }
  out.sort((a, b) => Number(b.exact) - Number(a.exact) || a.firstName.localeCompare(b.firstName));
  return out.slice(0, max);
}

export const LEVELS = { middle: 'Middle school', high: 'High school', college: 'College' };
export const initialsOf = (p) => ((p.firstName || '?').charAt(0) + (p.lastInitial || '')).toUpperCase();
export const shortName = (p) => p.firstName + (p.lastInitial ? ' ' + p.lastInitial + '.' : '');
export function timeAgo(ts) {
  const t = ms(ts);
  if (!t) return 'just now';
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + ' min ago';
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + (hrs === 1 ? ' hour ago' : ' hours ago');
  const days = Math.round(hrs / 24);
  return days === 1 ? 'yesterday' : days + ' days ago';
}
