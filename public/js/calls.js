// Audio calls + screen sharing between two connected classmates. No buttons or pop-ups here
// (that's js/call-ui.js); this file only talks to Firestore and the browser's call engine (WebRTC).
//
// How a call works:
//   1. The caller's browser writes calls/{id} with status "ringing" and its half of the
//      "handshake" (offer = a description of the audio/screen it can send).
//   2. The other person's browser (any StudySwap page that's open) sees it and rings.
//   3. Accept: their browser writes its half (answer) and status "accepted".
//   4. Both browsers swap network routes (calls/{id}/candidates) and connect directly.
//      From then on the sound and the shared screen go straight between the two browsers,
//      not through Firebase. Nothing is recorded.
//   5. Hang up: status "ended". The handshake text is wiped; who/when/status stays for safety.
// Screen sharing: the call always has a (silent) video lane; sharing puts your screen on it.
// Only one person shares at a time (calls/{id}.sharer).
// Security Rules (firestore.rules) check: only accepted connections, nobody blocked, only the
// person being called can accept, and only the two people can see anything.
import {
  collection, doc, setDoc, updateDoc, addDoc, deleteDoc, getDoc, getDocs, onSnapshot, query, where, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';
import { sendMessage } from './social.js';

export const RING_MS = 30000;           // ring for 30 seconds, then it's a missed call
const CONNECT_MS = 20000;               // give up if we can't connect within 20 seconds of accepting
const LOST_MS = 8000;                   // a dropped connection gets 8 seconds to come back
// Free public "STUN" servers: they only tell each browser its own network address.
// There's no paid relay ("TURN") server, so some strict networks (often school Wi-Fi) can't connect.
const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : Date.now());
export const canCall = () => !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
export const canShare = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);   // not on phones
export const duration = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

let me = null;        // window.StudySwapMe
let ui = {};          // handlers from call-ui.js
let cur = null;       // the call in progress (only one at a time)

// cur.status: 'outgoing' (ringing them) | 'incoming' (ringing you) | 'connecting' | 'live'
export const current = () => cur;
const emit = () => ui.onChange && ui.onChange(cur);

function blank(fields) {
  return { unsubs: [], timers: [], localIce: [], remoteIce: [], remoteSet: false, docReady: false,
    muted: false, sharing: false, sharer: '', startedAt: 0, everLive: false, ending: false, ...fields };
}

async function getMic() {
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
}

// ---------- Start listening (every signed-in page) ----------
export function initCalls(who, handlers) {
  if (me) return;
  me = who;
  ui = handlers;
  // Calls ringing for me right now
  const q = query(collection(db, 'calls'), where('callee', '==', me.uid), where('status', '==', 'ringing'));
  onSnapshot(q, (snap) => {
    snap.docChanges().forEach((ch) => {
      const d = { id: ch.doc.id, ...ch.doc.data({ serverTimestamps: 'estimate' }) };
      if (ch.type === 'removed') {
        // Stopped ringing (they gave up, it timed out, or I answered in another tab)
        if (cur && cur.id === d.id && cur.status === 'incoming') finish('gone', { notify: false });
        return;
      }
      if (ch.type !== 'added') return;
      const age = Date.now() - ms(d.createdAt);
      if (age > RING_MS + 5000) {   // a leftover from a page that closed while ringing: tidy it up
        updateDoc(doc(db, 'calls', d.id), closed('missed')).catch(() => {});
        return;
      }
      if (cur) {   // already on a call: tell them I'm busy
        updateDoc(doc(db, 'calls', d.id), closed('declined')).catch(() => {});
        return;
      }
      ringIn(d, age);
    });
  }, (err) => console.error('Could not listen for calls', err));

  // Leaving or closing the page ends the call (we try to tell the other person; if that
  // doesn't get through, their side notices the connection dropped).
  window.addEventListener('beforeunload', (e) => {
    if (cur && cur.status !== 'incoming') { e.preventDefault(); e.returnValue = ''; }
  });
  window.addEventListener('pagehide', () => { if (cur) finish(cur.status === 'incoming' ? 'declined' : 'left'); });
  // Blocking someone ends the call right away
  document.addEventListener('studyswap:blocked', (e) => {
    if (cur && e.detail && e.detail.uid === cur.other.uid) finish('blocked');
  });
}

// Fields that close a call (the handshake text is wiped)
const closed = (status) => ({ status, offer: '', answer: '', sharer: '', updatedAt: serverTimestamp() });

async function ringIn(d, age) {
  cur = blank({ id: d.id, ref: doc(db, 'calls', d.id), role: 'callee', status: 'incoming', connId: d.connId, offer: d.offer, other: { uid: d.caller } });
  const mineNow = cur;
  try {   // their name and avatar color, from our connection
    const c = await getDoc(doc(db, 'connections', d.connId));
    Object.assign(mineNow.other, (c.exists() && c.data().cards && c.data().cards[d.caller]) || {});
  } catch (err) { /* name stays "A classmate" */ }
  if (cur !== mineNow) return;
  cur.timers.push(setTimeout(() => { if (cur === mineNow && cur.status === 'incoming') finish('missed'); }, Math.max(1000, RING_MS - age)));
  emit();
}

// ---------- The connection between the two browsers ----------
function setupPc() {
  const c = cur;
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  c.pc = pc;
  pc.onicecandidate = (e) => {
    if (!e.candidate) return;
    const json = JSON.stringify(e.candidate.toJSON());
    if (json.length > 2000) return;
    if (c.docReady) sendIce(c, json); else c.localIce.push(json);
  };
  pc.ontrack = (e) => {
    const stream = e.streams && e.streams[0] && e.track.kind === 'audio' ? e.streams[0] : new MediaStream([e.track]);
    if (e.track.kind === 'audio') ui.onAudio && ui.onAudio(stream);
    else ui.onScreen && ui.onScreen(stream);
  };
  pc.onconnectionstatechange = () => {
    if (cur !== c) return;
    const s = pc.connectionState;
    if (s === 'connected') {
      clearTimeout(c.lostTimer);
      if (c.status !== 'live') {
        c.status = 'live';
        c.everLive = true;
        if (!c.startedAt) c.startedAt = Date.now();
        emit();
      }
    } else if (s === 'disconnected') {
      clearTimeout(c.lostTimer);
      c.lostTimer = setTimeout(() => { if (cur === c && pc.connectionState !== 'connected') finish('lost'); }, LOST_MS);
    } else if (s === 'failed') {
      finish(c.everLive ? 'lost' : 'failed');
    }
  };
  return pc;
}

function sendIce(c, json) {
  addDoc(collection(c.ref, 'candidates'), { from: me.uid, c: json, at: serverTimestamp() })
    .catch((err) => console.warn('Could not send a network route', err));
}

function watchRemoteIce(c) {
  c.unsubs.push(onSnapshot(query(collection(c.ref, 'candidates'), where('from', '==', c.other.uid)), (snap) => {
    snap.docChanges().forEach((ch) => {
      if (ch.type !== 'added') return;
      let cand;
      try { cand = JSON.parse(ch.doc.data().c); } catch (err) { return; }
      if (c.remoteSet) c.pc.addIceCandidate(cand).catch(() => {});
      else c.remoteIce.push(cand);
    });
  }, () => {}));
}
function flushRemoteIce(c) {
  c.remoteIce.splice(0).forEach((cand) => c.pc.addIceCandidate(cand).catch(() => {}));
}

// The call document: accepted / declined / ended, and who's sharing
function watchCall(c) {
  c.unsubs.push(onSnapshot(c.ref, async (s) => {
    if (cur !== c) return;
    if (!s.exists()) { finish('gone', { notify: false }); return; }
    const d = s.data();
    if (d.sharer !== c.sharer) {
      c.sharer = d.sharer;
      if (c.sharing && d.sharer !== me.uid) stopLocalShare(c);
      emit();
    }
    if (c.role === 'caller' && d.status === 'accepted' && d.answer && !c.remoteSet) {
      c.remoteSet = true;
      c.accepted = true;
      clearRing(c);
      c.status = 'connecting';
      emit();
      try { await c.pc.setRemoteDescription({ type: 'answer', sdp: d.answer }); flushRemoteIce(c); }
      catch (err) { console.error(err); finish('failed'); return; }
      c.timers.push(setTimeout(() => { if (cur === c && !c.everLive) finish('failed'); }, CONNECT_MS));
    } else if (d.status === 'declined') finish('declined', { notify: false });
    else if (['ended', 'missed', 'cancelled'].includes(d.status)) finish(c.status === 'outgoing' || c.status === 'incoming' ? d.status : 'ended-by-them', { notify: false });
  }, (err) => { console.error(err); if (cur === c) finish('error', { notify: false }); }));
}

// The connection (friendship) itself: removed or blocked = the call ends
function watchConnection(c) {
  c.unsubs.push(onSnapshot(doc(db, 'connections', c.connId), (s) => {
    if (cur === c && (!s.exists() || s.data().status !== 'accepted')) finish('blocked');
  }, () => { if (cur === c) finish('blocked'); }));
}

function clearRing(c) { c.timers.forEach(clearTimeout); c.timers = []; }

// ---------- Calling someone ----------
// other = { uid, firstName, lastInitial, avatarColor }
export async function startCall(connId, other) {
  if (cur) throw Object.assign(new Error('busy'), { code: 'busy' });
  cur = blank({ role: 'caller', status: 'outgoing', connId, other: { ...other } });
  const c = cur;
  emit();
  try {
    c.mic = await getMic();
  } catch (err) {
    cur = null;
    emit();
    throw Object.assign(err, { code: 'mic' });
  }
  if (cur !== c) { c.mic.getTracks().forEach((t) => t.stop()); return; }
  try {
    const pc = setupPc();
    c.mic.getTracks().forEach((t) => pc.addTrack(t, c.mic));
    c.videoTx = pc.addTransceiver('video', { direction: 'sendrecv' });   // the screen-sharing lane
    c.ref = doc(collection(db, 'calls'));
    c.id = c.ref.id;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await setDoc(c.ref, {
      caller: me.uid, callee: other.uid, connId, status: 'ringing',
      offer: offer.sdp, answer: '', sharer: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp()
    });
    c.docReady = true;
    c.localIce.splice(0).forEach((j) => sendIce(c, j));
    watchCall(c);
    watchRemoteIce(c);
    watchConnection(c);
    c.timers.push(setTimeout(() => { if (cur === c && c.status === 'outgoing') finish('missed'); }, RING_MS));
    emit();
  } catch (err) {
    console.error(err);
    if (cur === c) finish('error', { notify: !!c.docReady });
    throw Object.assign(err, { code: err.code || 'start' });
  }
}

// ---------- Answering ----------
export async function acceptCall() {
  const c = cur;
  if (!c || c.status !== 'incoming') return;
  clearRing(c);
  c.status = 'connecting';
  emit();
  try {
    c.mic = await getMic();
  } catch (err) {
    finish('declined');
    throw Object.assign(err, { code: 'mic' });
  }
  if (cur !== c) { c.mic.getTracks().forEach((t) => t.stop()); return; }
  try {
    const pc = setupPc();
    c.docReady = true;
    watchRemoteIce(c);
    await pc.setRemoteDescription({ type: 'offer', sdp: c.offer });
    c.remoteSet = true;
    c.mic.getTracks().forEach((t) => pc.addTrack(t, c.mic));
    c.videoTx = pc.getTransceivers().find((t) => t.receiver && t.receiver.track && t.receiver.track.kind === 'video');
    if (c.videoTx) c.videoTx.direction = 'sendrecv';
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await updateDoc(c.ref, { status: 'accepted', answer: answer.sdp, updatedAt: serverTimestamp() });
    c.accepted = true;
    flushRemoteIce(c);
    watchCall(c);
    watchConnection(c);
    c.timers.push(setTimeout(() => { if (cur === c && !c.everLive) finish('failed'); }, CONNECT_MS));
  } catch (err) {
    console.error(err);
    if (cur === c) finish('error');
    throw Object.assign(err, { code: err.code || 'accept' });
  }
}

export function declineCall() { if (cur && cur.status === 'incoming') finish('declined'); }
export function hangUp() { if (cur) finish(cur.status === 'outgoing' ? 'cancelled' : 'hangup'); }

// ---------- During the call ----------
export function setMuted(on) {
  if (!cur || !cur.mic) return;
  cur.muted = on;
  cur.mic.getAudioTracks().forEach((t) => { t.enabled = !on; });
  emit();
}

export async function startShare() {
  const c = cur;
  if (!c || c.status !== 'live' || c.sharing || !c.videoTx) return;
  if (c.sharer && c.sharer !== me.uid) throw Object.assign(new Error('taken'), { code: 'taken' });
  let screen;
  try {
    screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
  } catch (err) { throw Object.assign(err, { code: 'cancelled' }); }   // they closed the picker
  const track = screen.getVideoTracks()[0];
  if (cur !== c || !track) { screen.getTracks().forEach((t) => t.stop()); return; }
  try {
    await updateDoc(c.ref, { sharer: me.uid, updatedAt: serverTimestamp() });   // claim the lane (rules: only if nobody is sharing)
  } catch (err) {
    screen.getTracks().forEach((t) => t.stop());
    throw Object.assign(err, { code: 'taken' });
  }
  track.contentHint = 'detail';   // keep text sharp
  c.screen = screen;
  c.sharing = true;
  c.sharer = me.uid;
  await c.videoTx.sender.replaceTrack(track).catch(() => {});
  track.addEventListener('ended', () => stopShare());   // the browser's own "Stop sharing" button
  emit();
}

function stopLocalShare(c) {
  if (c.screen) c.screen.getTracks().forEach((t) => t.stop());
  c.screen = null;
  c.sharing = false;
  if (c.videoTx && c.pc && c.pc.signalingState !== 'closed') c.videoTx.sender.replaceTrack(null).catch(() => {});
}

export async function stopShare() {
  const c = cur;
  if (!c || !c.sharing) return;
  stopLocalShare(c);
  emit();
  await updateDoc(c.ref, { sharer: '', updatedAt: serverTimestamp() }).catch(() => {});
}

// ---------- Ending ----------
// reason: hangup | cancelled | declined | missed | ended-by-them | lost | failed | blocked | left | gone | error
async function finish(reason, { notify = true } = {}) {
  const c = cur;
  if (!c || c.ending) return;
  c.ending = true;
  cur = null;
  clearRing(c);
  clearTimeout(c.lostTimer);
  c.unsubs.forEach((u) => { try { u(); } catch (err) { /* already stopped */ } });
  if (c.mic) c.mic.getTracks().forEach((t) => t.stop());
  if (c.screen) c.screen.getTracks().forEach((t) => t.stop());
  if (c.pc) c.pc.close();
  const seconds = c.startedAt ? Math.round((Date.now() - c.startedAt) / 1000) : 0;
  ui.onEnded && ui.onEnded({ call: c, reason, seconds });

  // The caller leaves a note in the chat: "Missed call" or "Call · 4:12" (only the caller, so it's never doubled)
  if (c.role === 'caller' && c.docReady && reason !== 'blocked') {
    if (reason === 'missed') sendMessage(c.connId, me.uid, 'Missed call', 'missed').catch(() => {});
    else if (c.everLive) sendMessage(c.connId, me.uid, 'Call · ' + duration(seconds), 'ended').catch(() => {});
  }
  if (!c.ref) return;
  if (notify) {
    // Before it was picked up, a problem counts as declined (their side) or cancelled (my side)
    const status = ['declined', 'cancelled', 'missed'].includes(reason) ? reason
      : c.accepted ? 'ended' : c.role === 'callee' ? 'declined' : 'cancelled';
    try { await updateDoc(c.ref, closed(status)); } catch (err) { /* already closed by them */ }
  }
  if (!c.docReady) return;
  // Tidy up the network routes this browser shared
  getDocs(query(collection(c.ref, 'candidates'), where('from', '==', me.uid)))
    .then((snap) => snap.docs.forEach((d) => deleteDoc(d.ref).catch(() => {})))
    .catch(() => {});
}

// ---------- After the call: 1 to 5 stars ----------
// Saved to callFeedback/{callId_uid}. You can send it once; only admins can read it (Firebase console).
export async function sendFeedback(callId, stars, note) {
  await setDoc(doc(db, 'callFeedback', callId + '_' + me.uid), {
    uid: me.uid, callId, stars, note: (note || '').slice(0, 500), school: me.school, createdAt: serverTimestamp()
  });
}
