// Unread chats + waiting requests, on every signed-in page (started by js/auth-guard.js).
//   - The Connections menu badge = requests waiting for you + chats with a new message.
//   - The browser tab shows the number too: "(2) StudySwap".
//   - If you turned on pop-ups (Connections page), a small notification shows when a message
//     arrives while StudySwap is open in another tab or window.
// How it knows: every message also saves "newest message: time + who" on the connection
// (js/social.js sendMessage). This device remembers when you last read each chat (localStorage).
// So we only listen to your connections list, never to every chat (fewer database reads).
// Connections page uses the same live list (onConnections), so it isn't read twice.
import { watchConnections, loadBlocks, otherOf } from './social.js';

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
};
const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);
const baseTitle = document.title.replace(/^\(\d+\+?\) /, '');

let me = null, conns = null, hidden = new Set(), openChat = null;
const subs = new Set();
const seen = new Map();   // connection id -> newest message time we've already told you about

export const readAt = (id) => Number(store.get('studyswap-read:' + id) || 0);
export function markRead(id) {
  store.set('studyswap-read:' + id, String(Date.now()));
  paint();
}
// Which chat is open on this page right now (its messages count as read while you look)
export function setOpenChat(id) { openChat = id; if (id) markRead(id); }

export const isUnread = (c) => !!me && c.status === 'accepted' && c.lastFrom && c.lastFrom !== me.uid
  && ms(c.lastMsgAt) > readAt(c.id) && !hidden.has(otherOf(c, me.uid));

// Live list of my connections for other scripts. Calls back right away if it's already loaded.
export function onConnections(fn) {
  subs.add(fn);
  if (conns) fn(conns);
  return () => subs.delete(fn);
}

function paint() {
  if (!me || !conns) return;
  const requests = conns.filter((c) => c.status === 'pending' && c.addressee === me.uid && !hidden.has(c.requester)).length;
  const unread = conns.filter((c) => isUnread(c) && !(c.id === openChat && !document.hidden)).length;
  const n = requests + unread;
  document.querySelectorAll('[data-conn-badge]').forEach((b) => {
    b.hidden = !n;
    b.textContent = n > 9 ? '9+' : n;
    b.setAttribute('aria-label', [requests && `${requests} new request${requests > 1 ? 's' : ''}`, unread && `${unread} unread chat${unread > 1 ? 's' : ''}`].filter(Boolean).join(', '));
  });
  document.title = n ? `(${n > 9 ? '9+' : n}) ${baseTitle}` : baseTitle;
  window.StudySwapUnread = { requests, unread };   // for scripts that start later (js/home-extras.js)
  document.dispatchEvent(new CustomEvent('studyswap:unread', { detail: { requests, unread } }));
}

const nameOf = (c) => { const p = (c.cards && c.cards[otherOf(c, me.uid)]) || {}; return (p.firstName || 'Someone') + (p.lastInitial ? ' ' + p.lastInitial + '.' : ''); };
function notify(c) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (c.id === openChat && !document.hidden) return;   // you're looking at it
  try {
    // No message text in the pop-up: someone nearby could read it on your screen
    const n = new Notification(`New message from ${nameOf(c)}`, { body: 'Open StudySwap to read it.', tag: 'studyswap-' + c.id, icon: 'favicon.svg' });
    n.onclick = () => { window.focus(); location.href = 'connections.html?c=' + encodeURIComponent(c.id); n.close(); };
  } catch (e) { /* some phones only allow pop-ups from installed apps */ }
}

export async function initUnread(detail) {
  if (me) return;
  me = detail;
  try { hidden = (await loadBlocks(me.uid)).hidden; } catch (e) { /* nothing hidden */ }
  document.addEventListener('studyswap:blocked', (e) => { hidden.add(e.detail.uid); paint(); });
  watchConnections(me.uid, (list) => {
    const first = conns === null;
    conns = list;
    for (const c of list) {
      const t = ms(c.lastMsgAt);
      if (!first && t > (seen.get(c.id) || 0) && isUnread(c)) notify(c);
      seen.set(c.id, t);
    }
    if (openChat && !document.hidden) store.set('studyswap-read:' + openChat, String(Date.now()));
    paint();
    subs.forEach((fn) => { try { fn(list); } catch (err) { console.error(err); } });
  }, (err) => console.error('Couldn’t watch your connections', err));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && openChat) markRead(openChat); else paint(); });
  window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('studyswap-read:')) paint(); });   // read in another tab
}
