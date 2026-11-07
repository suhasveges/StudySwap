// Settings > Connections and Settings > Privacy > Blocked people, with real data.
import { watchConnections, answerConnection, removeConnection, loadBlocks, unblockUser, otherOf } from './social.js';
import { openReport, confirmBlock } from './safety-ui.js';

const S = window.StudySwapSettings;
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const name = (c) => c.firstName + (c.lastInitial ? ' ' + c.lastInitial + '.' : '');
const initials = (c) => ((c.firstName || '?').charAt(0) + (c.lastInitial || '')).toUpperCase();
const COVERS = ['graph', 'notebook', 'plain'];
let me = null;
let conns = [];
let hidden = new Set();

function cardFor(c) {
  const uid = otherOf(c, me.uid);
  return { uid, ...(c.cards && c.cards[uid]) };
}

function render() {
  const visible = conns.filter((c) => !hidden.has(otherOf(c, me.uid)));
  const connected = visible.filter((c) => c.status === 'accepted');
  const incoming = visible.filter((c) => c.status === 'pending' && c.addressee === me.uid);
  const sent = visible.filter((c) => c.status === 'pending' && c.requester === me.uid);

  $('conn-connected').innerHTML = connected.map((c, i) => {
    const p = cardFor(c);
    return `<li class="conn-card" data-search="${esc((name(p) + ' ' + (c.topic || '')).toLowerCase())}">
      <div class="conn-cover" data-cover="${COVERS[i % 3]}"></div>
      <span class="conn-avatar av-${esc(p.avatarColor || 'blue')}" aria-hidden="true">${esc(initials(p))}</span>
      <p class="conn-name">${esc(name(p))}</p>
      ${c.topic ? `<p class="conn-why">Connected about <strong>${esc(c.topic)}</strong></p>` : '<p class="conn-why">Study partner</p>'}
      <div class="conn-actions">
        <a class="btn btn--secondary btn--sm" href="chat.html?c=${encodeURIComponent(c.id)}">Message</a>
        <div class="menu-wrap">
          <button class="icon-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="More options for ${esc(name(p))}" data-cmenu><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>
          <div class="menu" role="menu" aria-label="Options for ${esc(name(p))}" hidden>
            <button class="menu-item" role="menuitem" type="button" data-do="remove" data-id="${esc(c.id)}">Remove connection</button>
            <button class="menu-item" role="menuitem" type="button" data-do="block" data-id="${esc(c.id)}">Block</button>
            <button class="menu-item menu-item--danger" role="menuitem" type="button" data-do="report" data-id="${esc(c.id)}">Report</button>
          </div>
        </div>
      </div>
    </li>`;
  }).join('');

  $('conn-requests').innerHTML = incoming.map((c) => {
    const p = cardFor(c);
    return `<li class="req-row" data-search="${esc((name(p) + ' ' + (c.topic || '')).toLowerCase())}">
      <span class="ring-av"><span class="conn-avatar conn-avatar--sm av-${esc(p.avatarColor || 'blue')}" aria-hidden="true">${esc(initials(p))}</span></span>
      <div class="req-row-text">
        <p><strong>${esc(name(p))}</strong> wants to study together</p>
        ${c.topic ? `<p class="person-sub">About ${esc(c.topic)}</p>` : ''}
      </div>
      <div class="row row--tight">
        <button class="btn btn--primary btn--sm" type="button" data-silent data-do="accept" data-id="${esc(c.id)}">Accept</button>
        <button class="btn btn--ghost" type="button" data-silent data-do="decline" data-id="${esc(c.id)}">Decline</button>
      </div>
    </li>`;
  }).join('');

  $('conn-sent').innerHTML = sent.map((c) => {
    const p = cardFor(c);
    return `<li class="req-row" data-search="${esc((name(p) + ' ' + (c.topic || '')).toLowerCase())}">
      <span class="conn-avatar conn-avatar--sm av-${esc(p.avatarColor || 'blue')}" aria-hidden="true">${esc(initials(p))}</span>
      <div class="req-row-text">
        <p>You asked <strong>${esc(name(p))}</strong> to study together</p>
        ${c.topic ? `<p class="person-sub">About ${esc(c.topic)}</p>` : ''}
      </div>
      <button class="btn btn--ghost" type="button" data-silent data-do="cancel" data-id="${esc(c.id)}">Cancel request</button>
    </li>`;
  }).join('');

  $('count-connected').textContent = connected.length;
  $('count-requests').textContent = incoming.length;
  $('count-sent').textContent = sent.length;
  $('nav-conn-count').hidden = !incoming.length;
  $('nav-conn-count').textContent = incoming.length;
  $('nav-conn-count').setAttribute('aria-label', incoming.length + (incoming.length === 1 ? ' new request' : ' new requests'));
  S.filterConn();
}

async function renderBlocked() {
  const box = $('blocked-list');
  try {
    const { iBlocked, hidden: h } = await loadBlocks(me.uid);
    hidden = h;
    box.innerHTML = iBlocked.length ? iBlocked.map((b) => `
      <li class="person-row">
        <span class="conn-avatar conn-avatar--sm av-${esc(b.card.avatarColor || 'blue')}" aria-hidden="true">${esc(initials(b.card))}</span>
        <span class="grow"><span class="person-name">${esc(name(b.card))}</span></span>
        <button class="btn btn--ghost" type="button" data-silent data-unblock="${esc(b.blocked)}" data-name="${esc(name(b.card))}">Unblock</button>
      </li>`).join('') : '<li class="empty-note">You haven’t blocked anyone. You can block someone from a request, a chat, or Connections.</li>';
  } catch (err) {
    console.error(err);
    box.innerHTML = '<li class="empty-note">Couldn’t load this. Check your connection and reload.</li>';
  }
  render();
}

// "⋯" menus on these cards
function closeMenus() {
  document.querySelectorAll('[data-cmenu][aria-expanded="true"]').forEach((b) => { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; });
}
document.addEventListener('click', (e) => {
  const toggle = e.target.closest('[data-cmenu]');
  if (toggle) {
    const menu = toggle.nextElementSibling;
    const open = menu.hidden;
    closeMenus();
    if (open) { menu.hidden = false; toggle.setAttribute('aria-expanded', 'true'); menu.querySelector('[role=menuitem]').focus(); }
    return;
  }
  if (!e.target.closest('.menu-wrap')) closeMenus();
});
document.addEventListener('keydown', (e) => {
  const menu = e.target.closest && e.target.closest('.menu');
  if (!menu || !menu.previousElementSibling || !menu.previousElementSibling.hasAttribute('data-cmenu')) return;
  const items = [...menu.querySelectorAll('[role=menuitem]')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const t = menu.previousElementSibling; closeMenus(); t.focus(); }
  else if (e.key === 'Tab') closeMenus();
}, true);

// Actions
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-do], [data-unblock]');
  if (!btn || !me || btn.disabled) return;
  if (btn.hasAttribute('data-unblock')) {
    const who = btn.dataset.name;
    if (!(await S.ask({ title: `Unblock ${who}?`, body: `${who} will be able to see your requests and ask to connect again.`, yes: 'Unblock' }))) return;
    try { await unblockUser(me, btn.dataset.unblock); S.toast(`${who} is unblocked.`, 'success'); await renderBlocked(); }
    catch (err) { console.error(err); S.toast('Couldn’t unblock. Check your internet connection and try again.', 'error'); }
    return;
  }
  const c = conns.find((x) => x.id === btn.dataset.id);
  if (!c) return;
  const p = cardFor(c);
  const who = name(p);
  const menuBtn = btn.closest('.menu-wrap') ? btn.closest('.menu-wrap').querySelector('[data-cmenu]') : null;
  closeMenus();
  try {
    if (btn.dataset.do === 'accept' || btn.dataset.do === 'decline') {
      btn.disabled = true;
      await answerConnection(c.id, btn.dataset.do === 'accept');
      S.toast(btn.dataset.do === 'accept' ? `You’re connected with ${who}. Say hi in Chat.` : 'Request declined. They aren’t told.', 'success');
    } else if (btn.dataset.do === 'cancel') {
      btn.disabled = true;
      await removeConnection(c.id);
      S.toast('Request canceled.', 'success');
    } else if (btn.dataset.do === 'remove') {
      if (!(await S.ask({ title: `Remove ${who}?`, body: `Your chat with ${who} ends. They aren’t told, and you can connect again later.`, yes: 'Remove', danger: true }))) { if (menuBtn) menuBtn.focus(); return; }
      await removeConnection(c.id);
      S.toast(`${who} was removed.`, 'success');
    } else if (btn.dataset.do === 'block') {
      if (await confirmBlock(me, p, who, menuBtn)) await renderBlocked();
    } else if (btn.dataset.do === 'report') {
      openReport(me, { uid: p.uid, type: 'user', id: p.uid, card: p }, who, menuBtn);
    }
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    S.toast('That didn’t work. Check your internet connection and try again.', 'error');
  }
});
document.addEventListener('studyswap:blocked', () => { renderBlocked(); });

function start(detail) {
  if (me) return;
  me = detail;
  renderBlocked();
  watchConnections(me.uid, (list) => { conns = list; render(); }, (err) => {
    console.error(err);
    $('conn-connected').innerHTML = '<li class="empty-note">Couldn’t load your connections. Check your connection and reload.</li>';
  });
}
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
