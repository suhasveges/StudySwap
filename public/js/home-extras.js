// Home: three small notes at the top that only show when they're useful.
//   "Since you were last here": new requests, unread chats, and new mutual swaps since your last visit.
//   "Get set up": a plain checklist (no points or scores): topics both ways, a short bio, free times.
//   "Invite classmates": when only a few students at your school use StudySwap yet. Peer apps need
//      people, so this is the most useful thing a student at a new school can do.
// Each note has × (hidden on this device: "since" until something new, the others for a week).
// Uses the data Home already loaded (the "studyswap:home-data" event), so it reads nothing extra
// except your own free times.
import { loadAvailability } from './schedule.js';
import { shareText } from './home.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
};
const WEEK = 7 * 86400000;
const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

let data = null, unread = window.StudySwapUnread || { requests: 0, unread: 0 }, hasFreeTimes = null;
let lastVisit = null;   // read once per page visit, so the note doesn't empty itself while you look

function hiddenNow(id) {
  const v = Number(store.get('studyswap-dismiss:' + id) || 0);
  return id === 'since-card' ? v >= sinceStamp() : Date.now() - v < WEEK;
}
// "Since" notes come back as soon as there's something newer than what you dismissed
const sinceStamp = () => Math.max(0, ...((data && data.swaps) || []).map((m) => ms(m.post && m.post.createdAt))) + unread.requests + unread.unread;

function paint() {
  if (!data) return;
  const { me, profile, classmates, swaps } = data;
  if (lastVisit === null) {
    lastVisit = Number(store.get('studyswap-last-visit:' + me.uid) || 0);
    store.set('studyswap-last-visit:' + me.uid, String(Date.now()));
  }

  // Since you were last here
  const items = [];
  if (unread.requests) items.push(`<a class="text-link" href="connections.html#requests">${plural(unread.requests, 'request', 'requests')} to connect</a> waiting for you`);
  if (unread.unread) items.push(`<a class="text-link" href="connections.html">${plural(unread.unread, 'chat', 'chats')}</a> with new messages`);
  const fresh = lastVisit ? swaps.filter((m) => m.post && ms(m.post.createdAt) > lastVisit) : [];
  if (fresh.length) items.push(`${plural(fresh.length, 'new mutual swap', 'new mutual swaps')} below, from ${esc(fresh.slice(0, 2).map((m) => m.firstName).join(' and '))}${fresh.length > 2 ? ' and others' : ''}`);
  $('since-list').innerHTML = items.map((t) => `<li>${t}</li>`).join('');
  $('since-card').hidden = !items.length || hiddenNow('since-card');

  // Get set up
  const steps = [
    [(profile.skills || []).length > 0, 'Add topics you can help with', '#topics'],
    [(profile.wants || []).length > 0, 'Add topics you need help with', '#topics'],
    [!!(profile.bio || '').trim(), 'Write a one-line bio (what you’re studying, how you like to learn)', 'settings.html#profile'],
    [hasFreeTimes === true, 'Mark your usual free times so connections can schedule calls', 'connections.html']
  ];
  const todo = steps.filter(([done]) => !done).length;
  $('setup-list').innerHTML = steps.map(([done, label, href]) => `<li class="${done ? 'is-done' : ''}">${done ? '<span class="check" aria-hidden="true">✓</span>' : '<span class="check" aria-hidden="true"></span>'}${done ? `<span>${label}</span><span class="sr-only"> (done)</span>` : `<a class="text-link" href="${href}">${label}</a>`}</li>`).join('');
  $('setup-card').hidden = hasFreeTimes === null || !todo || hiddenNow('setup-card');

  // Invite classmates (few students at my school so far)
  const atMySchool = classmates.filter((p) => p.school === me.school).length;
  $('invite-title').textContent = atMySchool ? `Only ${plural(atMySchool, 'other student', 'other students')} at your school so far` : 'You’re the first at your school!';
  $('invite-text').textContent = 'StudySwap works best when your classmates are here too. Share it in your class group chat or with a study club.';
  $('invite-card').hidden = atMySchool >= 5 || hiddenNow('invite-card');

  $('home-notes').hidden = $('since-card').hidden && $('setup-card').hidden && $('invite-card').hidden;
}

document.addEventListener('studyswap:home-data', async (e) => {
  const first = !data;
  data = e.detail;
  paint();
  if (first) {
    const avail = await loadAvailability(data.me.uid);
    hasFreeTimes = !!avail && avail.days.some((d) => d.includes('1'));
    paint();
  }
});
document.addEventListener('studyswap:unread', (e) => { unread = e.detail; paint(); });
document.addEventListener('click', (e) => {
  const x = e.target.closest('[data-dismiss]');
  if (x) {
    const id = x.dataset.dismiss;
    store.set('studyswap-dismiss:' + id, String(id === 'since-card' ? sinceStamp() : Date.now()));
    paint();
    return;
  }
  if (e.target.closest('#invite-btn') && data) {
    shareText(`I’m using StudySwap to swap study help with classmates: I help you with what I know, you help me with what you know. Join me at ${data.me.school}!`);
  }
});
