// Ask for help page: live preview, real helper suggestions, and posting the request.
import { loadMine } from './profile-data.js';
import { MAX_OPEN, postRequest, loadSchoolRequests, loadSchoolProfiles, findHelpers, initialsOf, shortName, LEVELS } from './requests.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const form = $('ask-form');
const topic = $('ask-topic'), course = $('ask-course'), deadline = $('ask-deadline'), details = $('details');
let me = null, profile = null, classmates = null, busy = false;

// Start with whatever was typed in the Home banner
const fromHome = new URLSearchParams(location.search).get('topic');
if (fromHome) topic.value = fromHome.slice(0, 60);

function setErr(id, msg) {
  $(id).textContent = msg || '';
  if (id === 'ask-topic-err') { if (msg) topic.setAttribute('aria-invalid', 'true'); else topic.removeAttribute('aria-invalid'); }
}

function preview() {
  const t = topic.value.trim();
  $('pv-topic').textContent = t || 'Your topic';
  const chips = [];
  if (course.value.trim()) chips.push(`<span class="chip">${esc(course.value.trim())}</span>`);
  if (deadline.value.trim()) chips.push(`<span class="chip chip--due">Before ${esc(deadline.value.trim())}</span>`);
  $('pv-chips').innerHTML = chips.join('');
  $('pv-details').textContent = details.value.trim();
  $('pv-details').hidden = !details.value.trim();
  $('details-count').textContent = details.value.length + ' of 300';
}

let helperTimer = 0;
function showHelpers() {
  clearTimeout(helperTimer);
  helperTimer = setTimeout(() => {
    const t = topic.value.trim();
    const box = $('ask-helpers');
    if (!classmates) { box.innerHTML = '<p class="empty-note">Loading classmates…</p>'; return; }
    if (t.length < 2) { box.innerHTML = '<p class="empty-note">Type a topic to see classmates who listed it.</p>'; return; }
    const list = findHelpers(classmates, t);
    box.innerHTML = list.length ? list.map((p) => `
      <div class="helper">
        <span class="avatar av-${esc(p.avatarColor || 'blue')}" aria-hidden="true">${esc(initialsOf(p))}</span>
        <div>
          <p class="person-name">${esc(shortName(p))} <span class="person-sub">${esc(LEVELS[p.level] || '')}</span></p>
          <p class="helper-why">${esc(p.reason)}</p>
        </div>
      </div>`).join('')
      : '<p class="empty-note">No one at your school has listed this topic yet. Post anyway: everyone at your school can still see it and offer to help.</p>';
  }, 200);
}

[topic, course, deadline, details].forEach((el) => el.addEventListener('input', () => {
  preview();
  if (el === topic) { setErr('ask-topic-err', ''); showHelpers(); }
}));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  setErr('ask-form-err', '');
  const t = topic.value.trim().replace(/\s+/g, ' ');
  if (t.length < 2) { setErr('ask-topic-err', 'Type what you need help with, like “quadratics”.'); topic.focus(); return; }
  if (!me) { setErr('ask-form-err', 'Still loading your account. Try again in a moment.'); return; }
  const btn = $('ask-post');
  busy = true;
  btn.disabled = true;
  btn.textContent = 'Posting…';
  try {
    const mine = (await loadSchoolRequests(me.school)).filter((r) => r.uid === me.uid && r.status === 'open');
    if (mine.length >= MAX_OPEN) {
      setErr('ask-form-err', `You already have ${MAX_OPEN} open requests. Mark one as solved or close it on Home first.`);
      return;
    }
    await postRequest(me, profile || {}, { topic: t, course: course.value.trim(), deadline: deadline.value.trim(), details: details.value.trim() });
    try { sessionStorage.setItem('studyswap-toast', `Posted. Students at your school can now see “${t}”.`); } catch (e2) { /* toast just won't show */ }
    location.href = 'index.html#mine-title';
  } catch (err) {
    console.error(err);
    setErr('ask-form-err', 'Couldn’t post your request. Check your internet connection and try again.');
  } finally {
    busy = false;
    btn.disabled = false;
    btn.textContent = 'Post request';
  }
});

async function start(detail) {
  me = detail;
  try {
    profile = await loadMine(me.uid);
    $('my-course-list').innerHTML = profile.courses.map((c) => `<option value="${esc(c)}"></option>`).join('');
    if (!course.value && profile.courses.length === 1) { course.value = profile.courses[0]; preview(); }
    document.querySelectorAll('.req .avatar--me').forEach((a) => { a.classList.add('av-' + (profile.avatarColor || 'blue')); });
  } catch (err) { console.error('Could not load your profile', err); }
  try {
    classmates = await loadSchoolProfiles(me.school, me.uid);
  } catch (err) {
    console.error('Could not load classmates', err);
    $('ask-helpers').innerHTML = '<p class="empty-note">Couldn’t load classmates. Check your connection and reload.</p>';
    return;
  }
  showHelpers();
}

preview();
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
