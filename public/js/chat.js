// Chat: conversations with accepted connections, live messages, Report and Block.
import { watchConnections, watchMessages, sendMessage, loadBlocks, otherOf } from './social.js';
import { openReport, confirmBlock } from './safety-ui.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const name = (c) => c.firstName + (c.lastInitial ? ' ' + c.lastInitial + '.' : '');
const initials = (c) => ((c.firstName || '?').charAt(0) + (c.lastInitial || '')).toUpperCase();
const ms = (ts) => (ts && ts.toMillis ? ts.toMillis() : Date.now());

let me = null, convos = [], hidden = new Set(), currentId = new URLSearchParams(location.search).get('c'), stopMessages = null, sending = false;
const msgBox = $('messages'), input = $('message'), sendBtn = $('send-btn');

const cardFor = (c) => { const uid = otherOf(c, me.uid); return { uid, ...(c.cards && c.cards[uid]) }; };

function renderList() {
  const box = $('convo-list');
  box.innerHTML = convos.length ? convos.map((c) => {
    const p = cardFor(c);
    return `<a class="convo" href="chat.html?c=${encodeURIComponent(c.id)}" data-convo="${esc(c.id)}"${c.id === currentId ? ' aria-current="true"' : ''}>
      <span class="avatar avatar--sm av-${esc(p.avatarColor || 'blue')}" aria-hidden="true">${esc(initials(p))}</span>
      <span class="convo-body">
        <span class="convo-top"><span class="convo-name">${esc(name(p))}</span></span>
        <span class="convo-last">${esc(c.topic ? 'About ' + c.topic : 'Study partner')}</span>
      </span>
    </a>`;
  }).join('') : '<p class="empty-note">No conversations yet. When someone accepts your request, they show up here.</p>';
}

const timeFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
function dayLabel(t) {
  const d = new Date(t), today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return dayFmt.format(d);
}

function renderMessages(list, other) {
  const atBottom = msgBox.scrollHeight - msgBox.scrollTop - msgBox.clientHeight < 80;
  let html = '', lastDay = '';
  if (!list.length) html = `<p class="empty-note chat-empty">You’re connected with ${esc(name(other))}. Say hi and share what you’re working on.</p>`;
  list.forEach((m, i) => {
    const t = ms(m.sentAt);
    const day = dayLabel(t);
    if (day !== lastDay) { html += `<p class="day">${day}</p>`; lastDay = day; }
    const mine = m.from === me.uid;
    html += `<p class="msg ${mine ? 'msg--me' : 'msg--them'}">${esc(m.text)}</p>`;
    const next = list[i + 1];
    if (!next || next.from !== m.from || ms(next.sentAt) - t > 5 * 60000) {
      html += `<p class="msg-time${mine ? ' msg-time--me' : ''}">${mine ? 'You, ' : ''}${timeFmt.format(new Date(t))}</p>`;
    }
  });
  msgBox.innerHTML = html;
  if (atBottom || msgBox.dataset.first !== 'done') { msgBox.scrollTop = msgBox.scrollHeight; msgBox.dataset.first = 'done'; }
}

function openConvo(id) {
  const c = convos.find((x) => x.id === id);
  if (stopMessages) { stopMessages(); stopMessages = null; }
  msgBox.dataset.first = '';
  if (!c) {
    currentId = null;
    $('thread-title').textContent = convos.length ? 'Pick a conversation' : 'No conversations yet';
    $('thread-sub').textContent = '';
    $('thread-avatar').hidden = true;
    $('thread-actions').hidden = true;
    input.disabled = true; sendBtn.disabled = true;
    msgBox.innerHTML = `<p class="empty-note chat-empty">${convos.length ? 'Pick a conversation on the left.' : 'When a classmate accepts your request (or you accept theirs), your chat appears here. Find study partners in Connections > Recommended.'}</p>`;
    return;
  }
  currentId = id;
  const p = cardFor(c);
  history.replaceState(null, '', 'chat.html?c=' + encodeURIComponent(id));
  $('thread-title').innerHTML = `<a class="person-link" href="profile.html?u=${encodeURIComponent(p.uid)}">${esc(name(p))}</a>`;
  $('thread-profile').href = 'profile.html?u=' + encodeURIComponent(p.uid);
  $('thread-sub').textContent = c.topic ? 'Studying ' + c.topic : 'Study partner';
  $('thread-avatar').hidden = false;
  $('thread-avatar').className = 'avatar av-' + (p.avatarColor || 'blue');
  $('thread-avatar').textContent = initials(p);
  $('thread-actions').hidden = false;
  $('message-label').textContent = 'Message ' + name(p);
  input.disabled = false;
  sendBtn.disabled = false;
  msgBox.innerHTML = '<p class="empty-note chat-empty">Loading messages…</p>';
  stopMessages = watchMessages(id, c.createdAt, (list) => renderMessages(list, p), (err) => {
    console.error(err);
    msgBox.innerHTML = '<p class="empty-note chat-empty">Couldn’t load messages. Check your connection and reload.</p>';
  });
  renderList();
}

$('convo-list').addEventListener('click', (e) => {
  const a = e.target.closest('[data-convo]');
  if (!a) return;
  e.preventDefault();
  openConvo(a.dataset.convo);
  input.focus();
});

$('composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || !currentId || sending) return;
  sending = true;
  sendBtn.disabled = true;
  try {
    await sendMessage(currentId, me.uid, text);
    input.value = '';
    msgBox.scrollTop = msgBox.scrollHeight;
  } catch (err) {
    console.error(err);
    toast('Couldn’t send. Check your internet connection, or this chat may have ended.', 'error');
  } finally {
    sending = false;
    sendBtn.disabled = !currentId;
    input.focus();
  }
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('composer').requestSubmit(); }
});

$('thread-report').addEventListener('click', (e) => {
  const c = convos.find((x) => x.id === currentId);
  if (!c) return;
  const p = cardFor(c);
  openReport(me, { uid: p.uid, type: 'user', id: c.id, card: p }, name(p), e.currentTarget);
});
$('thread-block').addEventListener('click', async (e) => {
  const c = convos.find((x) => x.id === currentId);
  if (!c) return;
  const p = cardFor(c);
  await confirmBlock(me, p, name(p), e.currentTarget);
});
document.addEventListener('studyswap:blocked', (e) => { hidden.add(e.detail.uid); applyList(lastList); });

let lastList = [];
function applyList(list) {
  lastList = list;
  convos = list.filter((c) => c.status === 'accepted' && !hidden.has(otherOf(c, me.uid)))
    .sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt));
  renderList();
  if (!convos.some((c) => c.id === currentId)) openConvo(convos.length ? convos[0].id : null);
  else if (!stopMessages) openConvo(currentId);
}

async function start(detail) {
  me = detail;
  try { hidden = (await loadBlocks(me.uid)).hidden; } catch (err) { console.error(err); }
  watchConnections(me.uid, applyList, (err) => {
    console.error(err);
    $('convo-list').innerHTML = '<p class="empty-note">Couldn’t load conversations. Check your connection and reload.</p>';
  });
}
if (window.StudySwapMe) start(window.StudySwapMe);
else document.addEventListener('studyswap:me', (e) => start(e.detail), { once: true });
