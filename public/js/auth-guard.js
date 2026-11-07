// Put this on every page that needs an account.
// If nobody is signed in (or their email isn't verified yet), send them to the
// welcome page. The page stays hidden (html.auth-pending) until we know.
// Once signed in, the sample "Alex M." in the header and sidebar is replaced
// with the real person's name. (Other sample data on the pages stays for now.)
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { auth, db } from './firebase.js';

const LEVELS = { middle: 'Middle school', high: 'High school', college: 'College' };

function setText(selector, text) {
  document.querySelectorAll(selector).forEach((el) => { el.textContent = text; });
}

async function showMe(user) {
  let first = '', last = '', level = '';
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) ({ firstName: first, lastName: last, level } = snap.data());
  } catch (e) {
    console.error('Could not load your profile', e);
  }
  if (!first) [first = '', last = ''] = (user.displayName || '').split(' ');
  if (!first) return;

  const short = last ? `${first} ${last[0].toUpperCase()}.` : first;   // "Sam K."
  const initials = (first[0] + (last[0] || '')).toUpperCase();

  setText('.me-name, .user-name, #pc-name, #profile-name, #pv-name', short);
  setText('.avatar--me', initials);
  setText('.me-sub', LEVELS[level] || '');
  const hey = document.querySelector('.page h1');
  if (hey && hey.textContent.trim().startsWith('Hey,')) hey.textContent = `Hey, ${first}`;
}

onAuthStateChanged(auth, async (user) => {
  if (!user || !user.emailVerified) {
    location.replace('welcome.html');
    return;
  }
  await showMe(user);
  document.documentElement.classList.remove('auth-pending');
});
