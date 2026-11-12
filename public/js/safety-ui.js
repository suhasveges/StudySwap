// Report, Block and "Are you sure?" pop-ups, shared by Home, Chat, Profile, Connections and Settings.
import { REASONS, fileReport, blockUser } from './social.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);

function makeDialog(html) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog';
  dlg.innerHTML = html;
  document.body.appendChild(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  return dlg;
}

// target: { uid, type: 'user' | 'request' | 'message' | 'call', id, messages? }, name: "First L."
export function openReport(me, target, name, returnFocus) {
  const dlg = makeDialog(`
    <form novalidate>
      <h2 id="rep-title">Report ${esc(name)}</h2>
      <p>A StudySwap admin will review this. ${esc(name)} won’t know who reported them.</p>
      ${target.messages && target.messages.length ? `<p class="field-hint">The last ${target.messages.length === 1 ? 'message' : target.messages.length + ' messages'} of this chat will be included, so the admin can see what happened.</p>` : ''}
      <fieldset class="report-reasons">
        <legend class="field-label">What’s wrong?</legend>
        ${REASONS.map(([v, label], i) => `<label class="check"><input type="radio" name="reason" value="${v}"${i === 0 ? '' : ''}> ${esc(label)}</label>`).join('')}
      </fieldset>
      <div class="field">
        <label class="field-label" for="rep-note">Anything else? (optional)</label>
        <textarea class="textarea" id="rep-note" maxlength="500" rows="3"></textarea>
      </div>
      <label class="check"><input type="checkbox" id="rep-block"> Also block ${esc(name)}</label>
      <p class="field-error" id="rep-err" role="alert"></p>
      <p class="field-hint">In danger right now? Call 911. To talk to someone, call or text 988.</p>
      <div class="dialog-actions">
        <button class="btn btn--ghost" type="button" data-silent data-cancel>Cancel</button>
        <button class="btn btn--danger btn--sm" type="submit" data-silent>Send report</button>
      </div>
    </form>`);
  dlg.setAttribute('aria-labelledby', 'rep-title');
  const form = dlg.querySelector('form');
  dlg.querySelector('[data-cancel]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { if (returnFocus) returnFocus.focus(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const reason = form.querySelector('input[name=reason]:checked');
    const err = dlg.querySelector('#rep-err');
    if (!reason) { err.textContent = 'Pick what’s wrong.'; form.querySelector('input[name=reason]').focus(); return; }
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    try {
      await fileReport(me, { ...target, reason: reason.value, note: dlg.querySelector('#rep-note').value.trim() });
      const alsoBlock = dlg.querySelector('#rep-block').checked;
      if (alsoBlock) await blockUser(me, target.card);
      dlg.close();
      toast(alsoBlock ? `Report sent, and ${name} is blocked.` : 'Report sent. Thank you for speaking up.', 'success');
      if (alsoBlock) document.dispatchEvent(new CustomEvent('studyswap:blocked', { detail: { uid: target.uid } }));
    } catch (e2) {
      console.error(e2);
      err.textContent = 'Couldn’t send the report. Check your internet connection and try again.';
      btn.disabled = false;
      btn.textContent = 'Send report';
    }
  });
  dlg.showModal();
}

// them: { uid, firstName, lastInitial, avatarColor }
export function confirmBlock(me, them, name, returnFocus) {
  return new Promise((resolve) => {
    const dlg = makeDialog(`
      <form novalidate>
        <h2 id="blk-title">Block ${esc(name)}?</h2>
        <p>You won’t see each other’s requests, you can’t connect or message, and any chat between you ends. ${esc(name)} isn’t told. You can unblock in Settings &gt; Privacy.</p>
        <p class="field-error" id="blk-err" role="alert"></p>
        <div class="dialog-actions">
          <button class="btn btn--ghost" type="button" data-silent data-cancel>Cancel</button>
          <button class="btn btn--danger btn--sm" type="submit" data-silent>Block</button>
        </div>
      </form>`);
    dlg.setAttribute('aria-labelledby', 'blk-title');
    let done = false;
    dlg.querySelector('[data-cancel]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => { if (returnFocus && document.contains(returnFocus)) returnFocus.focus(); resolve(done); });
    dlg.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = dlg.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        await blockUser(me, them);
        done = true;
        dlg.close();
        toast(`${name} is blocked.`, 'success');
        document.dispatchEvent(new CustomEvent('studyswap:blocked', { detail: { uid: them.uid } }));
      } catch (e2) {
        console.error(e2);
        dlg.querySelector('#blk-err').textContent = 'Couldn’t block. Check your internet connection and try again.';
        btn.disabled = false;
      }
    });
    dlg.showModal();
  });
}

// A simple "Are you sure?" pop-up. Resolves true if they press the yes button.
export function confirmAction({ title, body, yes, danger }, returnFocus) {
  return new Promise((resolve) => {
    const dlg = makeDialog(`
      <form novalidate>
        <h2 id="cf-title">${esc(title)}</h2>
        <p>${esc(body)}</p>
        <div class="dialog-actions">
          <button class="btn btn--ghost" type="button" data-silent data-cancel>Cancel</button>
          <button class="btn ${danger ? 'btn--danger' : 'btn--primary'} btn--sm" type="submit" data-silent>${esc(yes)}</button>
        </div>
      </form>`);
    dlg.setAttribute('aria-labelledby', 'cf-title');
    let ok = false;
    dlg.querySelector('[data-cancel]').addEventListener('click', () => dlg.close());
    dlg.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); ok = true; dlg.close(); });
    dlg.addEventListener('close', () => { if (returnFocus && document.contains(returnFocus)) returnFocus.focus(); resolve(ok); });
    dlg.showModal();
  });
}
