// Settings > Privacy > Blocked people, with real data. (Connections has its own page: js/connections.js)
import { loadBlocks, unblockUser } from './social.js';

const S = window.StudySwapSettings;
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const name = (c) => c.firstName + (c.lastInitial ? ' ' + c.lastInitial + '.' : '');
const initials = (c) => ((c.firstName || '?').charAt(0) + (c.lastInitial || '')).toUpperCase();
let me = null;

async function renderBlocked() {
  const box = $('blocked-list');
  try {
    const { iBlocked } = await loadBlocks(me.uid);
    box.innerHTML = iBlocked.length ? iBlocked.map((b) => `
      <li class="person-row">
        <span class="conn-avatar conn-avatar--sm av-${esc(b.card.avatarColor || 'blue')}" aria-hidden="true">${esc(initials(b.card))}</span>
        <span class="grow"><span class="person-name">${esc(name(b.card))}</span></span>
        <button class="btn btn--ghost" type="button" data-silent data-unblock="${esc(b.blocked)}" data-name="${esc(name(b.card))}">Unblock</button>
      </li>`).join('') : '<li class="empty-note">You haven’t blocked anyone. You can block someone from their profile, a chat, or Connections.</li>';
  } catch (err) {
    console.error(err);
    box.innerHTML = '<li class="empty-note">Couldn’t load this. Check your connection and reload.</li>';
  }
}

// Unblock
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-unblock]');
  if (!btn || !me || btn.disabled) return;
  const who = btn.dataset.name;
  if (!(await S.ask({ title: `Unblock ${who}?`, body: `${who} will be able to see your swap posts and ask to connect again.`, yes: 'Unblock' }))) return;
  try { await unblockUser(me, btn.dataset.unblock); S.toast(`${who} is unblocked.`, 'success'); await renderBlocked(); }
  catch (err) { console.error(err); S.toast('Couldn’t unblock. Check your internet connection and try again.', 'error'); }
});
document.addEventListener('studyswap:blocked', () => { renderBlocked(); });

function start(detail) {
  if (me) return;
  me = detail;
  renderBlocked();
}
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
