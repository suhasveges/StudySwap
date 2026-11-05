// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAc7Pmxy6JuVfxQ6ksNTSyZStgy6Z481-0",
  authDomain: "studyswap-d0cd1.firebaseapp.com",
  projectId: "studyswap-d0cd1",
  storageBucket: "studyswap-d0cd1.firebasestorage.app",
  messagingSenderId: "803414050090",
  appId: "1:803414050090:web:6982468bc17baaa03eca53",
  measurementId: "G-Z80KDCR9Q9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
// Analytics only works in a browser, so skip it elsewhere (e.g. Node)
const analytics = (await isSupported()) ? getAnalytics(app) : null;

console.log("Firebase initialized for project:", app.options.projectId);
console.log("Analytics:", analytics ? "enabled" : "not supported in this environment");

export { app, analytics };
