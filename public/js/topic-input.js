// Makes an "Add a topic" box smarter. Used by "Adjust your topics" (topics-ui.js)
// and "I can help with" on Post a swap (ask.js).
//   - While typing: a dropdown of matching courses/topics (arrow keys + Enter, or click)
//   - On Add: fixes capitals and nicknames ("bio" -> "Biology"), asks "Did you mean French?"
//     for typos, and blocks junk, rude words, contact info and repeats (see topic-check.js)
//   - After adding: suggests related topics so people don't forget them
//     ("Quadratics" -> Factoring, Graphing...). Tap to add, or "No thanks" (see related.js)
import { checkTopic, suggestTopics } from './topic-check.js';
import { suggestionsFor } from './related.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let uid = 0;

// input: the text box. errEl: where error messages go.
// getExisting(): topics already on the list. onAdd(topic): adds it; return a message to refuse (e.g. list full).
// kind: 'can' (topics I can help with) or 'need' (topics I want help with); changes the suggestion wording.
export function attachTopicInput({ input, errEl, getExisting, onAdd, kind = 'can' }) {
  const id = `topic-ac-${++uid}`;
  const row = input.parentElement;
  row.classList.add('topic-ac-row');

  // ---- dropdown while typing ----
  const listbox = document.createElement('ul');
  listbox.className = 'topic-ac';
  listbox.id = id;
  listbox.setAttribute('role', 'listbox');
  listbox.hidden = true;
  row.appendChild(listbox);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', id);
  input.setAttribute('aria-expanded', 'false');
  let items = [], active = -1;

  // ---- "Did you mean ...?" / "Saved as ..." line under the box ----
  const fix = document.createElement('div');
  fix.className = 'topic-fix';
  fix.setAttribute('role', 'status');
  fix.hidden = true;
  errEl.before(fix);

  // ---- related-topic suggestions after adding ----
  const sug = document.createElement('div');
  sug.className = 'topic-sug';
  sug.setAttribute('role', 'group');
  sug.hidden = true;
  errEl.before(sug);
  const hideSug = () => { sug.hidden = true; sug.innerHTML = ''; };
  function showSug(added) {
    const s = suggestionsFor(added, getExisting());
    if (!s) { hideSug(); return; }
    const title = kind === 'need'
      ? (s.kind === 'parts' ? `Need help with one part of ${s.about}?` : `Also part of ${s.about}. Need any of these?`)
      : (s.kind === 'parts' ? `You might also know (part of ${s.about}):` : `Also part of ${s.about}. Know any of these?`);
    sug.setAttribute('aria-label', title);
    sug.innerHTML = `<p class="topic-sug-title">${esc(title)}</p>
      <div class="topic-sug-chips">${s.items.map((t) => `<button type="button" class="topic-sug-chip" data-silent data-sug="${esc(t)}" aria-label="Add ${esc(t)}">+ ${esc(t)}</button>`).join('')}
        <button type="button" class="topic-sug-no" data-silent data-sug-no>No thanks</button></div>`;
    sug.hidden = false;
  }
  sug.addEventListener('click', (e) => {
    if (e.target.closest('[data-sug-no]')) { hideSug(); input.focus(); return; }
    const chip = e.target.closest('[data-sug]');
    if (!chip) return;
    const t = chip.dataset.sug;
    const refused = onAdd(t);
    if (refused) { setErr(refused); return; }
    setErr('');
    clearFix();
    fix.textContent = `Added “${t}”.`;
    fix.hidden = false;
    const chips = [...sug.querySelectorAll('[data-sug]')];
    const next = chips[chips.indexOf(chip) + 1] || chips[chips.indexOf(chip) - 1];
    chip.remove();
    if (next) next.focus(); else { hideSug(); input.focus(); }
  });
  sug.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hideSug(); input.focus(); }
  });

  const setErr = (msg) => {
    errEl.textContent = msg;
    if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  };
  const clearFix = () => { fix.hidden = true; fix.innerHTML = ''; fix.classList.remove('topic-fix--ask'); };

  function closeList() {
    listbox.hidden = true;
    items = []; active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function paintActive() {
    listbox.querySelectorAll('[role=option]').forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', `${id}-${active}`);
      listbox.children[active].scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function openList() {
    const typed = input.value.trim();
    const have = getExisting().map((t) => t.toLowerCase());
    items = suggestTopics(typed).filter((t) => !have.includes(t.toLowerCase()));
    // nothing to suggest, or it's already typed exactly: hide
    if (!items.length || (items.length === 1 && items[0].toLowerCase() === typed.toLowerCase())) { closeList(); return; }
    active = -1;
    listbox.innerHTML = items.map((t, i) => `<li role="option" id="${id}-${i}" aria-selected="false" data-i="${i}">${esc(t)}</li>`).join('');
    // line it up under the text box
    listbox.style.top = `${input.offsetTop + input.offsetHeight + 4}px`;
    listbox.style.left = `${input.offsetLeft}px`;
    listbox.style.width = `${input.offsetWidth}px`;
    listbox.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  // Try to add what's typed. keep = they chose their own spelling after "Did you mean".
  function add(keep = false) {
    closeList();
    const typed = input.value;
    if (!typed.trim()) { input.focus(); return; }
    const res = checkTopic(typed, getExisting(), { keep });
    clearFix();
    if (res.kind === 'error') { setErr(res.message); input.focus(); return; }
    setErr('');
    if (res.kind === 'suggest') {
      fix.classList.add('topic-fix--ask');
      fix.innerHTML = `<span>Did you mean</span> ${res.options.map((o, i) => `${i ? '<span>or</span> ' : ''}<button type="button" class="topic-fix-opt" data-silent data-opt="${esc(o)}">${esc(o)}</button>`).join(' ')}<span>?</span>
        <button type="button" class="topic-fix-keep" data-silent data-keep>Keep “${esc(res.value)}”</button>`;
      fix.hidden = false;
      fix.querySelector('.topic-fix-opt').focus();
      return;
    }
    const refused = onAdd(res.value);
    if (refused) { setErr(refused); return; }
    input.value = '';
    if (res.note || res.value !== typed.trim()) {
      fix.textContent = res.note || `Saved as “${res.value}”.`;
      fix.hidden = false;
    }
    showSug(res.value);
    if (!input.disabled) input.focus();
  }

  fix.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-opt]');
    if (opt) { input.value = opt.dataset.opt; add(); return; }
    if (e.target.closest('[data-keep]')) add(true);
  });
  // Esc on the "Did you mean" buttons: back to typing
  fix.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); clearFix(); input.focus(); }
  });

  input.addEventListener('input', () => { setErr(''); clearFix(); openList(); });
  input.addEventListener('keydown', (e) => {
    const open = !listbox.hidden;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) openList();
      if (items.length) { active = (active + 1) % items.length; paintActive(); }
    } else if (e.key === 'ArrowUp' && open) {
      e.preventDefault();
      active = active <= 0 ? items.length - 1 : active - 1;
      paintActive();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && active >= 0) input.value = items[active];
      add();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault(); e.stopPropagation();   // close the dropdown, not the whole pop-up
      closeList();
    } else if (e.key === 'Tab') closeList();
  });
  // mousedown (not click) so the box doesn't lose focus first
  listbox.addEventListener('mousedown', (e) => {
    const li = e.target.closest('[role=option]');
    if (!li) return;
    e.preventDefault();
    input.value = items[Number(li.dataset.i)];
    add();
  });
  input.addEventListener('blur', () => setTimeout(closeList, 120));

  return { add: () => add(), pending: () => !fix.hidden && fix.classList.contains('topic-fix--ask') };
}
