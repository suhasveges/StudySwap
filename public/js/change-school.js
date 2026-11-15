// Settings > Account > "Change school or level": for moving up (8th grade -> high school,
// 12th grade -> college) or transferring schools. Rules (firestore.rules, schoolChangeOk):
//   - only the same level or ONE level up (never college -> middle school)
//   - your age must fit the new level (middle 13-15, high 13-19, college 16+)
//   - once every 90 days
// What happens, in order:
//   1. Your private record gets the new school, level and grade (stops here if the rules say no).
//   2. Your swap posts are deleted (they belong to your old school, and can't be moved).
//   3. Your profile card, bio, wanted topics and photo settings are saved again with the new school,
//      so the right students can find you (and your old school no longer can).
// Your connections and chats stay.
import { doc, updateDoc, getDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';
import { GRADES } from './grades.js';
import { STATES } from './states.js';
import { matchSchool } from './school-match.js';
import { loadMine, saveProfile, savePhotoVis } from './profile-data.js';
import { deleteMyRequests } from './requests.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LEVELS = { middle: 'Middle school', high: 'High school', college: 'College' };
const NEXT = { middle: ['middle', 'high'], high: ['high', 'college'], college: ['college'] };
const cache = new Map();
const loadJson = async (url) => {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.json(); }));
  return cache.get(url);
};

function open(me, returnFocus) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog';
  dlg.setAttribute('aria-labelledby', 'cs-title');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="cs-title">Change school or level</h2>
      <p>Moved up to high school or college, or changed schools? Your open swap posts will be deleted (they belong to your old school). Your connections and chats stay. You can do this once every 90 days.</p>
      <div class="field">
        <label class="field-label" for="cs-level">Level of study</label>
        <select class="input" id="cs-level">${NEXT[me.levelKey].map((l) => `<option value="${l}"${l === me.levelKey ? ' selected' : ''}>${LEVELS[l]}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label class="field-label" for="cs-grade">Grade</label>
        <select class="input" id="cs-grade"></select>
      </div>
      <div class="field" id="cs-state-field">
        <label class="field-label" for="cs-state">State</label>
        <select class="input" id="cs-state"><option value="">Choose one</option>${Object.entries(STATES).map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label class="field-label" for="cs-school" id="cs-school-label">School name</label>
        <input class="input" id="cs-school" list="cs-list" autocomplete="off" maxlength="150">
        <datalist id="cs-list"></datalist>
        <p class="field-hint" id="cs-fix" hidden></p>
      </div>
      <p class="field-error" id="cs-err" role="alert"></p>
      <div class="dialog-actions">
        <button class="btn btn--ghost" type="button" data-silent data-close>Cancel</button>
        <button class="btn btn--primary btn--sm" type="submit" data-silent id="cs-save">Change</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  const q = (s) => dlg.querySelector(s);
  let options = [], kept = '';
  const level = () => q('#cs-level').value;
  const err = (m) => { q('#cs-err').textContent = m; };

  const fillGrades = () => {
    q('#cs-grade').innerHTML = GRADES[level()].map(([c, n]) => `<option value="${c}"${c === me.grade && level() === me.levelKey ? ' selected' : ''}>${esc(n)}</option>`).join('');
  };
  const loadOptions = async () => {
    const college = level() === 'college';
    q('#cs-state-field').hidden = college;
    q('#cs-school-label').textContent = college ? 'College or university' : 'School name';
    options = [];
    try {
      if (college) options = (await loadJson('data/universities.json'))[me.country || 'US'] || [];
      else if (q('#cs-state').value) options = await loadJson(`data/schools/${q('#cs-state').value}.json`);
    } catch (e) { err('Couldn’t load the school list. Check your internet connection.'); }
    q('#cs-list').innerHTML = options.slice(0, 5000).map((n) => `<option value="${esc(n)}">`).join('');
  };
  q('#cs-level').addEventListener('change', () => { fillGrades(); loadOptions(); });
  q('#cs-state').addEventListener('change', loadOptions);
  q('#cs-school').addEventListener('input', () => { kept = ''; q('#cs-fix').hidden = true; err(''); });
  q('[data-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { dlg.remove(); if (returnFocus) returnFocus.focus(); });
  dlg.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-opt]');
    if (opt) { q('#cs-school').value = opt.dataset.opt; kept = ''; q('#cs-fix').hidden = true; }
    if (e.target.closest('[data-keep]')) { kept = q('#cs-school').value.trim(); q('#cs-fix').hidden = true; }
  });

  // Same school-name rules as sign-up (js/school-match.js)
  const schoolValue = () => {
    const typed = q('#cs-school').value.trim();
    const college = level() === 'college';
    if (typed.length < 2) return { error: 'Type your school’s name.' };
    if (!college && !q('#cs-state').value) return { error: 'Choose your state first.' };
    if (options.includes(typed)) return { value: typed, fromList: true };
    const res = matchSchool(typed, options, college ? '' : q('#cs-state').value);
    if (res.kind === 'exact') return { value: res.value, fromList: true };
    if (college) return { error: 'Pick your college from the list.' };
    if (res.kind === 'suggest' && kept !== typed) {
      q('#cs-fix').innerHTML = `Did you mean ${res.options.map((o) => `<button type="button" class="topic-fix-opt" data-silent data-opt="${esc(o)}">${esc(o)}</button>`).join(' or ')}? <button type="button" class="topic-fix-keep" data-silent data-keep>Keep “${esc(typed)}”</button>`;
      q('#cs-fix').hidden = false;
      return { error: 'Pick a school above, or keep what you typed.' };
    }
    return { value: res.value, fromList: false };
  };

  q('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    err('');
    const sc = schoolValue();
    if (sc.error) { err(sc.error); return; }
    if (sc.value === me.school && level() === me.levelKey) { err('That’s already your school and level. To change only your grade, use Grade above.'); return; }
    const btn = q('#cs-save');
    btn.disabled = true;
    btn.textContent = 'Changing…';
    try {
      const mine = await loadMine(me.uid);
      const hadPhoto = (await getDoc(doc(db, 'profilePhotos', me.uid)).catch(() => null))?.exists();
      // The change itself first (if the rules say no, nothing else has happened yet)...
      await updateDoc(doc(db, 'users', me.uid), {
        level: level(), grade: q('#cs-grade').value, school: sc.value, schoolFromList: sc.fromList, schoolChangedAt: serverTimestamp()
      });
      // ...then remove the posts that belonged to the old school
      await deleteMyRequests(me.uid, me.school);
      const next = { ...me, levelKey: level(), grade: q('#cs-grade').value, school: sc.value };
      if (mine.exists) await saveProfile(next, mine);
      if (hadPhoto) await savePhotoVis(next, mine.photoVis);
      try { Object.keys(sessionStorage).filter((k) => k.startsWith('studyswap-cache:')).forEach((k) => sessionStorage.removeItem(k)); } catch (e2) { /* blocked */ }
      dlg.close();
      (window.StudySwapToast || (() => {}))(`You’re now at ${sc.value}. Reloading…`, 'success');
      setTimeout(() => location.reload(), 1200);
    } catch (e2) {
      console.error(e2);
      btn.disabled = false;
      btn.textContent = 'Change';
      err(e2.code === 'permission-denied'
        ? 'That change isn’t allowed. You can only move up one level, your age has to fit the level, and you can change once every 90 days.'
        : 'Couldn’t change it. Check your internet connection and try again.');
    }
  });

  fillGrades();
  loadOptions();
  dlg.showModal();
}

function start(me) {
  const btn = $('change-school');
  if (btn) btn.addEventListener('click', () => open(me, btn));
}
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
