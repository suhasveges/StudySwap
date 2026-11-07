// Connects the website to our Firebase project (free Spark plan).
// We load Firebase straight from Google's CDN, so there's no build step.
//
// Note: this config is NOT a secret. Firebase web config is meant to be public
// (every visitor's browser needs it). What keeps data safe is firestore.rules.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyAc7Pmxy6JuVfxQ6ksNTSyZStgy6Z481-0',
  authDomain: 'studyswap-d0cd1.firebaseapp.com',
  projectId: 'studyswap-d0cd1',
  storageBucket: 'studyswap-d0cd1.firebasestorage.app',
  messagingSenderId: '803414050090',
  appId: '1:803414050090:web:6982468bc17baaa03eca53'
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
