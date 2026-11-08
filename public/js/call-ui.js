// What you see during a call: a bar across the top of every signed-in page.
//   Ringing you:  "Maya R. is calling" + Decline / Accept (plays a ring, and the tab title blinks)
//   On a call:    timer, Mute, Share screen (computers only), Report, Hang up
//   Shared screen: a big viewer under the bar (Shrink / Full screen)
//   After a call: "How was the call?" 1 to 5 stars + optional comment (Skip is fine)
// The call itself is run by js/calls.js. js/auth-guard.js starts this on every signed-in page,
// so a call rings wherever you are in StudySwap (but only if StudySwap is open).
import {
  initCalls, startCall, acceptCall, declineCall, hangUp, setMuted, startShare, stopShare, sendFeedback,
  current, canCall, canShare, duration
} from './calls.js';
import { openReport } from './safety-ui.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);
const nameOf = (p) => (p && p.firstName ? p.firstName + (p.lastInitial ? ' ' + p.lastInitial + '.' : '') : 'A classmate');
const initialsOf = (p) => ((p && p.firstName ? p.firstName.charAt(0) : '?') + ((p && p.lastInitial) || '')).toUpperCase();
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
};

const svg = (d, extra = '') => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const PHONE_PATH = '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>';
export const ICON_PHONE = svg(PHONE_PATH);
const ICON_HANGUP = svg(`<g transform="rotate(135 12 12)">${PHONE_PATH}</g>`);
const ICON_MIC = svg('<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>');
const ICON_MIC_OFF = svg('<path d="M2 2l20 20M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.94-.6M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23M12 19v3"/>');
const ICON_SCREEN = svg('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>');
const ICON_FLAG = svg('<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>');
const ICON_FULL = svg('<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>');
const ICON_SHRINK = svg('<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>');
const ICON_GROW = svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>');

let me = null, el = null, tick = null, titleBlink = null, ringer = null;
const $ = (sel) => el.querySelector(sel);

// ---------- Setup (once per page) ----------
export function initCallUI(who) {
  if (me || !canCall()) return;
  me = who;
  el = document.createElement('section');
  el.className = 'call';
  el.id = 'ss-call';
  el.setAttribute('aria-label', 'Call');
  el.hidden = true;
  el.innerHTML = `
    <div class="call-bar">
      <span class="avatar call-av" aria-hidden="true"></span>
      <div class="call-who">
        <p class="call-name"></p>
        <p class="call-status"></p>
      </div>
      <div class="call-actions">
        <button class="call-btn" type="button" data-silent data-act="mute" aria-pressed="false">${ICON_MIC}<span>Mute</span></button>
        <button class="call-btn" type="button" data-silent data-act="share" aria-pressed="false"${canShare() ? '' : ' hidden'}>${ICON_SCREEN}<span>Share screen</span></button>
        <button class="call-btn" type="button" data-silent data-act="report">${ICON_FLAG}<span>Report</span></button>
        <button class="call-btn call-btn--end" type="button" data-silent data-act="decline">${ICON_HANGUP}<span>Decline</span></button>
        <button class="call-btn call-btn--ok" type="button" data-silent data-act="accept">${ICON_PHONE}<span>Accept</span></button>
        <button class="call-btn call-btn--end" type="button" data-silent data-act="hangup">${ICON_HANGUP}<span>Hang up</span></button>
      </div>
    </div>
    <div class="call-viewer" hidden>
      <video playsinline autoplay muted></video>
      <div class="call-viewer-bar">
        <p class="call-viewer-label"></p>
        <button class="call-vbtn" type="button" data-silent data-act="size"></button>
        <button class="call-vbtn" type="button" data-silent data-act="full">${ICON_FULL}<span>Full screen</span></button>
      </div>
    </div>
    <audio class="call-audio" autoplay></audio>
    <p class="sr-only call-live" aria-live="assertive"></p>`;
  document.body.appendChild(el);
  el.addEventListener('click', onClick);
  if (!document.fullscreenEnabled) $('[data-act="full"]').hidden = true;
  setViewerSize(store.get('studyswap-call-viewer') === 'small');

  initCalls(me, {
    onChange: render,
    onAudio: (stream) => { const a = $('.call-audio'); a.srcObject = stream; a.play().catch(() => {}); },
    onScreen: (stream) => { $('.call-viewer video').srcObject = stream; },
    onEnded
  });
}

// Called by the chat's phone button (js/connections.js). other = { uid, firstName, lastInitial, avatarColor }
export async function placeCall(connId, other) {
  if (!me) return;
  if (current()) { toast('You’re already on a call.', 'error'); return; }
  try {
    await startCall(connId, other);
  } catch (err) {
    if (err.code === 'mic') toast('StudySwap needs your microphone for calls. Allow it in your browser’s address bar, then try again.', 'error');
    else if (err.code !== 'busy') toast('Couldn’t start the call. Check your internet connection and try again.', 'error');
  }
}

// ---------- Drawing the bar ----------
function render(c) {
  stopRing();
  stopBlink();
  clearInterval(tick);
  document.documentElement.classList.toggle('in-call', !!c);
  document.dispatchEvent(new CustomEvent('studyswap:call', { detail: c ? { uid: c.other.uid, status: c.status } : null }));
  if (!c) { el.hidden = true; showViewer(null); return; }
  el.hidden = false;
  el.dataset.state = c.status;
  const n = nameOf(c.other);
  $('.call-name').textContent = c.status === 'incoming' ? `${n} is calling` : n;
  const av = $('.call-av');
  av.className = 'avatar call-av av-' + (c.other.avatarColor || 'blue');
  av.textContent = initialsOf(c.other);
  av.dataset.photoUid = c.other.uid;   // their photo, if you're allowed to see it (js/auth-guard.js)

  const show = (act, on) => { $(`[data-act="${act}"]`).hidden = !on; };
  const live = c.status === 'live', ringing = c.status === 'incoming';
  show('accept', ringing);
  show('decline', ringing);
  show('hangup', !ringing);
  show('mute', !ringing);
  show('report', !ringing && c.status !== 'outgoing');
  show('share', live && canShare());

  const mute = $('[data-act="mute"]');
  mute.setAttribute('aria-pressed', String(!!c.muted));
  mute.innerHTML = (c.muted ? ICON_MIC_OFF : ICON_MIC) + `<span>${c.muted ? 'Unmute' : 'Mute'}</span>`;
  const share = $('[data-act="share"]');
  const theyShare = c.sharer && c.sharer !== me.uid;
  share.setAttribute('aria-pressed', String(!!c.sharing));
  share.disabled = !!theyShare;
  share.title = theyShare ? `${n} is sharing their screen` : '';
  share.innerHTML = ICON_SCREEN + `<span>${c.sharing ? 'Stop sharing' : 'Share screen'}</span>`;

  const status = $('.call-status');
  if (c.status === 'outgoing') { status.textContent = 'Calling…'; ring('out'); }
  else if (ringing) {
    status.textContent = 'Audio call';
    ring('in');
    blinkTitle(`${n} is calling`);
    announce(`${n} is calling you. Accept or decline at the top of the page.`);
  } else if (c.status === 'connecting') status.textContent = 'Connecting…';
  else {
    const paint = () => {
      const s = Math.round((Date.now() - c.startedAt) / 1000);
      status.textContent = duration(s) + (c.muted ? ' · You’re muted' : '') + (c.sharing ? ' · Sharing your screen' : '');
    };
    paint();
    tick = setInterval(paint, 1000);
  }
  if (live && c.everLive && !c.announced) { c.announced = true; announce(`Connected with ${n}.`); }
  showViewer(theyShare ? n : null);
}

function showViewer(who) {
  const v = $('.call-viewer');
  const was = !v.hidden;
  v.hidden = !who;
  document.documentElement.classList.toggle('call-viewing', !!who);
  if (who) {
    $('.call-viewer-label').textContent = `${who} is sharing their screen`;
    if (!was) announce(`${who} started sharing their screen.`);
  } else {
    if (was) announce('Screen sharing stopped.');
    if (document.fullscreenElement === v) document.exitFullscreen().catch(() => {});
  }
}

function setViewerSize(small) {
  const v = $('.call-viewer');
  v.classList.toggle('is-small', small);
  $('[data-act="size"]').innerHTML = small ? ICON_GROW + '<span>Make bigger</span>' : ICON_SHRINK + '<span>Make smaller</span>';
}

function announce(text) {
  const live = $('.call-live');
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 50);
}

// ---------- Buttons ----------
async function onClick(e) {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const c = current();
  const act = btn.dataset.act;
  if (act === 'accept') {
    try { await acceptCall(); }
    catch (err) {
      if (err.code === 'mic') toast('StudySwap needs your microphone to answer. Allow it in your browser’s address bar.', 'error');
      else toast('Couldn’t answer the call. Check your internet connection.', 'error');
    }
  } else if (act === 'decline') declineCall();
  else if (act === 'hangup') hangUp();
  else if (act === 'mute' && c) setMuted(!c.muted);
  else if (act === 'share' && c) {
    if (c.sharing) { stopShare(); return; }
    try { await startShare(); }
    catch (err) {
      if (err.code === 'taken') toast(`${nameOf(c.other)} is already sharing. Only one screen at a time.`, 'error');
      else if (err.code !== 'cancelled') toast('Couldn’t share your screen.', 'error');
    }
  } else if (act === 'report' && c) {
    openReport(me, { uid: c.other.uid, type: 'call', id: c.id, card: { uid: c.other.uid, firstName: c.other.firstName || 'Classmate', lastInitial: c.other.lastInitial || '', avatarColor: c.other.avatarColor || 'blue' } }, nameOf(c.other), btn);
  } else if (act === 'size') {
    const small = !$('.call-viewer').classList.contains('is-small');
    setViewerSize(small);
    store.set('studyswap-call-viewer', small ? 'small' : 'big');
  } else if (act === 'full') {
    $('.call-viewer').requestFullscreen().catch(() => {});
  }
}

// ---------- When a call ends ----------
function onEnded({ call, reason, seconds }) {
  const n = nameOf(call.other);
  render(null);
  $('.call-audio').srcObject = null;
  $('.call-viewer video').srcObject = null;
  const mine = call.role === 'caller';
  const messages = {
    declined: mine ? `${n} can’t talk right now. Try sending a message.` : '',
    missed: mine ? `${n} didn’t answer. We left a missed-call note in your chat.` : `You missed a call from ${n}.`,
    hangup: `Call ended${seconds ? ' · ' + duration(seconds) : ''}.`,
    'ended-by-them': `${n} hung up${seconds ? ' · ' + duration(seconds) : ''}.`,
    cancelled: mine ? 'Call cancelled.' : '',
    lost: 'The call dropped. Check your internet connection.',
    failed: 'Couldn’t connect the call. Some networks (like school Wi-Fi) block calls. Try another network, or keep chatting.',
    blocked: 'Call ended.',
    error: 'Something went wrong with the call. Try again.'
  };
  const msg = messages[reason];
  if (msg) toast(msg, ['lost', 'failed', 'error'].includes(reason) ? 'error' : 'success');
  announce(msg || 'Call ended.');
  if (call.everLive && !['blocked', 'left'].includes(reason)) setTimeout(() => askFeedback(call), document.querySelector('dialog[open]') ? 600 : 300);
}

// "How was the call?" 1 to 5 stars + optional note. Private: only admins can read it.
const STAR_WORDS = ['Very bad', 'Bad', 'Okay', 'Good', 'Great'];
const STAR = '<svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z"/></svg>';
function askFeedback(call) {
  if (document.querySelector('dialog[open]')) { setTimeout(() => askFeedback(call), 1000); return; }   // wait for any open pop-up (e.g. a report)
  const n = nameOf(call.other);
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog dialog--rate';
  dlg.setAttribute('aria-labelledby', 'rate-title');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="rate-title">How was your call with ${esc(n)}?</h2>
      <p>Your rating is private. ${esc(n)} won’t see it. It helps us make calls better.</p>
      <fieldset class="stars">
        <legend class="sr-only">Rate the call from 1 to 5 stars</legend>
        ${STAR_WORDS.map((w, i) => `<label class="star"><input type="radio" name="stars" value="${i + 1}"><span class="sr-only">${i + 1} star${i ? 's' : ''}, ${w}</span>${STAR}</label>`).join('')}
        <span class="stars-word" aria-hidden="true"></span>
      </fieldset>
      <div class="field">
        <label class="field-label" for="rate-note">Anything else? (optional)</label>
        <textarea class="textarea" id="rate-note" maxlength="500" rows="2"></textarea>
      </div>
      <p class="field-hint">Did something feel wrong? Use Report on the chat or ${esc(n)}’s profile, so a trusted adult sees it.</p>
      <p class="field-error" id="rate-err" role="alert"></p>
      <div class="dialog-actions">
        <button class="btn btn--ghost" type="button" data-silent data-skip>Skip</button>
        <button class="btn btn--primary btn--sm" type="submit" data-silent>Send rating</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  const labels = [...dlg.querySelectorAll('.star')];
  const word = dlg.querySelector('.stars-word');
  const paint = (k) => {
    labels.forEach((l, i) => l.classList.toggle('is-on', i < k));
    word.textContent = k ? STAR_WORDS[k - 1] : '';
  };
  const picked = () => { const r = dlg.querySelector('input[name=stars]:checked'); return r ? +r.value : 0; };
  labels.forEach((l, i) => {
    l.addEventListener('mouseenter', () => paint(i + 1));
    l.addEventListener('mouseleave', () => paint(picked()));
  });
  dlg.querySelector('.stars').addEventListener('change', () => { paint(picked()); dlg.querySelector('#rate-err').textContent = ''; });
  dlg.querySelector('[data-skip]').addEventListener('click', () => dlg.close());
  dlg.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const stars = picked();
    const err = dlg.querySelector('#rate-err');
    if (!stars) { err.textContent = 'Pick 1 to 5 stars, or press Skip.'; dlg.querySelector('input[name=stars]').focus(); return; }
    const btn = dlg.querySelector('[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    try {
      await sendFeedback(call.id, stars, dlg.querySelector('#rate-note').value.trim());
      dlg.close();
      toast('Thanks for rating the call.', 'success');
    } catch (e2) {
      console.error(e2);
      err.textContent = 'Couldn’t send your rating. Check your internet connection and try again.';
      btn.disabled = false;
      btn.textContent = 'Send rating';
    }
  });
  dlg.showModal();
}

// ---------- Ringing sounds (made in the browser, no sound files) ----------
let actx = null;
function tone(freqs, start, len) {
  freqs.forEach((f) => {
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(0.06, start + 0.02);
    g.gain.setValueAtTime(0.06, start + len - 0.04);
    g.gain.linearRampToValueAtTime(0, start + len);
    o.connect(g).connect(actx.destination);
    o.start(start);
    o.stop(start + len);
  });
}
function ring(kind) {
  stopRing();
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    actx.resume().catch(() => {});
  } catch (e) { return; }
  const play = () => {
    const t = actx.currentTime + 0.05;
    if (kind === 'in') { tone([880], t, 0.18); tone([660], t + 0.24, 0.18); tone([880], t + 0.6, 0.18); tone([660], t + 0.84, 0.18); }
    else tone([440, 480], t, 1.2);
  };
  play();
  ringer = setInterval(play, kind === 'in' ? 2200 : 3500);
  if (kind === 'in' && navigator.vibrate) navigator.vibrate([300, 200, 300]);
}
function stopRing() { clearInterval(ringer); ringer = null; }

function blinkTitle(text) {
  stopBlink();
  const original = document.title;
  let on = false;
  titleBlink = { original, id: setInterval(() => { on = !on; document.title = on ? '📞 ' + text : original; }, 1000) };
}
function stopBlink() {
  if (!titleBlink) return;
  clearInterval(titleBlink.id);
  document.title = titleBlink.original;
  titleBlink = null;
}
