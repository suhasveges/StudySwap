// Shows the signed-in person's real profile on the Profile page and the Home
// profile card (headline, bio, courses, topics). Edit them in Settings > Profile.
import { loadMine } from './profile-data.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const editLink = (what) => `<span class="empty-note">No ${what} yet. <a class="text-link" href="${what === 'courses' ? 'settings.html#profile' : 'index.html#topics'}">Add some</a></span>`;
const chips = (list, cls, what) => list.length ? list.map((t) => `<span class="${cls}">${esc(t)}</span>`).join('') : editLink(what);

function render(d) {
  // Profile page
  if ($('my-courses')) {
    $('my-courses').innerHTML = chips(d.courses, 'chip', 'courses');
    $('my-wants').innerHTML = chips(d.wants, 'chip chip--want', 'topics');
    if (d.headline) { $('my-headline').textContent = d.headline; $('my-headline').hidden = false; }
    if (d.bio) { $('my-bio').textContent = d.bio; $('my-bio').hidden = false; }
    $('my-skills').innerHTML = d.skills.length ? d.skills.map((t) => `
      <div class="flip" tabindex="0" aria-label="${esc(t)}. Classmates at your school can find you for this.">
        <div class="flip-inner">
          <div class="flip-face flip-front">
            <span class="flip-topic">${esc(t)}</span>
            <span class="flip-course">You can help</span>
            <svg class="flip-corner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/></svg>
          </div>
          <div class="flip-face flip-back"><strong>${d.suggest ? 'Visible' : 'Hidden'}</strong><span>${d.suggest ? 'in mutual swap suggestions' : 'You turned off swap suggestions'}</span></div>
        </div>
      </div>`).join('') : editLink('topics');
    $('my-skills-hint').hidden = !d.skills.length;
    $('my-privacy').textContent = (d.profileVis === 'connections'
      ? 'Classmates who aren’t connected with you see only your name and the topics you can help with.'
      : 'Students at your school can see your profile.') + ' Your email and school account always stay private.';
  }
  // Home profile card
  if ($('pc-courses')) {
    $('pc-courses').innerHTML = d.courses.slice(0, 4).map((t) => `<span class="chip">${esc(t)}</span>`).join('');
    $('pc-courses-count').textContent = d.courses.length;
    $('pc-skills-count').textContent = d.skills.length;
  }
}

async function start(me) {
  try {
    render(await loadMine(me.uid));
  } catch (err) {
    console.error('Could not load your profile', err);
    if ($('my-courses')) ['my-courses', 'my-wants', 'my-skills'].forEach((id) => { $(id).innerHTML = '<span class="empty-note">Couldn’t load this. Check your connection and reload.</span>'; });
  }
}

if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
