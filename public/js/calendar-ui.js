// The calendar: your study calls and free times, laid out like a normal week calendar.
//   - Home: a small preview in "Where do you want to go?" (the next 7 days, a dot on days
//     with a call, and your next call). Clicking it opens the calendar.
//   - The calendar window: Week or Day view, 7 AM to midnight. Calls are colored blocks
//     (solid = confirmed, outlined = waiting for an answer), your usual free times are
//     lightly shaded, and a red line shows the time right now.
//       - Click a call: its details, with Accept / Decline / Cancel / Call now / Open chat.
//       - Click an empty time: pick a classmate, and the "Schedule a call" window opens
//         with that time already picked.
//       - "Schedule": pick a classmate to schedule with, or call them right now.
//       - "Free times": the weekly grid where you mark when you're usually free.
//     The window can be maximized (full screen) or minimized to a small button in the corner.
//     Keyboard: T = today, ← → = previous / next, W = week, D = day.
// No new data: it reads the call invites and free times js/schedule-ui.js already loads.
import {
  onInvites, calendarItems, myPartners, whoAmI, isReady, inviteCard, openScheduler, openFreeTimes,
  openChatFor, describeWhen, ICON_CAL
} from './schedule-ui.js';
import { loadAvailability, freeFor, bookable, FIRST_HOUR, LAST_HOUR, SLOTS } from './schedule.js';
import { placeCall } from './call-ui.js';
import { canCall } from './calls.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k, o) => (window.StudySwapToast || (() => {}))(m, k, o);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
};
const svg = (d, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  prev: svg('<path d="m15 18-6-6 6-6"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  max: svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
  restore: svg('<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>'),
  min: svg('<path d="M5 12h14"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  phone: svg('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>', 16),
  chat: svg('<path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/>', 16)
};

// The grid shows 7 AM to midnight (a 90-minute call can start at 10:30 PM).
const TOP_H = FIRST_HOUR, END_H = 24;
const HOUR_PX = 52;
const DAY_MS = 86400000;

const timeFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const hourFmt = (h) => (h === 12 ? 'Noon' : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`);
const wdFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const monFmt = new Intl.DateTimeFormat('en-US', { month: 'short' });
const longFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const hm = (t) => timeFmt.format(new Date(t));
const midnight = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const addDays = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
const mondayOf = (t) => addDays(midnight(t), -((new Date(t).getDay() + 6) % 7));
const sameDay = (a, b) => midnight(a) === midnight(b);
const at = (day, h, m = 0) => { const d = new Date(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(); };

// How each kind of call looks + what it says
const LOOK = {
  confirmed: { cls: 'ok', word: 'Confirmed' },
  soon: { cls: 'ok', word: 'Starting soon' },
  now: { cls: 'live', word: 'Happening now' },
  invited: { cls: 'invited', word: 'Invite: answer it' },
  waiting: { cls: 'waiting', word: 'Waiting for answer' },
  expired: { cls: 'off', word: 'Not answered' },
  declined: { cls: 'off', word: 'Can’t make it' },
  cancelled: { cls: 'off', word: 'Cancelled' },
  past: { cls: 'past', word: 'Done' }
};
const ACTIVE = ['confirmed', 'soon', 'now', 'invited', 'waiting'];

let myFree = null;   // my weekly free times ({ days, tz }), loaded once
document.addEventListener('studyswap:free-times', (e) => { myFree = e.detail; if (cal) cal.paint(); });
async function loadMyFree() {
  const me = whoAmI();
  if (me && !myFree) myFree = await loadAvailability(me.uid);
  return myFree;
}

// ======================= Home preview =======================
export function mountCalendarPreview(btn) {
  if (!btn) return;
  const strip = btn.querySelector('.cal-strip');
  const next = btn.querySelector('.cal-next');
  btn.addEventListener('click', () => openCalendar(btn));
  const paint = () => {
    const items = calendarItems();
    const now = Date.now();
    strip.innerHTML = Array.from({ length: 7 }, (_, i) => {   // today + the next 6 days
      const day = addDays(midnight(now), i);
      const has = items.some((x) => ACTIVE.includes(x.st) && sameDay(x.inv.startMs, day));
      const need = items.some((x) => x.st === 'invited' && sameDay(x.inv.startMs, day));
      return `<span class="cs-day${i === 0 ? ' is-today' : ''}">
        <span class="cs-wd">${esc(wdFmt.format(day).charAt(0))}</span>
        <span class="cs-num">${new Date(day).getDate()}</span>
        <span class="cs-dot${has ? ' is-on' : ''}${need ? ' is-new' : ''}"></span></span>`;
    }).join('');
    const invitedN = items.filter((x) => x.st === 'invited').length;
    const up = items.find((x) => ['now', 'soon', 'confirmed'].includes(x.st));
    let text;
    if (!isReady()) text = 'Loading your calls…';
    else if (invitedN) text = `${invitedN} call invite${invitedN > 1 ? 's' : ''} to answer`;
    else if (up) text = `${up.st === 'now' ? 'Now' : 'Next'}: ${describeWhen(up.inv)} with ${up.first}`;
    else text = 'No calls planned. Schedule one with a classmate.';
    next.textContent = text;
    btn.classList.toggle('has-new', invitedN > 0);
  };
  onInvites(paint);
  setInterval(paint, 60000);
}

// ======================= The calendar window =======================
let cal = null;      // the open (or minimized) calendar
let chip = null;     // the "Calendar" button shown while minimized

export function openCalendar(returnFocus) {
  if (!whoAmI()) return;
  if (cal) { cal.restore(); return; }
  cal = buildCalendar(returnFocus);
}

function buildCalendar(returnFocus) {
  const phone = () => window.matchMedia('(max-width: 767px)').matches;
  let view = phone() ? 'day' : (store.get('studyswap-cal-view') || 'week');
  let max = phone() || store.get('studyswap-cal-max') === '1';
  let anchor = midnight(Date.now());   // the day we're looking at (week view: its week)
  let scrolledOnce = false;

  const dlg = document.createElement('dialog');
  dlg.className = 'dialog dialog--cal';
  dlg.setAttribute('aria-labelledby', 'cal-range');
  dlg.innerHTML = `
    <header class="cal-bar">
      <div class="cal-nav">
        <button class="btn btn--secondary btn--sm cal-today" type="button" data-silent data-cal="today" aria-keyshortcuts="t">Today</button>
        <button class="icon-btn" type="button" data-silent data-cal="prev" aria-label="Previous">${I.prev}</button>
        <button class="icon-btn" type="button" data-silent data-cal="next" aria-label="Next">${I.next}</button>
        <h2 class="cal-range" id="cal-range" aria-live="polite"></h2>
      </div>
      <div class="cal-tools">
        <div class="cal-seg" role="group" aria-label="View">
          <button type="button" data-silent data-view="week" aria-keyshortcuts="w">Week</button>
          <button type="button" data-silent data-view="day" aria-keyshortcuts="d">Day</button>
        </div>
        <button class="btn btn--ghost cal-free" type="button" data-silent data-cal="free" aria-label="Free times">${I.clock}<span>Free times</span></button>
        <button class="btn btn--primary btn--sm cal-new" type="button" data-silent data-cal="new" aria-haspopup="true">${I.plus}<span>Schedule</span></button>
        <span class="cal-win">
          <button class="icon-btn" type="button" data-silent data-cal="min" aria-label="Minimize calendar">${I.min}</button>
          <button class="icon-btn cal-max-btn" type="button" data-silent data-cal="max"></button>
          <button class="icon-btn" type="button" data-silent data-cal="close" aria-label="Close calendar">${I.x}</button>
        </span>
      </div>
    </header>
    <div class="cal-body">
      <div class="cal-days" aria-hidden="true"></div>
      <div class="cal-scroll" tabindex="-1">
        <div class="cal-grid" style="--hour:${HOUR_PX}px; --hours:${END_H - TOP_H}">
          <div class="cal-hours" aria-hidden="true">${Array.from({ length: END_H - TOP_H }, (_, i) => `<span>${i ? hourFmt(TOP_H + i) : ''}</span>`).join('')}</div>
          <div class="cal-cols"></div>
        </div>
      </div>
      <div class="cal-pop" hidden role="dialog" aria-modal="false" aria-labelledby="cal-pop-title"></div>
    </div>
    <footer class="cal-foot">
      <span class="cal-key"><i class="k k--ok" aria-hidden="true"></i>Confirmed</span>
      <span class="cal-key"><i class="k k--invited" aria-hidden="true"></i>Invite to answer</span>
      <span class="cal-key"><i class="k k--waiting" aria-hidden="true"></i>Waiting for them</span>
      <span class="cal-key"><i class="k k--free" aria-hidden="true"></i>You’re usually free</span>
      <span class="cal-hint">Click an empty time to schedule a call</span>
    </footer>`;
  document.body.appendChild(dlg);
  const q = (s) => dlg.querySelector(s);
  const cols = q('.cal-cols'), daysRow = q('.cal-days'), scroller = q('.cal-scroll'), pop = q('.cal-pop');

  const shownDays = () => (view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(mondayOf(anchor), i)) : [anchor]);
  const yOf = (t) => ((t - at(t, TOP_H)) / 3600000) * HOUR_PX;

  function paintRange() {
    const ds = shownDays();
    const a = new Date(ds[0]), b = new Date(ds[ds.length - 1]);
    let txt;
    if (view === 'day') txt = longFmt.format(a);
    else if (a.getMonth() === b.getMonth()) txt = `${monFmt.format(a)} ${a.getDate()} – ${b.getDate()}, ${b.getFullYear()}`;
    else txt = `${monFmt.format(a)} ${a.getDate()} – ${monFmt.format(b)} ${b.getDate()}, ${b.getFullYear()}`;
    q('#cal-range').textContent = txt;
    dlg.querySelectorAll('[data-view]').forEach((b2) => b2.setAttribute('aria-pressed', String(b2.dataset.view === view)));
    const mb = q('.cal-max-btn');
    mb.innerHTML = max ? I.restore : I.max;
    mb.setAttribute('aria-label', max ? 'Make calendar smaller' : 'Maximize calendar');
    dlg.classList.toggle('is-max', max);
    dlg.classList.toggle('is-day', view === 'day');
  }

  // Put calls that overlap side by side (like Google Calendar)
  function lanes(list) {
    const ends = [];
    list.forEach((x) => {
      let lane = ends.findIndex((e) => e <= x.inv.startMs);
      if (lane < 0) { lane = ends.length; ends.push(0); }
      ends[lane] = x.inv.endMs;
      x.lane = lane;
    });
    list.forEach((x) => {   // how many lanes are used while this call is on
      x.of = Math.max(...list.filter((y) => y.inv.startMs < x.inv.endMs && x.inv.startMs < y.inv.endMs).map((y) => y.lane)) + 1;
    });
    return list;
  }

  function paint() {
    paintRange();
    const ds = shownDays();
    const now = Date.now();
    const items = calendarItems();
    daysRow.style.setProperty('--n', ds.length);
    cols.style.setProperty('--n', ds.length);
    daysRow.innerHTML = '<span class="cal-gutter"></span>' + ds.map((d) => {
      const n = items.filter((x) => ACTIVE.includes(x.st) && sameDay(x.inv.startMs, d)).length;
      const ask = items.some((x) => x.st === 'invited' && sameDay(x.inv.startMs, d));
      return `<button class="cal-dh${sameDay(d, now) ? ' is-today' : ''}${d < midnight(now) ? ' is-past' : ''}" type="button" data-silent data-goday="${d}" tabindex="-1">
        <span class="cal-dh-wd">${esc(wdFmt.format(d))}</span><span class="cal-dh-num">${new Date(d).getDate()}${ask ? '<i class="cal-dh-new"></i>' : ''}</span>
        ${n && view === 'week' ? `<span class="sr-only">${n} call${n > 1 ? 's' : ''}</span>` : ''}</button>`;
    }).join('');
    daysRow.removeAttribute('aria-hidden');
    daysRow.style.setProperty('--sb', (scroller.offsetWidth - scroller.clientWidth) + 'px');   // line up with the grid's scrollbar

    cols.innerHTML = ds.map((d) => {
      // free-time shading (from your weekly free times)
      let free = '';
      if (myFree && myFree.days) {
        const row = myFree.days[(new Date(d).getDay() + 6) % 7] || '';
        for (let s = 0; s < SLOTS; s++) {
          if (row.charAt(s) !== '1' || row.charAt(s - 1) === '1') continue;
          let e = s; while (row.charAt(e) === '1') e++;
          free += `<span class="cal-free-block" style="top:${(s / 2) * HOUR_PX}px; height:${((e - s) / 2) * HOUR_PX}px"></span>`;
        }
      }
      // cancelled / declined / unanswered calls stay in the chat, not on the grid (less clutter)
      const todays = lanes(items.filter((x) => sameDay(x.inv.startMs, d) && LOOK[x.st].cls !== 'off'));
      const evs = todays.map((x) => {
        const look = LOOK[x.st] || LOOK.past;
        const top = Math.max(0, yOf(x.inv.startMs));
        const h = Math.max(22, Math.min(yOf(x.inv.endMs), (END_H - TOP_H) * HOUR_PX) - top - 2);
        const title = x.inv.topic || 'Study call';
        const label = `${title}, with ${x.name}, ${hm(x.inv.startMs)} to ${hm(x.inv.endMs)}, ${look.word}`;
        return `<button class="cal-ev cal-ev--${look.cls}${h < 40 ? ' is-short' : ''}" type="button" data-silent data-ev="${esc(x.inv.id)}"
          style="top:${top}px; height:${h}px; --lane:${x.lane}; --of:${x.of}" aria-label="${esc(label)}">
          <span class="cal-ev-title">${esc(title)}</span>
          <span class="cal-ev-sub">${esc(hm(x.inv.startMs))} · ${esc(x.first)}</span></button>`;
      }).join('');
      const nowLine = sameDay(d, now) && now >= at(d, TOP_H) ? `<span class="cal-now" style="top:${yOf(now)}px" aria-hidden="true"></span>` : '';
      return `<div class="cal-col${sameDay(d, now) ? ' is-today' : ''}${d < midnight(now) ? ' is-past' : ''}" data-day="${d}">${free}${nowLine}${evs}</div>`;
    }).join('');

    if (!scrolledOnce) {   // open at the next call, or the current time, or 3 PM
      scrolledOnce = true;
      const up = items.find((x) => ACTIVE.includes(x.st) && ds.some((d) => sameDay(d, x.inv.startMs)));
      const t = up ? up.inv.startMs : (now > at(now, TOP_H) && now < at(now, END_H) ? now : at(now, 15));
      requestAnimationFrame(() => { scroller.scrollTop = Math.max(0, yOf(t) - HOUR_PX * 1.5); });
    }
    // keep an open details card in sync (e.g. after Accept)
    if (!pop.hidden && pop.dataset.ev) {
      const x = items.find((y) => y.inv.id === pop.dataset.ev);
      if (x) fillEventPop(x); else closePop();
    }
  }

  // ----- details card + "pick a classmate" card -----
  let popReturn = null;
  function placePop(anchorEl) {
    pop.hidden = false;
    pop.style.left = pop.style.top = '';
    if (phone() || !anchorEl) { pop.classList.add('is-sheet'); return; }
    pop.classList.remove('is-sheet');
    const box = q('.cal-body').getBoundingClientRect();
    const r = anchorEl.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let left = r.right - box.left + 8;
    if (left + w > box.width - 8) left = r.left - box.left - w - 8;
    if (left < 8) left = Math.max(8, Math.min(box.width - w - 8, r.left - box.left));
    let top = Math.min(Math.max(8, r.top - box.top), box.height - h - 8);
    pop.style.left = left + 'px';
    pop.style.top = Math.max(8, top) + 'px';
  }
  function closePop(focusBack = true) {
    cols.querySelectorAll('.cal-ghost').forEach((g) => g.remove());
    if (pop.hidden) return;
    pop.hidden = true;
    pop.dataset.ev = '';
    pop.innerHTML = '';
    if (focusBack && popReturn && document.contains(popReturn)) popReturn.focus();
    popReturn = null;
  }
  function fillEventPop(x) {
    const look = LOOK[x.st] || LOOK.past;
    const card = x.st === 'past' ? '' : inviteCard(x.inv);
    pop.dataset.ev = x.inv.id;
    pop.innerHTML = `
      <div class="cal-pop-head">
        <i class="cal-pop-swatch cal-ev--${look.cls}" aria-hidden="true"></i>
        <h3 id="cal-pop-title">${esc(x.inv.topic || 'Study call')}</h3>
        <button class="icon-btn" type="button" data-silent data-pop="x" aria-label="Close details">${I.x}</button>
      </div>
      ${card ? `<ul class="plans cal-pop-plan">${card}</ul>` : `
        <p class="cal-pop-when">${esc(describeWhen(x.inv, true))}</p>
        <p class="cal-pop-sub">${x.inv.minutes} min audio call with <a class="person-link" href="profile.html?u=${encodeURIComponent(x.p.uid)}">${esc(x.name)}</a></p>`}
      <div class="cal-pop-actions">
        <button class="btn btn--ghost" type="button" data-silent data-pop="chat">${I.chat}<span>Open chat</span></button>
        ${x.st === 'past' || ['declined', 'cancelled', 'expired'].includes(x.st) ? `<button class="btn btn--secondary btn--sm" type="button" data-silent data-pop="again">Schedule again</button>` : ''}
      </div>`;
  }
  function openEventPop(id, btn) {
    const x = calendarItems().find((y) => y.inv.id === id);
    if (!x) return;
    popReturn = btn;
    fillEventPop(x);
    placePop(btn);
    q('[data-pop="x"]').focus();
  }

  // Pick a classmate: to schedule at time t (from an empty spot), or with no time (Schedule button)
  async function openPeoplePop(t, anchorEl) {
    const people = myPartners();
    popReturn = anchorEl;
    pop.dataset.ev = '';
    const heading = t ? `${shortFmt.format(new Date(t))} · ${hm(t)}` : 'Schedule or call';
    pop.innerHTML = `
      <div class="cal-pop-head">
        <h3 id="cal-pop-title">${esc(heading)}</h3>
        <button class="icon-btn" type="button" data-silent data-pop="x" aria-label="Close">${I.x}</button>
      </div>
      ${people.length ? `
        <p class="cal-pop-sub">${t ? 'Who do you want to study with then?' : 'Pick a time with a study partner, or call them now (they need StudySwap open).'}</p>
        <ul class="cal-people">${people.map((x) => `
          <li class="cal-person" data-uid="${esc(x.p.uid)}">
            <span class="avatar avatar--sm av-${esc(x.p.avatarColor || 'blue')}" data-photo-uid="${esc(x.p.uid)}" aria-hidden="true">${esc((x.p.firstName || '?').charAt(0) + (x.p.lastInitial || ''))}</span>
            <span class="cal-person-text"><strong>${esc(x.name)}</strong><span class="cal-person-free"></span></span>
            <button class="btn btn--secondary btn--sm" type="button" data-silent data-sched="${esc(x.conn.id)}">${t ? 'Pick' : 'Schedule'}</button>
            ${!t && canCall() ? `<button class="icon-btn" type="button" data-silent data-callnow="${esc(x.conn.id)}" aria-label="Call ${esc(x.name)} now">${I.phone}</button>` : ''}
          </li>`).join('')}</ul>`
      : `<p class="cal-pop-sub">You need a study partner first. Connect with a classmate from a mutual swap, then you can schedule calls here.</p>
         <div class="cal-pop-actions"><a class="btn btn--primary btn--sm" href="connections.html">Go to Connections</a></div>`}`;
    placePop(anchorEl);
    (q('.cal-person button') || q('[data-pop="x"]')).focus();
    // Show who's free then (from their weekly free times)
    if (t && people.length) {
      const durationMin = 30;
      people.forEach(async (x) => {
        const a = await loadAvailability(x.p.uid);
        const row = pop.querySelector(`.cal-person[data-uid="${CSS.escape(x.p.uid)}"] .cal-person-free`);
        if (!row) return;
        row.textContent = !a ? 'Free times not set' : freeFor(a, t, durationMin) ? 'Usually free then' : 'Usually busy then';
        row.classList.toggle('is-free', !!a && freeFor(a, t, durationMin));
      });
    }
    pop.dataset.time = t || '';
  }

  // ----- clicks -----
  dlg.addEventListener('click', (e) => {
    const t = e.target;
    if (t === dlg) {   // clicked the dark area outside the window: tuck it away
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) minimize();
      return;
    }
    const b = t.closest('[data-cal], [data-view], [data-ev], [data-pop], [data-sched], [data-callnow], [data-goday]');
    if (!b) {
      const col = t.closest('.cal-col');
      if (col && !t.closest('.cal-pop')) clickEmpty(col, e);
      else if (!t.closest('.cal-pop')) closePop(false);
      return;
    }
    if (b.dataset.view) { view = b.dataset.view; store.set('studyswap-cal-view', view); closePop(false); scrolledOnce = true; paint(); return; }
    if (b.dataset.goday) { anchor = +b.dataset.goday; view = 'day'; closePop(false); paint(); return; }
    if (b.dataset.ev) { openEventPop(b.dataset.ev, b); return; }
    if (b.dataset.sched) {
      const x = myPartners().find((y) => y.conn.id === b.dataset.sched);
      const time = +pop.dataset.time || 0;
      closePop(false);
      if (x) openScheduler(x.conn, x.p, q('.cal-new'), 'pick', time);
      return;
    }
    if (b.dataset.callnow) {
      const x = myPartners().find((y) => y.conn.id === b.dataset.callnow);
      closePop(false);
      if (x) { minimize(); placeCall(x.conn.id, x.p); }
      return;
    }
    const act = b.dataset.cal || b.dataset.pop;
    if (act === 'today') { anchor = midnight(Date.now()); scrolledOnce = false; closePop(false); paint(); }
    else if (act === 'prev' || act === 'next') { anchor = addDays(anchor, (act === 'prev' ? -1 : 1) * (view === 'week' ? 7 : 1)); closePop(false); paint(); }
    else if (act === 'free') { closePop(false); openFreeTimes(b); }
    else if (act === 'new') { if (!pop.hidden && !pop.dataset.ev && !pop.dataset.time) closePop(); else openPeoplePop(0, b); }
    else if (act === 'max') { max = !max; store.set('studyswap-cal-max', max ? '1' : '0'); closePop(false); paintRange(); }
    else if (act === 'min') minimize();
    else if (act === 'close') dlg.close();
    else if (act === 'chat') {
      const x = calendarItems().find((y) => y.inv.id === pop.dataset.ev);
      if (x) { dlg.close(); openChatFor(x.inv.connId); }
    } else if (act === 'again') {
      const x = calendarItems().find((y) => y.inv.id === pop.dataset.ev);
      const p2 = x && myPartners().find((y) => y.conn.id === x.inv.connId);
      closePop(false);
      if (p2) openScheduler(p2.conn, p2.p, q('.cal-new'));
      else toast('You’re no longer connected with this classmate.', 'info');
    } else if (act === 'x') closePop();
  });

  function clickEmpty(col, e) {
    const y = e.clientY - col.getBoundingClientRect().top;
    const half = Math.floor(y / (HOUR_PX / 2));
    const day = +col.dataset.day;
    const tm = at(day, TOP_H + Math.floor(half / 2), (half % 2) * 30);
    if (TOP_H + Math.floor(half / 2) >= LAST_HOUR || !bookable(tm)) {
      closePop(false);
      toast('Pick a time at least 10 minutes from now and within the next 2 weeks, before 11 PM.', 'info');
      return;
    }
    // a little ghost block where you clicked
    cols.querySelectorAll('.cal-ghost').forEach((g) => g.remove());
    const g = document.createElement('span');
    g.className = 'cal-ghost';
    g.style.top = ((tm - at(day, TOP_H)) / 3600000) * HOUR_PX + 'px';
    g.style.height = HOUR_PX / 2 - 2 + 'px';
    g.textContent = hm(tm);
    col.appendChild(g);
    openPeoplePop(tm, g);
  }

  // ----- keyboard -----
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !pop.hidden) { e.preventDefault(); closePop(); return; }
    if (e.target.closest('input, select, textarea, .cal-pop') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const click = (sel) => { e.preventDefault(); q(sel).click(); };
    if (k === 't') click('[data-cal="today"]');
    else if (e.key === 'ArrowLeft' && !e.target.closest('.cal-seg')) click('[data-cal="prev"]');
    else if (e.key === 'ArrowRight' && !e.target.closest('.cal-seg')) click('[data-cal="next"]');
    else if (k === 'w') click('[data-view="week"]');
    else if (k === 'd') click('[data-view="day"]');
  });

  // ----- minimize / restore / close -----
  function minimize() {
    closePop(false);
    if (dlg.open) dlg.close('min');
    if (!chip) {
      chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'cal-chip';
      chip.dataset.silent = '';
      chip.innerHTML = `${ICON_CAL}<span>Calendar</span>`;
      chip.setAttribute('aria-label', 'Open calendar again');
      chip.addEventListener('click', () => restore());
      document.body.appendChild(chip);
    }
    chip.hidden = false;
    chip.focus();
  }
  function restore() {
    if (chip) chip.hidden = true;
    if (!dlg.open) dlg.showModal();
    paint();
    q('.cal-today').focus();
  }
  const unsub = onInvites(() => { if (dlg.open) paint(); });
  const tick = setInterval(() => { if (dlg.open) paint(); }, 60000);
  const onResize = () => { if (phone() && view === 'week') { view = 'day'; paint(); } };
  window.addEventListener('resize', onResize);
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'min') { dlg.returnValue = ''; return; }
    unsub(); clearInterval(tick); window.removeEventListener('resize', onResize);
    if (chip) { chip.remove(); chip = null; }
    dlg.remove();
    cal = null;
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus();
  });
  dlg.addEventListener('cancel', (e) => {   // Esc: close a details card first
    if (!pop.hidden) { e.preventDefault(); closePop(); }
  });

  dlg.showModal();
  paint();
  q('.cal-today').focus();
  loadMyFree().then(() => { if (dlg.open) paint(); });
  return { paint, restore };
}
