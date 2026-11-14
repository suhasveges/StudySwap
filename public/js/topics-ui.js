// "Adjust your topics" pop-up on Home: what you can help with + what you need help with.
// Saves to your profile (profiles/{uid} + profileWants/{uid}) using the same
// saveProfile as Settings, so everything else on your profile stays as it is.
import { saveProfile } from './profile-data.js';
import { TOPIC_LEVELS, paired, topicsOf, levelsOf, defaultLevel, levelOk } from './requests.js';
import { attachTopicInput } from './topic-input.js';
import { tidy } from './topic-check.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const MAX = 8;
// <option>s for a level dropdown. 'any' is only offered for old topics that don't have one yet.
const levelOptions = (sel) => (levelOk(sel) ? '' : '<option value="any" selected>Pick a level</option>')
  + TOPIC_LEVELS.map(([k, label]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${label}</option>`).join('');
const xIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

// One side of the pop-up (the two sides sit next to each other, or stack on phones)
function editor(key, title, hint, placeholder, want, lvl) {
  return `
    <section class="topics-sec chip-editor${want ? ' chip-editor--want' : ''}" data-key="${key}">
      <div class="topics-head">
        <h3 class="topics-title" id="tp-${key}-title">${title}</h3>
        <span class="topics-count" data-count></span>
      </div>
      <p class="topics-hint" id="tp-${key}-hint">${hint}</p>
      <ul class="chips" aria-labelledby="tp-${key}-title"></ul>
      <div class="chip-add">
        <label class="sr-only" for="tp-${key}-add">Add a topic: ${title}</label>
        <input class="input" id="tp-${key}-add" maxlength="40" placeholder="${placeholder}" autocomplete="off" aria-describedby="tp-${key}-hint tp-${key}-err">
        <label class="sr-only" for="tp-${key}-lv">Level</label>
        <select class="select select--lv" id="tp-${key}-lv" data-lv>${levelOptions(lvl)}</select>
        <button class="btn btn--secondary btn--sm" type="button" data-silent data-add>Add</button>
      </div>
      <p class="field-error" id="tp-${key}-err" role="alert"></p>
    </section>`;
}

// me = auth-guard info, profile = loadMine() result. onSaved(newProfile) runs after saving.
export function openTopics(me, profile, onSaved, returnFocus) {
  // Older topics were saved as typed ("ap bio"): show them with tidy capitals ("AP Bio")
  const tidyAll = (list) => list.map((x) => ({ ...x, t: tidy(x.t) || x.t }));
  const lists = { skills: tidyAll(paired(profile.skills, profile.skillLevels)), wants: tidyAll(paired(profile.wants, profile.wantLevels)) };
  const lvl = defaultLevel(me.levelKey);
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog dialog--topics';
  dlg.setAttribute('aria-labelledby', 'tp-title');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="tp-title">Your topics</h2>
      <p class="topics-lead">Add both sides. You’re matched when you can help each other.</p>
      <div class="topics-grid">
        ${editor('skills', 'I can help with', 'Classmates see these. Level = the highest you can teach.', 'Like Factoring', false, lvl)}
        ${editor('wants', 'I need help with', 'Level = the level you’re at. Who sees these: <a class="text-link" href="settings.html#privacy">Privacy</a>.', 'Like Genetics', true, lvl)}
      </div>
      <p class="field-error" id="tp-err" role="alert"></p>
      <div class="dialog-actions">
        <button class="btn btn--ghost" type="button" data-silent data-cancel>Cancel</button>
        <button class="btn btn--primary btn--sm" type="submit" data-silent>Save topics</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);

  dlg.querySelectorAll('.topics-sec').forEach((sec) => {
    const key = sec.dataset.key;
    const list = sec.querySelector('.chips');
    const input = sec.querySelector('input');
    const lvSel = sec.querySelector('[data-lv]');
    const err = sec.querySelector('.field-error');
    const cls = key === 'wants' ? 'chip chip--want' : 'chip';
    const render = () => {
      list.innerHTML = lists[key].length ? lists[key].map(({ t, lv }, i) => `<li><span class="${cls} chip--edit">${esc(t)}<select class="chip-lvsel" data-i="${i}" aria-label="Level for ${esc(t)}">${levelOptions(lv)}</select><button class="chip-x" type="button" data-silent data-i="${i}" aria-label="Remove ${esc(t)}">${xIcon}</button></span></li>`).join('')
        : '<li class="empty-note">No topics yet.</li>';
      sec.querySelector('[data-count]').textContent = `${lists[key].length} / ${MAX}`;
    };
    // Checks spelling, nicknames, junk and repeats before adding (topic-input.js)
    const box = attachTopicInput({
      input, errEl: err,
      kind: key === 'wants' ? 'need' : 'can',
      getExisting: () => lists[key].map((x) => x.t),
      onAdd: (t) => {
        if (lists[key].length >= MAX) return `You can list up to ${MAX} topics. Remove one first.`;
        lists[key].push({ t, lv: lvSel.value });
        render();
        return '';
      },
    });
    sec.querySelector('[data-add]').addEventListener('click', box.add);
    list.addEventListener('change', (e) => {
      const sel = e.target.closest('.chip-lvsel');
      if (sel) lists[key][Number(sel.dataset.i)].lv = sel.value;
    });
    list.addEventListener('click', (e) => {
      const x = e.target.closest('.chip-x');
      if (!x) return;
      const i = Number(x.dataset.i);
      lists[key].splice(i, 1);
      render();
      const next = list.querySelectorAll('.chip-x')[Math.min(i, lists[key].length - 1)];
      (next || input).focus();
    });
    render();
  });

  dlg.querySelector('[data-cancel]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { dlg.remove(); if (returnFocus) returnFocus.focus(); });
  const form = dlg.querySelector('form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // Typed a topic but didn't press Add: count it
    dlg.querySelectorAll('.topics-sec').forEach((sec) => { if (sec.querySelector('input').value.trim()) sec.querySelector('[data-add]').click(); });
    // Still text in a box = it wasn't added (a typo question or an error is showing)
    const stuck = [...dlg.querySelectorAll('.topics-sec input')].find((x) => x.value.trim());
    if (stuck) { if (!stuck.closest('.topics-sec').querySelector('.topic-fix--ask')) stuck.focus(); return; }
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const next = { ...profile, skills: topicsOf(lists.skills), skillLevels: levelsOf(lists.skills),
        wants: topicsOf(lists.wants), wantLevels: levelsOf(lists.wants) };
      await saveProfile(me, next);
      dlg.close();
      toast('Topics saved. Your mutual swaps are updated.', 'success');
      onSaved(next);
    } catch (err) {
      console.error(err);
      dlg.querySelector('#tp-err').textContent = 'Couldn’t save your topics. Check your internet connection and try again.';
      btn.disabled = false;
      btn.textContent = 'Save topics';
    }
  });
  dlg.showModal();
  dlg.querySelector('#tp-skills-add').focus();
}
