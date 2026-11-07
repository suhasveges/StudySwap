// Swap posts and mutual-swap matching (Firestore). Used by Home and the Swap page.
//   requests/{id}  one swap post: what I need help with (topic) + what I can help with (offers).
//                  Students at the same school can read it (firestore.rules).
// Matching is plain rules, no scores. Two students are a mutual swap when
// I can help with something they need AND they can help with something I need.
// That can come from an open swap post, or from the topics on their profile
// ("Topics I can help with" + "Topics I want help with"). Every match says why.
import {
  collection, query, where, limit, getDocs, addDoc, doc, updateDoc, deleteDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';

export const MAX_OPEN = 5;   // keep it fair: up to 5 open swap posts per person at a time
export const MAX_OFFERS = 8; // up to 8 "I can help with" skills per post (same as the profile)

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

// A swap post always lists what you can help with. Old one-way help requests
// (from before swaps) have no "offers", so they're skipped.
export const isSwap = (r) => Array.isArray(r.offers) && r.offers.length > 0;

// All swap posts at my school, newest first.
export async function loadSchoolRequests(school) {
  const snap = await getDocs(query(collection(db, 'requests'), where('school', '==', school), limit(200)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter(isSwap).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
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
    offers: fields.offers.slice(0, MAX_OFFERS).map((o) => o.slice(0, 40)),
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

// "Topics I want help with" of students at my school who show them to their class
// (the rules only let me read those). Map: uid -> list of topics.
export async function loadSchoolWants(school) {
  const snap = await getDocs(query(collection(db, 'profileWants'), where('school', '==', school), where('vis', '==', 'class'), limit(300)));
  return new Map(snap.docs.map((d) => [d.id, d.data().wants || []]));
}

// Does `skill` cover `topic`? (same rules as matchReason)
export const fits = (skill, topic) => !!matchReason(skill, topic);

// First skill that covers one of the needs: { skill, need, exact } or null.
function firstFit(skills, needs) {
  let found = null;
  for (const need of needs || []) {
    for (const skill of skills || []) {
      if (!fits(skill, need)) continue;
      const exact = norm(skill) === norm(need);
      if (exact) return { skill, need, exact };
      if (!found) found = { skill, need, exact };
    }
  }
  return found;
}

// Remove repeats (ignoring case and spaces at the ends).
export function uniqueTopics(list) {
  const seen = new Set();
  return list.filter((t) => {
    const k = String(t || '').toLowerCase().trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Mutual swaps for me, one per classmate, best first.
//   mine:     { offers: [what I can help with], needs: [what I need help with] }
//   posts:    open swap posts from other students at my school
//   profiles: other students' public profiles (skills), wants: Map uid -> wanted topics
// Each result: { uid, firstName, lastInitial, level, avatarColor, post (or null),
//   give: { skill, need } = I help them, get: { skill, need } = they help me }
export function findSwaps(mine, posts, profiles, wants) {
  const out = new Map();
  for (const r of posts) {
    if (out.has(r.uid)) continue;                       // newest matching post wins
    const give = firstFit(mine.offers, [r.topic]);
    const get = give && firstFit(r.offers, mine.needs);
    if (give && get) out.set(r.uid, { uid: r.uid, firstName: r.firstName, lastInitial: r.lastInitial, level: r.level, avatarColor: r.avatarColor, post: r, give, get });
  }
  for (const p of profiles) {
    if (out.has(p.uid) || p.suggest === false) continue;
    const give = firstFit(mine.offers, wants.get(p.uid));
    const get = give && firstFit(p.skills, mine.needs);
    if (give && get) out.set(p.uid, { uid: p.uid, firstName: p.firstName, lastInitial: p.lastInitial, level: p.level, avatarColor: p.avatarColor, post: null, give, get });
  }
  const score = (m) => Number(m.give.exact) + Number(m.get.exact);
  return [...out.values()].sort((a, b) => Number(!!b.post) - Number(!!a.post) || score(b) - score(a)
    || String(a.firstName).localeCompare(String(b.firstName)));
}

// The plain-language reason for a match.
export function swapReason(m) {
  const name = shortName(m);
  return `You can help ${name} with “${m.give.need}”${m.give.exact ? '' : ` (you know “${m.give.skill}”)`}. `
    + `${name} can help you with “${m.get.need}”${m.get.exact ? '' : ` (they know “${m.get.skill}”)`}.`;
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
