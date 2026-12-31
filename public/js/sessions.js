// Study timer + study sessions (Home: Learning hours, Time by subject).
//   timers/{uid}     your running timer, if any: { topic, kind, startedAt }.
//                    Saved in your account, so it keeps running across refreshes and devices.
//   sessions/{id}    one finished study session: { uid, topic, kind, startedAt, endedAt, minutes }.
// Only you can read or write yours (firestore.rules). The rules also check that a session
// matches your timer and isn't longer than the time that really passed.
import {
  collection, query, where, limit, getDocs, doc, onSnapshot, setDoc, deleteDoc,
  writeBatch, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';

export const MAX_MINUTES = 180;   // a forgotten timer stops counting after 3 hours
export const KINDS = { learning: 'Getting help', helping: 'Helping someone' };

const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);

// Calls onChange(timer or null) now and whenever it changes (on any device).
export function watchTimer(uid, onChange, onError) {
  return onSnapshot(doc(db, 'timers', uid),
    (snap) => {
      if (!snap.exists()) return onChange(null);
      // 'estimate' fills in the start time right away, before the server confirms it
      const d = snap.data({ serverTimestamps: 'estimate' });
      onChange({ ...d, startMs: ms(d.startedAt) || Date.now() });
    },
    onError);
}

export async function startTimer(uid, topic, kind) {
  await setDoc(doc(db, 'timers', uid), { topic: topic.slice(0, 60), kind, startedAt: serverTimestamp() });
}

// Stops the timer. Saves a session if it ran at least a minute. Returns the saved session or null.
export async function stopTimer(uid, timer) {
  const minutes = Math.min(MAX_MINUTES, Math.floor((Date.now() - timer.startMs) / 60000));
  if (minutes < 1) { await deleteDoc(doc(db, 'timers', uid)); return null; }
  // One session per timer: its id is your user id + the timer's start time (the rules check this,
  // so the same timer can't be saved twice to inflate your hours).
  const ref = doc(db, 'sessions', uid + '_' + timer.startedAt.toMillis());
  const session = { uid, topic: timer.topic, kind: timer.kind, startedAt: timer.startedAt, endedAt: serverTimestamp(), minutes };
  const batch = writeBatch(db);
  batch.set(ref, session);
  batch.delete(doc(db, 'timers', uid));
  await batch.commit();
  return { id: ref.id, ...session, startMs: timer.startMs };
}

export async function deleteSession(id) { await deleteDoc(doc(db, 'sessions', id)); }

// Your sessions, newest first. (Kept simple: no date filter, so no extra index is needed.)
export async function loadSessions(uid) {
  const snap = await getDocs(query(collection(db, 'sessions'), where('uid', '==', uid), limit(1000)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), startMs: ms(d.data().startedAt) }))
    .sort((a, b) => b.startMs - a.startMs);
}

// Account deletion: remove every session and the timer.
export async function deleteMySessions(uid) {
  const snap = await getDocs(query(collection(db, 'sessions'), where('uid', '==', uid)));
  for (const d of snap.docs) await deleteDoc(d.ref);
  await deleteDoc(doc(db, 'timers', uid));
}
