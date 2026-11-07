// Put this on every page that needs an account.
// If nobody is signed in (or their email isn't verified yet), send them to the
// welcome page. The page stays hidden (html.auth-pending) until we know.
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { auth } from './firebase.js';

onAuthStateChanged(auth, (user) => {
  if (!user || !user.emailVerified) {
    location.replace('welcome.html');
    return;
  }
  document.documentElement.classList.remove('auth-pending');
});
