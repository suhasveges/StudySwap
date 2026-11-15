// Swap posts and mutual-swap matching (Firestore). Used by Home and the Swap page.
//   requests/{id}  one swap post: what I need help with (topic) + what I can help with (offers).
//                  Students at the same school can read it, and (if both chose "Anywhere")
//                  students at the same level at other schools (firestore.rules).
// Matching is plain rules, no scores. Two students are a mutual swap when
// I can help with something they need AND they can help with something I need.
// That can come from an open swap post, or from the topics on their profile
// ("Topics I can help with" + "Topics I want help with"). Every match says why.
import {
  collection, query, where, limit, getDocs, addDoc, doc, setDoc, updateDoc, deleteDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';
import { norm, base, partsOf, allParts } from './related.js';

export const MAX_OPEN = 5;   // keep it fair: up to 5 open swap posts per person at a time
export const MAX_OFFERS = 8; // up to 8 "I can help with" skills per post (same as the profile)
// Swap posts nobody has touched for 30 days are hidden from classmates (so lists stay fresh).
// The owner still sees theirs on Home with a Renew button. Renew / Post again resets the 30 days.
export const POST_DAYS = 30;

const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);
// Last time the owner posted, re-posted or renewed it
const lastActive = (r) => Math.max(ms(r.createdAt), ms(r.updatedAt));
// An open post older than POST_DAYS. (A post that's still saving has no time yet: not stale.)
export const isStale = (r, now = Date.now()) => r.status === 'open' && lastActive(r) > 0
  && now - lastActive(r) > POST_DAYS * 86400000;
const STOP = new Set(['and', 'the', 'of', 'in', 'for', 'to', 'a', 'an', 'with', 'on', 'how', 'i', 'my']);
// "quadratics" and "quadratic" count as the same word (drop a plural ending)
const stem = (w) => (w.length > 4 ? w.replace(/(es|s)$/, '') : w);
const words = (t) => norm(t).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map(stem);

// Course numbers: "Algebra I" = 1, "Calculus III" = 3. Knowing Algebra I doesn't cover Algebra II.
const NUMS = { i: 1, ii: 2, iii: 3, 1: 1, 2: 2, 3: 3 };
const courseNum = (t) => { const m = t.match(/(?:^| )(iii|ii|i|1|2|3)$/); return m ? NUMS[m[1]] : 0; };

// How does `skill` fit `topic`? { kind, why } or null.
//   exact  = same topic
//   covers = the skill includes the topic (Algebra II covers Factoring)
//   part   = the skill is one part of the topic (Factoring is part of Quadratics): a weaker match
export function matchKind(skill, topic) {
  const s = norm(skill);
  const t = norm(topic);
  if (!s || !t) return null;
  if (s === t) return { kind: 'exact', why: '' };
  const bs = base(s);
  const bt = base(t);
  if (bs === bt || allParts(bs).has(bt)) return { kind: 'covers', why: `“${skill}” covers “${topic}”` };
  if (partsOf(bt).has(bs)) return { kind: 'part', why: `“${skill}” is part of “${topic}”` };
  const ns = courseNum(s);
  const nt = courseNum(t);
  if (ns && nt && ns < nt) return null;                   // Algebra I doesn't cover Algebra II
  const has = (a, b) => (` ${a} `).includes(` ${b} `);  // whole words only
  if (has(s, t) || has(t, s)) return { kind: 'covers', why: `“${skill}” covers “${topic}”` };
  const tw = words(topic);
  return words(skill).some((w) => tw.includes(w)) ? { kind: 'covers', why: `“${skill}” is related to “${topic}”` } : null;
}

// Why does `skill` fit `topic`? Returns '' if it doesn't.
export function matchReason(skill, topic) {
  const k = matchKind(skill, topic);
  if (!k) return '';
  return k.kind === 'exact' ? `Listed “${skill}” as a topic they can help with.` : `Listed ${k.why}.`;
}

// A swap post always lists what you can help with. Old one-way help requests
// (from before swaps) have no "offers", so they're skipped.
export const isSwap = (r) => Array.isArray(r.offers) && r.offers.length > 0;

// ---------- Who you can find ----------
// Two places swaps come from:
//   1. Your school (always).
//   2. Anywhere: students at OTHER schools in YOUR COUNTRY, only when you both chose "Anywhere"
//      (Settings > Privacy, OFF by default: students turn it on) and you're at the same level of
//      study (middle, high, college). Middle school in Texas <-> middle school in Florida, yes; a
//      13-year-old and a stranger in college, never. firestore.rules checks all of this too.
// me.reach comes from auth-guard: ANYWHERE or 'school'.
// The saved value for "Anywhere" is 'all-schools'. (Before Nov 2026 it was 'anywhere' and on by
// default. Those old records now count as "Only my school", so nobody is shown to other schools
// unless they turned it on themselves.)
export const ANYWHERE = 'all-schools';
export const findsAnywhere = (me) => me.reach === ANYWHERE;

// Run the "anywhere" query, but never let it break the school list: if it fails
// (offline, or the rules haven't been updated yet), you still see your school.
async function anywhere(me, run) {
  if (!findsAnywhere(me) || !me.levelKey || !me.country) return [];
  try { return (await run()).docs; } catch (err) { console.warn('Couldn’t load swaps from other schools', err); return []; }
}
// ---------- A short cache (fewer database reads) ----------
// Home, Swap, Connections and Profile all load the same lists of classmates. Without a cache,
// every page change re-reads up to hundreds of documents, and the free plan allows 50,000 reads
// a day for the WHOLE app. So other people's lists are kept in this tab for 2 minutes.
// (Your own posts are never cached, so a new post or a status change shows right away.)
const CACHE_MS = 2 * 60000;
const toPlain = (v) => (v && typeof v.toMillis === 'function' ? { __ts: v.toMillis() }
  : Array.isArray(v) ? v.map(toPlain)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toPlain(x)])) : v);
const fromPlain = (v) => (v && typeof v === 'object' && '__ts' in v ? { toMillis: () => v.__ts, toDate: () => new Date(v.__ts) }
  : Array.isArray(v) ? v.map(fromPlain)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromPlain(x)])) : v);
async function cached(me, name, load) {
  const key = `studyswap-cache:${name}:${me.uid}:${me.reach}:${me.school}`;
  try {
    const hit = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (hit && Date.now() - hit.at < CACHE_MS) return fromPlain(hit.rows);
  } catch (e) { /* storage blocked or broken: just load */ }
  const rows = await load();
  try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), rows: toPlain(rows) })); } catch (e) { /* full or blocked */ }
  return rows;
}
// Forget the cached lists (after blocking someone, or changing who can find you).
export function clearListCache() {
  try { Object.keys(sessionStorage).filter((k) => k.startsWith('studyswap-cache:')).forEach((k) => sessionStorage.removeItem(k)); } catch (e) { /* blocked */ }
}

// Join two lists of documents, each one only once.
const joinDocs = (a, b) => [...new Map([...a, ...b].map((d) => [d.id, d])).values()];

// Swap posts I can see, newest first: ALL of mine (open or not, for "Your swap posts"),
// plus the OPEN ones from my school and from anywhere. Only open posts are loaded for
// other people, so closed posts can never push open ones off the list.
export async function loadSwapPosts(me) {
  const reqs = collection(db, 'requests');
  const plain = (docs) => docs.map((d) => ({ id: d.id, ...d.data() }));
  const [mine, others] = await Promise.all([
    getDocs(query(reqs, where('school', '==', me.school), where('uid', '==', me.uid))).then((s) => plain(s.docs)),
    cached(me, 'posts', async () => {
      const [school, far] = await Promise.all([
        getDocs(query(reqs, where('school', '==', me.school), where('status', '==', 'open'), limit(300))).then((s) => s.docs),
        anywhere(me, () => getDocs(query(reqs, where('reach', '==', ANYWHERE), where('level', '==', me.levelKey), where('country', '==', me.country), where('status', '==', 'open'), limit(300))))
      ]);
      return plain(joinDocs(school, far)).filter((r) => r.uid !== me.uid);
    })
  ]);
  return [...mine, ...others]
    .filter((r) => isSwap(r) && (r.uid === me.uid || !isStale(r)))   // classmates' old posts are hidden
    .sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
}

// Other students' public profile cards (not me): my school + anywhere.
export const loadPeople = (me) => cached(me, 'people', () => loadPeopleNow(me));
async function loadPeopleNow(me) {
  const col = collection(db, 'profiles');
  const [school, far] = await Promise.all([
    getDocs(query(col, where('school', '==', me.school), limit(300))).then((s) => s.docs),
    anywhere(me, () => getDocs(query(col, where('reach', '==', ANYWHERE), where('level', '==', me.levelKey), where('country', '==', me.country), where('suggest', '==', true), limit(300))))
  ]);
  return joinDocs(school, far).map((d) => ({ uid: d.id, ...d.data() })).filter((p) => p.uid !== me.uid);
}

// "Topics I want help with" that students chose to show (the rules only let me read those),
// from my school + anywhere. Map: uid -> [{ t, lv }].
export async function loadWants(me) {
  return new Map(await cached(me, 'wants', () => loadWantsNow(me)));
}
async function loadWantsNow(me) {
  const col = collection(db, 'profileWants');
  const [school, far] = await Promise.all([
    getDocs(query(col, where('school', '==', me.school), where('vis', '==', 'class'), limit(300))).then((s) => s.docs),
    anywhere(me, () => getDocs(query(col, where('reach', '==', ANYWHERE), where('level', '==', me.levelKey), where('country', '==', me.country), where('vis', '==', 'class'), limit(300))))
  ]);
  return joinDocs(school, far).map((d) => [d.id, paired(d.data().wants, d.data().wantLevels)]);
}

// " · Plano West High School" when someone is from another school, '' when they're from mine.
// Who can see my swap posts, in plain words.
export const whoSees = (me) => (findsAnywhere(me)
  ? `Students at your school, and ${{ middle: 'middle school', high: 'high school', college: 'college' }[me.levelKey] || ''} students at other schools in your country, can see it.`.replace('and  students', 'and students')
  : 'Students at your school can see it.');

export const otherSchool = (p, me) => (p && p.school && p.school !== me.school ? ` · ${p.school}` : '');

export async function postRequest(me, profile, fields) {
  return addDoc(collection(db, 'requests'), {
    uid: me.uid,
    firstName: me.first,
    lastInitial: (me.last || '').charAt(0).toUpperCase(),
    level: me.levelKey,
    school: me.school,
    reach: findsAnywhere(me) ? ANYWHERE : 'school',
    country: me.country,
    avatarColor: profile.avatarColor || 'blue',
    topic: fields.topic.slice(0, 60),
    topicLevel: levelOk(fields.topicLevel) ? fields.topicLevel : 'any',
    offers: topicsOf(fields.offers).slice(0, MAX_OFFERS).map((o) => o.slice(0, 40)),
    offerLevels: levelsOf(fields.offers).slice(0, MAX_OFFERS),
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
// "How did this swap go?" after marking a post done. Saved to swapFeedback/{postId_uid},
// once per post. Private: only admins can read it (admin.html). firestore.rules checks
// that the post is yours and marked done.
// extra (optional): { canExplain: 'yes' | 'partly' | 'no', noShow: true/false }
export async function sendSwapFeedback(me, requestId, stars, note, extra = {}) {
  await setDoc(doc(db, 'swapFeedback', requestId + '_' + me.uid), {
    uid: me.uid, requestId, stars, note: (note || '').slice(0, 500), school: me.school, createdAt: serverTimestamp(),
    ...(['yes', 'partly', 'no'].includes(extra.canExplain) ? { canExplain: extra.canExplain } : {}),
    ...(extra.noShow ? { noShow: true } : {})
  });
}

export async function deleteMyRequests(uid, school) {
  const snap = await getDocs(query(collection(db, 'requests'), where('school', '==', school), where('uid', '==', uid)));
  for (const d of snap.docs) await deleteDoc(d.ref);
}

// Does `skill` cover `topic`? (same rules as matchReason)
export const fits = (skill, topic) => !!matchKind(skill, topic);

// ---------- Topic levels ----------
// Every topic can have a level, saved in a list next to the topic list
// (skills + skillLevels, wants + wantLevels, offers + offerLevels, topic + topicLevel).
//   "I can help with Chemistry: College"  = I can teach it up to College level.
//   "I need help with Chemistry: High school" = that's the level I'm at.
// 'any' = no level picked yet (topics saved before levels existed).
export const TOPIC_LEVELS = [
  ['ms', 'Middle school'], ['hs', 'High school'], ['ap', 'AP / Honors'], ['college', 'College'], ['pro', 'Professional']
];
const RANK = Object.fromEntries(TOPIC_LEVELS.map(([k], i) => [k, i + 1]));
export const levelOk = (lv) => lv in RANK;
export const levelLabel = (lv) => (TOPIC_LEVELS.find(([k]) => k === lv) || [])[1] || '';
// A new topic starts at the student's own level of study.
export const defaultLevel = (levelKey) => ({ middle: 'ms', high: 'hs', college: 'college' }[levelKey] || 'hs');

// Topics + their levels -> [{ t, lv }]. Plain strings become { t, lv: 'any' }.
export function paired(list, levels) {
  return (list || []).map((x, i) => (typeof x === 'object' && x
    ? { t: x.t, lv: levelOk(x.lv) ? x.lv : 'any' }
    : { t: x, lv: levelOk((levels || [])[i]) ? levels[i] : 'any' }));
}
// [{ t, lv }] -> the two lists Firestore stores.
export const topicsOf = (items) => items.map((x) => x.t);
export const levelsOf = (items) => items.map((x) => (levelOk(x.lv) ? x.lv : 'any'));

// Can someone who knows it up to `skillLv` help someone at `needLv`?
// Yes if they're at that level or above. Unknown ('any') always fits.
// Returns how far apart the levels are (0 = same level), or -1 if it doesn't fit.
export function levelGap(skillLv, needLv) {
  if (!levelOk(skillLv) || !levelOk(needLv)) return 0.5;   // unknown: fits, but a known close level ranks first
  const gap = RANK[skillLv] - RANK[needLv];
  return gap >= 0 ? gap : -1;
}

// exact first, then covers, then part (the weaker "Related topic" match)
const RANK_KIND = { exact: 0, covers: 1, part: 2 };
// The best skill for one of the needs: same name first, then covers, then part, then the closest level.
// { skill, need, kind, exact, skillLv, needLv, gap } or null.
function firstFit(skills, needs) {
  let best = null;
  const better = (a, b) => !b || RANK_KIND[a.kind] < RANK_KIND[b.kind] || (a.kind === b.kind && a.gap < b.gap);
  for (const n of paired(needs)) {
    for (const s of paired(skills)) {
      const k = matchKind(s.t, n.t);
      if (!k) continue;
      const gap = levelGap(s.lv, n.lv);
      if (gap < 0) continue;                              // they need a higher level than this
      const found = { skill: s.t, need: n.t, kind: k.kind, exact: k.kind === 'exact', skillLv: s.lv, needLv: n.lv, gap };
      if (better(found, best)) best = found;
    }
  }
  return best;
}

// Remove repeats (ignoring case and spaces at the ends). Works on strings or { t, lv }.
export function uniqueTopics(list) {
  const seen = new Set();
  return list.filter((x) => {
    const k = String((x && typeof x === 'object' ? x.t : x) || '').toLowerCase().trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Everything I can help with and everything I need, with levels:
// my profile topics + my open swap posts.
export function sidesOf(profile, myOpenPosts) {
  return {
    offers: uniqueTopics([...paired(profile.skills, profile.skillLevels), ...myOpenPosts.flatMap((r) => paired(r.offers, r.offerLevels))]),
    needs: uniqueTopics([...paired(profile.wants, profile.wantLevels), ...myOpenPosts.map((r) => ({ t: r.topic, lv: r.topicLevel || 'any' }))])
  };
}

// Mutual swaps for me, one per student, best first.
//   mine:     { offers, needs } from sidesOf() (or plain topic lists)
//   posts:    open swap posts from other students (my school + anywhere)
//   profiles: other students' public profiles (skills), wants: Map uid -> [{ t, lv }]
// Each result: { uid, firstName, lastInitial, level, avatarColor, post (or null),
//   give: { skill, need, skillLv, needLv } = I help them, get: { ... } = they help me }
export function findSwaps(mine, posts, profiles, wants) {
  const out = new Map();
  for (const r of posts) {
    if (out.has(r.uid)) continue;                       // newest matching post wins
    const give = firstFit(mine.offers, [{ t: r.topic, lv: r.topicLevel || 'any' }]);
    const get = give && firstFit(paired(r.offers, r.offerLevels), mine.needs);
    if (give && get) out.set(r.uid, { uid: r.uid, firstName: r.firstName, lastInitial: r.lastInitial, level: r.level, school: r.school, avatarColor: r.avatarColor, post: r, give, get });
  }
  for (const p of profiles) {
    if (out.has(p.uid) || p.suggest === false) continue;
    const give = firstFit(mine.offers, wants.get(p.uid));
    const get = give && firstFit(paired(p.skills, p.skillLevels), mine.needs);
    if (give && get) out.set(p.uid, { uid: p.uid, firstName: p.firstName, lastInitial: p.lastInitial, level: p.level, school: p.school, avatarColor: p.avatarColor, post: null, give, get });
  }
  // Order: full matches before "Related topic" ones, then swap posts first, then closer names and levels.
  const score = (m) => RANK_KIND[m.give.kind] + RANK_KIND[m.get.kind];
  const gap = (m) => m.give.gap + m.get.gap;
  return [...out.values()].sort((a, b) => Number(isRelated(a)) - Number(isRelated(b))
    || Number(!!b.post) - Number(!!a.post) || score(a) - score(b)
    || gap(a) - gap(b) || String(a.firstName).localeCompare(String(b.firstName)));
}

// " (High school level)" or '' when no level is known.
const atLevel = (lv) => (levelOk(lv) ? ` (${levelLabel(lv)} level)` : '');

// The plain-language reason for a match, with levels when we know them.
export function swapReason(m) {
  const name = shortName(m);
  return `You can help ${name} with “${m.give.need}”${atLevel(m.give.needLv)}${m.give.exact ? '' : `. You know “${m.give.skill}”`}. `
    + `${name} can help you with “${m.get.need}”${atLevel(m.get.needLv)}${m.get.exact ? '' : `. They know “${m.get.skill}”`}.`;
}

// "Chemistry" + a small level tag, for chips. `esc` = the caller's HTML escaper.
export const levelTag = (lv, esc) => (levelOk(lv) ? ` <span class="chip-lv">${esc(levelLabel(lv))}</span>` : '');

// The short "why" under the two swap rows. The rows already say what each person
// teaches and learns, so this only adds what isn't obvious: when the topic names differ.
// A "Related topic" swap: one side only knows a part of what the other needs
// (knows Factoring, needs help with Quadratics). Still useful, but labeled and shown last.
export const isRelated = (m) => m.give.kind === 'part' || m.get.kind === 'part';

export function swapWhy(m) {
  const name = m.firstName || 'They';
  const how = (x) => (x.kind === 'part' ? 'is part of' : 'covers');
  const parts = [];
  if (!m.give.exact) parts.push(`You know “${m.give.skill}”, which ${how(m.give)} “${m.give.need}”.`);
  if (!m.get.exact) parts.push(`${name} knows “${m.get.skill}”, which ${how(m.get)} “${m.get.need}”.`);
  if (isRelated(m)) parts.push('Good for one piece of the topic, maybe not all of it.');
  return parts.length ? parts.join(' ') : 'You each listed what the other needs.';
}

// The swap in two big, easy-to-read rows (used on every swap card):
//   You teach   Factoring
//   You learn   Biology
//   [Swap post] Why: ...
// `esc` = the caller's HTML escaper. `source` = false hides the Swap post / Profile topics badge.
export function swapRows(m, esc, source = true) {
  const badge = (source ? `<span class="badge badge--swap">${m.post ? 'Swap post' : 'Profile topics'}</span>` : '')
    + (isRelated(m) ? '<span class="badge badge--related">Related topic</span>' : '');
  return `
    <dl class="swap-rows">
      <div class="swap-row"><dt>You teach</dt><dd>${esc(m.give.need)}${levelTag(m.give.needLv, esc)}</dd></div>
      <div class="swap-row"><dt>You learn</dt><dd>${esc(m.get.need)}${levelTag(m.get.needLv, esc)}</dd></div>
    </dl>
    <p class="swap-why">${badge}${esc(swapWhy(m))}</p>`;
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
