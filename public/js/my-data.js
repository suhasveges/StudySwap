// Settings: "Download my data" and "Your reports".
//   Download my data: reads everything StudySwap keeps about you (only what the Security Rules let
//   you read, which is exactly your own data) and saves it as one JSON file on your device.
//   Nothing is sent anywhere. Messages from other people aren't included: those are theirs.
//   Your reports: the reports you sent, and whether an admin has reviewed them yet.
import {
  collection, query, where, orderBy, limit, getDocs, getDoc, doc
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';
import { loadConnections } from './social.js';

const $ = (id) => document.getElementById(id);
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);

// Firestore values -> plain JSON (times become readable dates)
function plain(v) {
  if (v && typeof v.toDate === 'function') return v.toDate().toISOString();
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
}
const one = async (c, id) => { try { const d = await getDoc(doc(db, c, id)); return d.exists() ? plain(d.data()) : null; } catch (e) { return null; } };
const many = async (q) => { try { return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...plain(d.data()) })); } catch (e) { return []; } };

async function collect(me) {
  const uid = me.uid;
  const out = { exportedAt: new Date().toISOString(), note: 'Everything StudySwap stores about you. Messages from other people are not included.' };
  for (const c of ['users', 'profiles', 'profileMore', 'profileWants', 'profilePhotos', 'prefs', 'settings', 'availability', 'timers']) {
    out[c === 'users' ? 'account' : c] = await one(c, uid);
  }
  out.swapPosts = await many(query(collection(db, 'requests'), where('school', '==', me.school), where('uid', '==', uid)));
  out.studySessions = await many(query(collection(db, 'sessions'), where('uid', '==', uid)));
  out.scheduledCalls = await many(query(collection(db, 'scheduledCalls'), where('members', 'array-contains', uid), limit(300)));
  out.reportsYouSent = await many(query(collection(db, 'reports'), where('reporter', '==', uid), limit(200)));
  out.blocks = await many(query(collection(db, 'blocks'), where('blocker', '==', uid)));
  const conns = await loadConnections(uid).catch(() => []);
  out.connections = [];
  for (const c of conns) {
    const entry = { id: c.id, ...plain(c) };
    if (c.status === 'accepted') {
      const msgs = await many(query(collection(db, 'connections', c.id, 'messages'), where('sentAt', '>=', c.createdAt), orderBy('sentAt', 'asc'), limit(1000)));
      entry.messagesYouSent = msgs.filter((m) => m.from === uid).map(({ text, sentAt, call }) => ({ text, sentAt, ...(call ? { call } : {}) }));
    }
    out.connections.push(entry);
  }
  return out;
}

async function download(btn, me) {
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = 'Collecting…';
  try {
    const data = await collect(me);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `studyswap-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Your data was downloaded. It’s private: only share it with people you trust.', 'success');
  } catch (err) {
    console.error(err);
    toast('Couldn’t collect your data. Check your internet connection and try again.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

const REASON = { unsafe: 'Made me feel unsafe', bullying: 'Bullying or harassment', inappropriate: 'Inappropriate content', photo: 'Inappropriate profile photo', 'personal-info': 'Personal info', spam: 'Spam or off-topic', other: 'Something else' };
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
async function renderReports(me) {
  const box = $('my-reports');
  if (!box) return;
  const list = await many(query(collection(db, 'reports'), where('reporter', '==', me.uid), limit(50)));
  list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  box.textContent = '';
  if (!list.length) { box.innerHTML = '<li class="empty-note">You haven’t reported anything. If something feels wrong, use Report on a profile, post, chat, or call.</li>'; return; }
  for (const r of list) {
    const li = document.createElement('li');
    li.className = 'person-row';
    const text = document.createElement('span');
    text.className = 'grow';
    text.textContent = `${REASON[r.reason] || 'Report'} · ${r.createdAt ? dateFmt.format(new Date(r.createdAt)) : ''}`;
    const tag = document.createElement('span');
    tag.className = 'chip-lv';
    tag.textContent = r.status === 'new' ? 'Waiting for review' : 'Reviewed';
    li.append(text, tag);
    box.appendChild(li);
  }
}

function start(me) {
  const btn = $('export-data');
  if (btn) btn.addEventListener('click', () => download(btn, me));
  renderReports(me).catch((err) => console.error(err));
}
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
