// Admin page (admin.html). Only for people with an admins/{uid} record (added by hand in the
// Firebase console). firestore.rules is what really protects the data: a non-admin who opens
// this page just gets "This page is for StudySwap admins" because every read is refused.
//
// What an admin can do here:
//   - Reports: read them (newest first), mark Resolved or Dismissed, or move back to New
//   - Suspend the reported student: saves suspended/{uid}, which locks that account out
//     (see hasAccount() in firestore.rules) and closes their open swap posts
//   - Lift a suspension
//   - Read call ratings (stars + notes) and the average
import {
  collection, query, where, orderBy, limit, getDocs, getDoc, doc, setDoc, updateDoc, deleteDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';
import { REASONS } from './social.js';
import { confirmAction } from './safety-ui.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const REASON = Object.fromEntries(REASONS);
const TYPE = { user: 'Profile', message: 'Chat', call: 'Call', request: 'Swap post' };
const when = (ts) => (ts && ts.toDate
  ? ts.toDate().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  : '');

let me = null;
let reports = [];
let suspended = new Map();   // uid -> suspension record
let view = 'new';

// Names: a small cache of profile cards. Deleted accounts have no card.
const people = new Map();
async function person(uid) {
  if (!uid) return null;
  if (!people.has(uid)) {
    people.set(uid, getDoc(doc(db, 'profiles', uid))
      .then((d) => (d.exists() ? d.data() : null)).catch(() => null));
  }
  return people.get(uid);
}
const nameOf = (p) => (p ? `${p.firstName} ${p.lastInitial ? p.lastInitial + '.' : ''}`.trim() : 'Deleted account');
const whoHtml = (p, uid) => `<span data-photo-uid="${esc(uid)}" class="avatar avatar--sm av-${esc((p && p.avatarColor) || 'blue')}" aria-hidden="true">${esc(p ? p.firstName[0] : '?')}</span>
  <span><strong>${esc(nameOf(p))}</strong>${p && p.school ? `<span class="adm-sub">${esc(p.school)}</span>` : ''}</span>`;

// ---------- Reports ----------
async function loadReports() {
  const snap = await getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(300)));
  reports = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  await Promise.all(reports.flatMap((r) => [person(r.reporter), person(r.targetUid)]));
}
async function loadSuspended() {
  const snap = await getDocs(collection(db, 'suspended'));
  suspended = new Map(snap.docs.map((d) => [d.id, d.data()]));
  await Promise.all([...suspended.keys()].map(person));
}

async function renderReports() {
  const isNew = (r) => r.status === 'new';
  $('count-new').textContent = reports.filter(isNew).length;
  $('count-done').textContent = reports.filter((r) => !isNew(r)).length;
  const list = reports.filter((r) => (view === 'new' ? isNew(r) : !isNew(r)));
  if (!list.length) {
    $('adm-reports').innerHTML = `<p class="empty-note">${view === 'new' ? 'No new reports. Nice.' : 'No handled reports yet.'}</p>`;
    return;
  }
  const html = await Promise.all(list.map(async (r) => {
    const [target, reporter] = await Promise.all([person(r.targetUid), person(r.reporter)]);
    const isSusp = suspended.has(r.targetUid);
    const msgs = (r.messages || []).map((m) => `
      <li class="${m.from === r.targetUid ? 'adm-msg adm-msg--them' : 'adm-msg'}">
        <span class="adm-msg-who">${esc(m.from === r.targetUid ? nameOf(target) : nameOf(reporter) + ' (reporter)')} · ${esc(when(m.at))}</span>
        <span class="adm-msg-text">${esc(m.text)}</span>
      </li>`).join('');
    let actions;
    if (isNew(r)) {
      actions = `<button class="btn btn--secondary btn--sm" type="button" data-silent data-act="resolved" data-id="${esc(r.id)}">Resolve</button>
        <button class="btn btn--ghost" type="button" data-silent data-act="dismissed" data-id="${esc(r.id)}">Dismiss</button>`;
    } else {
      const by = await person(r.reviewedBy);
      actions = `<span class="adm-sub">${r.status === 'resolved' ? 'Resolved' : 'Dismissed'} by ${esc(nameOf(by))}${r.reviewedAt ? ', ' + esc(when(r.reviewedAt)) : ''}</span>
        <button class="btn btn--ghost" type="button" data-silent data-act="new" data-id="${esc(r.id)}">Move back to New</button>`;
    }
    if (r.targetUid !== me.uid) {
      actions += isSusp
        ? `<button class="btn btn--ghost" type="button" data-silent data-act="lift" data-uid="${esc(r.targetUid)}">Lift suspension</button>`
        : `<button class="btn btn--danger btn--sm" type="button" data-silent data-act="suspend" data-id="${esc(r.id)}">Suspend ${esc(nameOf(target))}</button>`;
    }
    return `
      <article class="adm-report">
        <div class="adm-top">
          <span class="chip-lv">${esc(TYPE[r.targetType] || r.targetType)}</span>
          <strong class="adm-reason">${esc(REASON[r.reason] || r.reason)}</strong>
          <span class="adm-sub">${esc(when(r.createdAt))}</span>
          ${isSusp ? '<span class="adm-tag">Suspended</span>' : ''}
        </div>
        <div class="adm-people">
          <div class="adm-person"><span class="adm-label">Reported</span>${whoHtml(target, r.targetUid)}</div>
          <div class="adm-person"><span class="adm-label">By</span>${whoHtml(reporter, r.reporter)}</div>
        </div>
        ${r.note ? `<p class="adm-note">“${esc(r.note)}”</p>` : '<p class="adm-sub">No note.</p>'}
        ${msgs ? `<details class="adm-msgs"><summary>Chat copy (${r.messages.length} message${r.messages.length === 1 ? '' : 's'}, sent by the reporter’s app)</summary><ul>${msgs}</ul></details>` : ''}
        <div class="adm-actions">${actions}</div>
      </article>`;
  }));
  $('adm-reports').innerHTML = html.join('');
}

async function setStatus(id, status) {
  await updateDoc(doc(db, 'reports', id), { status, reviewedBy: me.uid, reviewedAt: serverTimestamp() });
  const r = reports.find((x) => x.id === id);
  if (r) Object.assign(r, { status, reviewedBy: me.uid, reviewedAt: { toDate: () => new Date() } });
}

// Suspend: ask for a short reason first (saved with the suspension, only admins see it)
function askSuspend(name, returnFocus) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    dlg.setAttribute('aria-labelledby', 'sus-title');
    dlg.innerHTML = `
      <form novalidate>
        <h2 id="sus-title">Suspend ${esc(name)}?</h2>
        <p>They can still sign in, but they can’t post, connect, message, call, or report until an admin lifts it. Their open swap posts will be closed. They see a message saying their account is suspended.</p>
        <div class="field">
          <label class="field-label" for="sus-reason">Why? (only admins see this)</label>
          <textarea class="textarea" id="sus-reason" maxlength="300" rows="3"></textarea>
        </div>
        <div class="dialog-actions">
          <button class="btn btn--ghost" type="button" data-silent data-cancel>Cancel</button>
          <button class="btn btn--danger btn--sm" type="submit" data-silent>Suspend</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    let answer = null;
    dlg.querySelector('[data-cancel]').addEventListener('click', () => dlg.close());
    dlg.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      answer = dlg.querySelector('#sus-reason').value.trim();
      dlg.close();
    });
    dlg.addEventListener('close', () => {
      dlg.remove();
      if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
      resolve(answer);
    });
    dlg.showModal();
  });
}

async function suspend(report, btn) {
  const target = await person(report.targetUid);
  const reason = await askSuspend(nameOf(target), btn);
  if (reason === null) return;
  await setDoc(doc(db, 'suspended', report.targetUid), {
    by: me.uid, reason: reason.slice(0, 300), reportId: report.id, at: serverTimestamp()
  });
  suspended.set(report.targetUid, { by: me.uid, reason, reportId: report.id, at: { toDate: () => new Date() } });
  // Close their open swap posts so classmates stop seeing them
  const posts = await getDocs(query(collection(db, 'requests'), where('uid', '==', report.targetUid), where('status', '==', 'open')))
    .catch(() => ({ docs: [] }));
  for (const p of posts.docs) {
    await updateDoc(p.ref, { status: 'closed', updatedAt: serverTimestamp() }).catch((err) => console.error(err));
  }
  if (report.status === 'new') await setStatus(report.id, 'resolved');
  toast(`${nameOf(target)} is suspended.`, 'success');
}

async function lift(uid, btn) {
  const p = await person(uid);
  const ok = await confirmAction({
    title: `Lift ${nameOf(p)}’s suspension?`,
    body: 'They can post, connect, message, and call again. Swap posts that were closed stay closed.',
    yes: 'Lift suspension'
  }, btn);
  if (!ok) return;
  await deleteDoc(doc(db, 'suspended', uid));
  suspended.delete(uid);
  toast(`${nameOf(p)} can use StudySwap again.`, 'success');
}

async function renderSuspended() {
  if (!suspended.size) { $('adm-suspended').innerHTML = '<p class="empty-note">Nobody is suspended.</p>'; return; }
  const rows = await Promise.all([...suspended.entries()].map(async ([uid, s]) => `
      <div class="adm-row">
        <div class="adm-person">${whoHtml(await person(uid), uid)}</div>
        <span class="adm-sub">Since ${esc(when(s.at))}${s.reason ? ' · ' + esc(s.reason) : ''}</span>
        <button class="btn btn--ghost" type="button" data-silent data-act="lift" data-uid="${esc(uid)}">Lift suspension</button>
      </div>`));
  $('adm-suspended').innerHTML = rows.join('');
}

// ---------- Ratings (calls + swaps marked done) ----------
// col: 'callFeedback' or 'swapFeedback'. sumId / listId: where the average and the notes go.
async function loadRatings(col = 'callFeedback', sumId = 'adm-rate-sum', listId = 'adm-ratings') {
  const snap = await getDocs(query(collection(db, col), orderBy('createdAt', 'desc'), limit(300)));
  const list = snap.docs.map((d) => d.data());
  if (!list.length) return;
  const avg = list.reduce((s, r) => s + r.stars, 0) / list.length;
  $(sumId).textContent = `Average ${avg.toFixed(1)} out of 5, from ${list.length} rating${list.length === 1 ? '' : 's'}.`;
  const withNotes = list.filter((r) => r.note);
  const stars = (n) => `<span class="adm-stars" aria-label="${n} out of 5 stars">${'★'.repeat(n)}<span aria-hidden="true" class="adm-stars-off">${'★'.repeat(5 - n)}</span></span>`;
  const rows = await Promise.all(withNotes.map(async (r) => `
        <div class="adm-row adm-row--rate">
          ${stars(r.stars)}
          <p class="adm-note">“${esc(r.note)}”</p>
          <span class="adm-sub">${esc(nameOf(await person(r.uid)))}${r.school ? ' · ' + esc(r.school) : ''} · ${esc(when(r.createdAt))}</span>
        </div>`));
  $(listId).innerHTML = rows.length ? rows.join('') : '<p class="empty-note">No written notes yet.</p>';
}

// ---------- Buttons ----------
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn || !$('adm-body').contains(btn)) return;
  const act = btn.dataset.act;
  btn.disabled = true;
  try {
    if (act === 'suspend') await suspend(reports.find((r) => r.id === btn.dataset.id), btn);
    else if (act === 'lift') await lift(btn.dataset.uid, btn);
    else {
      await setStatus(btn.dataset.id, act);
      toast(act === 'new' ? 'Moved back to New.' : act === 'resolved' ? 'Report resolved.' : 'Report dismissed.', 'success');
    }
    await renderReports();
    await renderSuspended();
  } catch (err) {
    console.error(err);
    toast('That didn’t work. Check your internet connection and try again.', 'error');
    btn.disabled = false;
  }
});
document.querySelectorAll('[data-seg="adm"] .seg-btn').forEach((b) => b.addEventListener('click', () => {
  if (view === b.dataset.value) return;
  view = b.dataset.value;
  renderReports();
}));

// ---------- Start ----------
async function start(meInfo) {
  me = meInfo;
  let isAdmin = false;
  try {
    isAdmin = (await getDoc(doc(db, 'admins', me.uid))).exists();
  } catch (err) {
    // Not "not an admin": the check itself failed (rules not deployed, offline...). Say so.
    console.error('Admin check failed', err);
    $('adm-status').textContent = `Couldn’t check admin access (${err.code || err.message}). Reload the page; if it keeps happening, the Security Rules may need to be deployed again.`;
    return;
  }
  if (!isAdmin) {
    // Show their exact user id, so an admin record can be added without typos
    $('adm-status').innerHTML = `This page is for StudySwap admins. To make this account an admin, add a document
      to the <strong>admins</strong> collection in the Firebase console (Firestore) whose Document ID is exactly:
      <span class="adm-uid"><code id="adm-uid">${esc(me.uid)}</code>
      <button class="btn btn--secondary btn--sm" type="button" data-silent id="adm-copy">Copy</button></span>
      Then reload this page.`;
    $('adm-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(me.uid); toast('User ID copied.', 'success'); }
      catch (err) { getSelection().selectAllChildren($('adm-uid')); }
    });
    return;
  }
  $('adm-status').textContent = 'Loading reports…';
  try {
    await Promise.all([loadReports(), loadSuspended()]);
    $('adm-status').hidden = true;
    $('adm-body').hidden = false;
    await renderReports();
    await renderSuspended();
  } catch (err) {
    console.error(err);
    $('adm-status').textContent = 'Couldn’t load reports. Check your internet connection and reload.';
    return;
  }
  loadRatings().catch((err) => {
    console.error(err);
    $('adm-rate-sum').textContent = 'Couldn’t load call ratings.';
  });
  loadRatings('swapFeedback', 'adm-swaprate-sum', 'adm-swapratings').catch((err) => {
    console.error(err);
    $('adm-swaprate-sum').textContent = 'Couldn’t load swap ratings.';
  });
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
