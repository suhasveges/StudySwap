// The "1 to 5 stars + optional note" pop-up. Used after a call (call-ui.js) and
// after a swap is marked done (home.js). Ratings are private: only admins read them.
//   askRating({ title, body, legend, hint, send(stars, note, extra), thanks, extras })
//   extras: true adds two questions after a swap: "Could you explain it to someone else now?"
//   (a better sign of learning than stars) and "My partner didn't show up".
//   send() saves it and may throw (then we show an error and let them try again).
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, k) => (window.StudySwapToast || (() => {}))(m, k);

const STAR_WORDS = ['Very bad', 'Bad', 'Okay', 'Good', 'Great'];
const STAR = '<svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z"/></svg>';

export function askRating(opts) {
  if (document.querySelector('dialog[open]')) { setTimeout(() => askRating(opts), 1000); return; }   // wait for any open pop-up (e.g. a report)
  const { title, body, legend, hint, send, thanks, extras } = opts;
  const dlg = document.createElement('dialog');
  dlg.className = 'dialog dialog--rate';
  dlg.setAttribute('aria-labelledby', 'rate-title');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="rate-title">${esc(title)}</h2>
      <p>${esc(body)}</p>
      <fieldset class="stars">
        <legend class="sr-only">${esc(legend)}</legend>
        ${STAR_WORDS.map((w, i) => `<label class="star"><input type="radio" name="stars" value="${i + 1}"><span class="sr-only">${i + 1} star${i ? 's' : ''}, ${w}</span>${STAR}</label>`).join('')}
        <span class="stars-word" aria-hidden="true"></span>
      </fieldset>
      ${extras ? `<fieldset class="rate-extra">
        <legend class="field-label">Could you explain this topic to someone else now?</legend>
        <div class="rate-choices">
          <label class="radio-row"><input type="radio" name="explain" value="yes"><span>Yes</span></label>
          <label class="radio-row"><input type="radio" name="explain" value="partly"><span>Partly</span></label>
          <label class="radio-row"><input type="radio" name="explain" value="no"><span>Not yet</span></label>
        </div>
      </fieldset>
      <label class="check-row"><input type="checkbox" name="noshow"><span>My study partner didn’t show up</span></label>` : ''}
      <div class="field">
        <label class="field-label" for="rate-note">Anything else? (optional)</label>
        <textarea class="textarea" id="rate-note" maxlength="500" rows="2"></textarea>
      </div>
      ${hint ? `<p class="field-hint">${esc(hint)}</p>` : ''}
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
      const ex = dlg.querySelector('input[name=explain]:checked');
      const ns = dlg.querySelector('input[name=noshow]');
      await send(stars, dlg.querySelector('#rate-note').value.trim(), { canExplain: ex ? ex.value : '', noShow: !!(ns && ns.checked) });
      dlg.close();
      toast(thanks, 'success');
    } catch (e2) {
      console.error(e2);
      err.textContent = 'Couldn’t send your rating. Check your internet connection and try again.';
      btn.disabled = false;
      btn.textContent = 'Send rating';
    }
  });
  dlg.showModal();
}
