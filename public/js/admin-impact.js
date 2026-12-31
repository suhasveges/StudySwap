// Admin page: "Impact so far": totals, never names. Uses Firestore count queries (cheap: about
// one read per 1,000 documents counted) plus the latest 300 ratings for the averages.
// Only admins can run these (the Security Rules let admins read profiles, posts and ratings).
import {
  collection, query, where, orderBy, limit, getDocs, getDoc, doc, getCountFromServer
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const count = async (q) => { try { return (await getCountFromServer(q)).data().count; } catch (e) { console.warn(e); return null; } };

async function show() {
  const posts = collection(db, 'requests');
  const [students, open, done, swapFb, callFb] = await Promise.all([
    count(collection(db, 'profiles')),
    count(query(posts, where('status', '==', 'open'))),
    count(query(posts, where('status', '==', 'solved'))),
    getDocs(query(collection(db, 'swapFeedback'), orderBy('createdAt', 'desc'), limit(300))).then((s) => s.docs.map((d) => d.data())).catch(() => []),
    getDocs(query(collection(db, 'callFeedback'), orderBy('createdAt', 'desc'), limit(300))).then((s) => s.docs.map((d) => d.data())).catch(() => [])
  ]);
  const avg = (l) => (l.length ? (l.reduce((n, r) => n + r.stars, 0) / l.length).toFixed(1) : '–');
  const answered = swapFb.filter((r) => r.canExplain);
  const explain = answered.length ? Math.round(100 * answered.filter((r) => r.canExplain === 'yes' || r.canExplain === 'partly').length / answered.length) + '%' : '–';
  const noShows = swapFb.filter((r) => r.noShow).length;
  const tiles = [
    [students ?? '–', 'Students with a profile'],
    [open ?? '–', 'Open swap posts'],
    [done ?? '–', 'Swaps marked done'],
    [avg(swapFb), `Average swap rating (${swapFb.length})`],
    [explain, `Could explain it afterwards (${answered.length} answers)`],
    [avg(callFb), `Average call rating (${callFb.length})`],
    [noShows, 'Swaps where a partner didn’t show']
  ];
  $('adm-impact').innerHTML = tiles.map(([n, label]) => `<div class="impact-tile"><span class="impact-num">${esc(n)}</span><span class="impact-label">${esc(label)}</span></div>`).join('');
}

async function start(me) {
  try {
    if (!(await getDoc(doc(db, 'admins', me.uid))).exists()) return;
    await show();
  } catch (err) {
    console.error(err);
    $('adm-impact').innerHTML = '<p class="empty-note">Couldn’t count right now. Reload to try again.</p>';
  }
}
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
