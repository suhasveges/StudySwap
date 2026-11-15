// Connections, chat, blocks and reports (Firestore). See firestore.rules for who can do what.
//   connections/{a_b}            one per pair of students (a_b = the two user ids, sorted)
//   connections/{a_b}/messages   chat, only once the connection is accepted
//   blocks/{blocker_blocked}     a block (hides both people from each other)
//   reports/{id}                 a report; only admins can read these (admin.html)
import {
  collection, query, where, orderBy, limit, startAfter, getDocs, getDoc, setDoc, addDoc, doc, updateDoc, deleteDoc,
  onSnapshot, serverTimestamp, writeBatch, deleteField
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';

export const pairId = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
export const otherOf = (c, uid) => c.members.find((m) => m !== uid);
// The rules check that names match the real ones (last initial = the one on the profile card, in capitals).
const card = (p) => ({ firstName: p.firstName, lastInitial: (p.lastInitial || '').slice(0, 1).toUpperCase(), avatarColor: p.avatarColor || 'blue' });

// me = auth-guard info, myCard = { firstName, lastInitial, avatarColor }, them = a profile ({ uid, firstName, lastInitial, avatarColor })
export async function requestConnection(me, myCard, them, topic) {
  const id = pairId(me.uid, them.uid);
  const existing = await getDoc(doc(db, 'connections', id)).catch(() => null);
  if (existing && existing.exists()) return { already: existing.data().status, id };
  // My own last initial only counts if my profile card has it (the rules compare the two)
  const mineCard = await getDoc(doc(db, 'profiles', me.uid)).catch(() => null);
  myCard = { ...myCard, lastInitial: mineCard && mineCard.exists() ? (mineCard.data().lastInitial || '') : '' };
  await setDoc(doc(db, 'connections', id), {
    members: [me.uid, them.uid].sort(),
    requester: me.uid,
    addressee: them.uid,
    status: 'pending',
    school: me.school,
    topic: (topic || '').slice(0, 60),
    cards: { [me.uid]: card(myCard), [them.uid]: card(them) },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return { sent: true, id };
}

// My connection with one person: { id, status, requester, addressee, ... } or null if there isn't one.
// (Reading a connection that doesn't exist is refused by the rules, so that also means null.)
export async function loadConnectionWith(myUid, uid) {
  const id = pairId(myUid, uid);
  try { const d = await getDoc(doc(db, 'connections', id)); return d.exists() ? { id, ...d.data() } : null; }
  catch (err) { return null; }
}

export async function loadConnections(uid) {
  const snap = await getDocs(query(collection(db, 'connections'), where('members', 'array-contains', uid), limit(200)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export function watchConnections(uid, onChange, onError) {
  return onSnapshot(query(collection(db, 'connections'), where('members', 'array-contains', uid), limit(200)),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
}
export async function answerConnection(id, accept) {
  await updateDoc(doc(db, 'connections', id), { status: accept ? 'accepted' : 'declined', updatedAt: serverTimestamp() });
}
export async function removeConnection(id) { await deleteDoc(doc(db, 'connections', id)); }

// Every message I sent in one chat (read in pages of 300; the rules only show messages since the
// connection started, which is also the only chat I can still see).
async function deleteMyMessages(c, uid) {
  const col = collection(db, 'connections', c.id, 'messages');
  let last = null;
  for (;;) {
    const parts = [where('sentAt', '>=', c.createdAt), orderBy('sentAt', 'asc'), ...(last ? [startAfter(last)] : []), limit(300)];
    const snap = await getDocs(query(col, ...parts));
    for (const d of snap.docs) if (d.data().from === uid) await deleteDoc(d.ref);
    if (snap.size < 300) return;
    last = snap.docs[snap.size - 1];
  }
}

// Chat
// `since` = the connection's createdAt (the rules only allow reading messages from then on)
export function watchMessages(connId, since, onChange, onError) {
  return onSnapshot(query(collection(db, 'connections', connId, 'messages'), where('sentAt', '>=', since), orderBy('sentAt', 'asc'), limit(300)),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))), onError);
}
// call (optional) = 'missed' or 'ended': a small "call" note in the chat instead of a normal bubble (js/calls.js)
export async function sendMessage(connId, uid, text, call) {
  const msg = { from: uid, text: text.slice(0, 1000), sentAt: serverTimestamp() };
  if (call) msg.call = call;
  // The message, plus "newest message: now, from me" on the connection, together. That's how the
  // other person's app knows there's something unread, without reading every chat.
  const batch = writeBatch(db);
  batch.set(doc(collection(db, 'connections', connId, 'messages')), msg);
  batch.update(doc(db, 'connections', connId), { lastMsgAt: serverTimestamp(), lastFrom: uid });
  await batch.commit();
}
// 👍 on a message (on = add mine, off = take mine away)
export async function setThumb(connId, msgId, uid, on) {
  await updateDoc(doc(db, 'connections', connId, 'messages', msgId), { ['thumbs.' + uid]: on ? true : deleteField() });
}
// Pin one message's text to the top of the chat (text = '' unpins)
export async function setPin(connId, uid, text) {
  await updateDoc(doc(db, 'connections', connId), { pin: text ? { text: text.slice(0, 1000), by: uid, at: serverTimestamp() } : deleteField() });
}
// "They helped me": the two halves of a swap (gotHelp = { uid: true })
export async function setGotHelp(connId, uid, on) {
  await updateDoc(doc(db, 'connections', connId), { ['gotHelp.' + uid]: !!on });
}

// Blocks: who I blocked, and who blocked me (so both sides stay hidden)
export async function loadBlocks(uid) {
  const [mine, theirs] = await Promise.all([
    getDocs(query(collection(db, 'blocks'), where('blocker', '==', uid))),
    getDocs(query(collection(db, 'blocks'), where('blocked', '==', uid)))
  ]);
  const iBlocked = mine.docs.map((d) => ({ id: d.id, ...d.data() }));
  const hidden = new Set(iBlocked.map((b) => b.blocked).concat(theirs.docs.map((d) => d.data().blocker)));
  return { iBlocked, hidden };
}
export async function blockUser(me, them) {
  await setDoc(doc(db, 'blocks', me.uid + '_' + them.uid), { blocker: me.uid, blocked: them.uid, card: card(them), createdAt: serverTimestamp() });
  // A block also cancels any scheduled calls, and ends the connection (and so the chat) between you
  await import('./schedule.js').then((m) => m.cancelAllWith(me.uid, them.uid)).catch(() => {});
  await deleteDoc(doc(db, 'connections', pairId(me.uid, them.uid))).catch(() => {});
}
export async function unblockUser(me, uid) { await deleteDoc(doc(db, 'blocks', me.uid + '_' + uid)); }

// Reports
export const REASONS = [
  ['unsafe', 'Makes me feel unsafe'],
  ['bullying', 'Bullying or harassment'],
  ['inappropriate', 'Inappropriate content'],
  ['photo', 'Inappropriate profile photo'],
  ['personal-info', 'Asking for or sharing personal info'],
  ['spam', 'Spam or off-topic'],
  ['other', 'Something else']
];
export async function fileReport(me, target) {
  await addDoc(collection(db, 'reports'), {
    reporter: me.uid,
    targetUid: target.uid,
    targetType: target.type,
    targetId: String(target.id || target.uid).slice(0, 200),
    reason: target.reason,
    note: (target.note || '').slice(0, 500),
    school: me.school,
    status: 'new',
    createdAt: serverTimestamp(),
    // From a chat: a copy of the last few messages, because admins can't read chats
    ...(target.messages && target.messages.length ? { messages: target.messages.slice(-10) } : {})
  });
}

export async function deleteMySocial(uid) {
  const conns = await loadConnections(uid).catch(() => []);
  for (const c of conns) {
    // Delete the messages I sent first, so they don't stay behind after my account is gone.
    // (Messages from the other person are theirs, so they stay with them until the chat is removed.)
    if (c.status === 'accepted') await deleteMyMessages(c, uid).catch((err) => console.warn('Couldn’t delete some messages', err));
    await deleteDoc(doc(db, 'connections', c.id)).catch(() => {});
  }
  const { iBlocked } = await loadBlocks(uid).catch(() => ({ iBlocked: [] }));
  for (const b of iBlocked) await deleteDoc(doc(db, 'blocks', b.id)).catch(() => {});
}
