# Security

StudySwap is used by students who may be minors, so we take safety and security reports seriously.

**Please don't open a public issue for a security problem.** Use GitHub's private
[Report a vulnerability](https://github.com/suhasveges/StudySwap/security/advisories/new) form instead.
We're a two-person student team, so we aim to reply within a week.

What's in scope: the live app (https://studyswap-d0cd1.web.app), `firestore.rules`, and the code in this repo.

How StudySwap protects data:
- All data rules are enforced on the server by Firestore Security Rules (`firestore.rules`), not by the page's code, so editing the app in a browser can't get around them.
- The rules are checked by 52 automatic tests in `tests/rules/` that run against the Firebase emulator.
- The Firebase web config in `public/js/firebase.js` is public on purpose (every browser needs it); it is not a secret.
- No API keys, passwords or other secrets are kept in this repo.

If someone is being harmed or is in danger, contact local emergency services (911 in the US) first. For a problem with another user, use **Report** in the app.
