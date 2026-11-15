// Post a swap page: what you need help with + what you can help with in return,
// a live preview, mutual swaps (classmates who fit both ways), and posting the swap.
import { textProblem } from './text-safety.js';
import { loadMine, saveProfile } from './profile-data.js';
import {
  MAX_OPEN, MAX_OFFERS, postRequest, loadSwapPosts, loadPeople, loadWants, otherSchool,
  findSwaps, swapRows, uniqueTopics, initialsOf, shortName, LEVELS,
  TOPIC_LEVELS, paired, defaultLevel, levelOk, levelLabel, levelTag, levelsOf
} from './requests.js';
import { requestConnection, loadBlocks, loadConnections, otherOf } from './social.js';
import { attachTopicInput } from './topic-input.js';
import { tidy } from './topic-check.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const form = $('ask-form');
const topic = $('ask-topic'), details = $('details');
const offerInput = $('offer-add');
const askLevel = $('ask-level'), offerLevel = $('offer-lv');
// Level dropdowns (a chip's dropdown also offers "Pick a level" for old topics without one)
const levelOptions = (sel) => (levelOk(sel) ? '' : '<option value="any" selected>Pick a level</option>')
  + TOPIC_LEVELS.map(([k, label]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${label}</option>`).join('');
function setLevelDefaults(levelKey) {
  const lv = defaultLevel(levelKey);
  askLevel.innerHTML = levelOptions(lv);
  offerLevel.innerHTML = levelOptions(lv);
}
setLevelDefaults('high');
const xIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
let me = null, profile = null, busy = false, lastMatches = [];
let offers = [];                                   // "I can help with" topics for this post: [{ t, lv }]
let others = null;                                 // { posts, profiles, wants } from my school

// A topic picked from Home (help.html?topic=...) is chosen once my topics load
const fromHome = (new URLSearchParams(location.search).get('topic') || '').trim().toLowerCase();
const MIN_SUMMARY = 10;

// "I need help with" = one of the topics I need help with on my profile.
// No typing a new topic here: add or change topics in "Adjust your topics" on Home.
function renderNeedOptions() {
  const wants = paired(profile.wants, profile.wantLevels);
  if (!wants.length) {
    topic.innerHTML = '<option value="">a topic</option>';
    topic.disabled = true;
    $('ask-topic-err').innerHTML = 'First add a topic you need help with in <a class="text-link" href="index.html#topics">Adjust your topics</a> on Home.';
    return;
  }
  topic.disabled = false;
  // the topic from Home, or my only topic if I have just one
  const pick = (wants.find((w) => w.t.toLowerCase() === fromHome) || (wants.length === 1 ? wants[0] : {})).t || '';
  topic.innerHTML = '<option value="">a topic</option>'
    + wants.map((w) => `<option value="${esc(w.t)}"${w.t === pick ? ' selected' : ''}>${esc(w.t)}</option>`).join('');
}
// Start the "My level" dropdown at the level saved for the chosen topic
function levelFromProfile() {
  const want = paired(profile.wants, profile.wantLevels).find((w) => w.t.toLowerCase() === topic.value.trim().toLowerCase());
  if (want && levelOk(want.lv)) askLevel.value = want.lv;
}

function setErr(id, msg) {
  $(id).textContent = msg || '';
  const input = { 'ask-topic-err': topic, 'offers-err': offerInput, 'details-err': details }[id];
  if (input) { if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
}

function preview() {
  const t = topic.value.trim();
  $('pv-topic').textContent = t || 'Your topic';
  $('pv-level').textContent = levelLabel(askLevel.value);
  $('pv-details').textContent = details.value.trim();
  $('pv-details').hidden = !details.value.trim();
  $('pv-offers').innerHTML = offers.length ? offers.map((o) => `<span class="chip chip--ok">${esc(o.t)}${levelTag(o.lv, esc)}</span>`).join('')
    : '<span class="empty-note">Add at least one topic</span>';
  $('details-count').textContent = details.value.length + ' of 300';
}

// ---------- "I can help with" chips ----------
function renderOffers() {
  $('offers-list').innerHTML = offers.map((o, i) => `<li><span class="chip chip--edit">${esc(o.t)}<select class="chip-lvsel" data-i="${i}" aria-label="Level for ${esc(o.t)}">${levelOptions(o.lv)}</select><button class="chip-x" type="button" data-silent data-i="${i}" aria-label="Remove ${esc(o.t)}">${xIcon}</button></span></li>`).join('');
  offerInput.disabled = offerLevel.disabled = offers.length >= MAX_OFFERS;
  $('offer-add-btn').disabled = offers.length >= MAX_OFFERS;
  offerInput.placeholder = offers.length >= MAX_OFFERS ? `That’s the most (${MAX_OFFERS})` : 'Add a topic, like Factoring';
  preview();
  showMatches();
}

// Checks spelling, nicknames, junk and repeats before adding (topic-input.js)
const offerBox = attachTopicInput({
  input: offerInput,
  errEl: $('offers-err'),
  getExisting: () => offers.map((o) => o.t),
  onAdd: (t) => {
    if (offers.length >= MAX_OFFERS) return `You can list up to ${MAX_OFFERS} topics.`;
    offers.push({ t, lv: offerLevel.value });
    renderOffers();
    saveLevelsToProfile();
    return '';
  },
});
const addOffer = offerBox.add;
$('offer-add-btn').addEventListener('click', addOffer);
$('offers-list').addEventListener('change', (e) => {
  const sel = e.target.closest('.chip-lvsel');
  if (!sel) return;
  offers[Number(sel.dataset.i)].lv = sel.value;
  preview();
  showMatches();
  saveLevelsToProfile();
});
let levelTouched = false;   // don't reset a level the person already picked
askLevel.addEventListener('change', () => { levelTouched = true; preview(); showMatches(); saveLevelsToProfile(); });

// ---------- Keep my profile's topic levels in step with this page ----------
// If a topic here is also on my profile ("I can help with" or "I need help with")
// and I pick a different level for it, save that level to my profile too.
// Topics that aren't on my profile are only used for this post.
let saving = Promise.resolve();
function saveLevelsToProfile() {
  if (!me || !profile) return saving;
  const skills = paired(profile.skills, profile.skillLevels);
  const wants = paired(profile.wants, profile.wantLevels);
  let changed = false;
  const update = (list, t, lv) => {
    const hit = list.find((x) => x.t.toLowerCase() === t.toLowerCase());
    if (hit && levelOk(lv) && hit.lv !== lv) { hit.lv = lv; changed = true; }
  };
  offers.forEach((o) => update(skills, o.t, o.lv));
  const need = topic.value.trim().replace(/\s+/g, ' ');
  if (need) update(wants, need, askLevel.value);
  if (!changed) return saving;
  const next = { ...profile, skillLevels: levelsOf(skills), wantLevels: levelsOf(wants) };
  profile = next;
  saving = saving.then(() => saveProfile(me, next))
    .then(() => toast('Level saved to your profile.', 'success'))
    .catch((err) => { console.error(err); toast('Couldn’t save the level to your profile. Check your internet connection.', 'error'); });
  return saving;
}
$('offers-list').addEventListener('click', (e) => {
  const x = e.target.closest('.chip-x');
  if (!x) return;
  offers.splice(Number(x.dataset.i), 1);
  renderOffers();
  const next = $('offers-list').querySelectorAll('.chip-x')[Math.min(Number(x.dataset.i), offers.length - 1)];
  (next || offerInput).focus();
});

// ---------- Mutual swaps for what's in the form ----------
let matchTimer = 0;
function showMatches() {
  clearTimeout(matchTimer);
  matchTimer = setTimeout(() => {
    const t = topic.value.trim();
    const box = $('ask-helpers');
    if (!others) { box.innerHTML = '<p class="empty-note">Loading classmates…</p>'; return; }
    if (!t) { box.innerHTML = '<p class="empty-note">Pick what you need help with to see mutual swaps.</p>'; return; }
    if (!offers.length) { box.innerHTML = '<p class="empty-note">Add a topic you can help with to see mutual swaps.</p>'; return; }
    const list = findSwaps({ offers, needs: [{ t, lv: askLevel.value }] }, others.posts, others.profiles, others.wants).slice(0, 5);
    lastMatches = list;
    box.innerHTML = list.length ? list.map((m) => `
      <div class="helper">
        <span class="avatar av-${esc(m.avatarColor || 'blue')}" data-photo-uid="${esc(m.uid)}" aria-hidden="true">${esc(initialsOf(m))}</span>
        <div class="grow">
          <p class="person-name"><a class="person-link" href="profile.html?u=${encodeURIComponent(m.uid)}">${esc(shortName(m))}</a> <span class="person-sub">${esc((LEVELS[m.level] || '') + otherSchool(m, me))}</span></p>
          ${swapRows(m, esc)}
        </div>
        <button class="btn btn--primary btn--swap" type="button" data-silent data-ask="${esc(m.uid)}" aria-label="Swap with ${esc(shortName(m))}">Swap</button>
      </div>`).join('')
      : '<p class="empty-note">No mutual swap yet. Post anyway: when a classmate’s post or profile fits both ways, they’ll show up on your Home page.</p>';
  }, 200);
}

details.addEventListener('input', () => { preview(); setErr('details-err', ''); });
topic.addEventListener('change', () => {
  setErr('ask-topic-err', '');
  if (profile) levelFromProfile();
  preview();
  showMatches();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  setErr('ask-form-err', '');
  const t = topic.value.trim().replace(/\s+/g, ' ');
  if (!t) {
    if (!topic.disabled) setErr('ask-topic-err', 'Pick the topic you need help with.');
    topic.focus();
    return;
  }
  if (details.value.trim().length < MIN_SUMMARY) {
    setErr('details-err', 'Write a short summary of what you need help with (at least a few words).');
    details.focus();
    return;
  }
  const unsafe = textProblem(details.value);   // other students read this: no contact info or rude words
  if (unsafe) { setErr('details-err', unsafe); details.focus(); return; }
  if (offerInput.value.trim()) {                // typed but didn't press Add: count it
    addOffer();
    if (offerInput.value.trim()) return;         // not added: a "Did you mean" question or an error is showing
  }
  if (!offers.length) { setErr('offers-err', 'Add at least one topic you can help with. That’s what makes it a swap.'); offerInput.focus(); return; }
  if (!me) { setErr('ask-form-err', 'Still loading your account. Try again in a moment.'); return; }
  const btn = $('ask-post');
  busy = true;
  btn.disabled = true;
  btn.textContent = 'Posting…';
  try {
    await saveLevelsToProfile();   // e.g. levels picked before the topic matched one on my profile
    const mine = (await loadSwapPosts(me)).filter((r) => r.uid === me.uid && r.status === 'open');
    if (mine.length >= MAX_OPEN) {
      setErr('ask-form-err', `You already have ${MAX_OPEN} open swap posts. Mark one as done or close it on Home first.`);
      return;
    }
    await postRequest(me, profile || {}, { topic: t, topicLevel: askLevel.value, offers, course: '', deadline: '', details: details.value.trim() });
    try { sessionStorage.setItem('studyswap-toast', `Posted. Classmates who fit both ways will see your swap for “${t}”.`); } catch (e2) { /* toast just won't show */ }
    location.href = 'index.html#mine-title';
  } catch (err) {
    console.error(err);
    setErr('ask-form-err', 'Couldn’t post your swap. Check your internet connection and try again.');
  } finally {
    busy = false;
    btn.disabled = false;
    btn.textContent = 'Post swap';
  }
});

async function start(detail) {
  me = detail;
  try {
    profile = await loadMine(me.uid);
    // Fill "I need help with" from my profile, start the levels at my level of study,
    // and the topic's level from my wanted topics
    renderNeedOptions();
    if (!levelTouched) { setLevelDefaults(me.levelKey); levelFromProfile(); }
    // (older topics were saved as typed: show them with tidy capitals, "ap bio" -> "AP Bio")
    if (!offers.length) { offers = uniqueTopics(paired(profile.skills, profile.skillLevels)).slice(0, MAX_OFFERS).map((o) => ({ ...o, t: tidy(o.t) || o.t })); renderOffers(); }
    preview();
    document.querySelectorAll('.req .avatar--me').forEach((a) => { a.classList.add('av-' + (profile.avatarColor || 'blue')); });
  } catch (err) {
    console.error('Could not load your profile', err);
    topic.innerHTML = '<option value="">a topic</option>';
    setErr('ask-topic-err', 'Couldn’t load your topics. Check your internet connection and reload.');
  }
  try {
    const [posts, profiles, wants, blocks, conns] = await Promise.all([
      loadSwapPosts(me),
      loadPeople(me),
      loadWants(me).catch(() => new Map()),
      loadBlocks(me.uid).catch(() => ({ hidden: new Set() })),
      loadConnections(me.uid).catch(() => [])
    ]);
    // Skip people I already have a connection with (requested, accepted or declined)
    const taken = new Set(conns.map((c) => otherOf(c, me.uid)));
    const ok = (uid) => uid !== me.uid && !blocks.hidden.has(uid) && !taken.has(uid);
    others = {
      posts: posts.filter((r) => r.status === 'open' && ok(r.uid)),
      profiles: profiles.filter((p) => ok(p.uid)),
      wants
    };
  } catch (err) {
    console.error('Could not load classmates', err);
    $('ask-helpers').innerHTML = '<p class="empty-note">Couldn’t load classmates. Check your connection and reload.</p>';
    return;
  }
  showMatches();
}

// "Swap" next to a match sends them a connection request about this swap
$('ask-helpers').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-ask]');
  if (!btn || btn.disabled || !me) return;
  const m = lastMatches.find((x) => x.uid === btn.dataset.ask);
  if (!m) return;
  btn.disabled = true;
  try {
    const res = await requestConnection(me, { firstName: me.first, lastInitial: (me.last || '').charAt(0), avatarColor: (profile || {}).avatarColor },
      { uid: m.uid, firstName: m.firstName, lastInitial: m.lastInitial, avatarColor: m.avatarColor }, `Swap: ${m.get.need} / ${m.give.need}`);
    // Either way there's now a connection with them, so stop suggesting them
    others.posts = others.posts.filter((r) => r.uid !== m.uid);
    others.profiles = others.profiles.filter((p) => p.uid !== m.uid);
    showMatches();
    if (res.sent) { toast(`Swap request sent to ${shortName(m)}. When they accept, you can chat.`, 'success'); return; }
    toast(res.already === 'accepted' ? `You’re already connected with ${shortName(m)}. Find them in Connections.` : `There’s already a request between you and ${shortName(m)}.`, 'info');
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    toast('Couldn’t send the request. Check your internet connection and try again.', 'error');
  }
});

renderOffers();
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
