# StudySwap

**Study help that goes both ways.** StudySwap matches students who can help each other: you get help with what you're stuck on, and you help them with something you know.

> "I need help with quadratics. I can help with factoring and biology."
> StudySwap finds classmates who need factoring or biology help **and** know quadratics, and tells you exactly why they matched.

**Live app:** https://studyswap-d0cd1.web.app (free, for US middle school, high school and college students, 13+)

**Demo video (4 min):** https://www.youtube.com/watch?v=rifgcRPLItw

[License: MIT](LICENSE) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Rules tests](tests/rules/README.md)

## The problem

Students leave class with gaps in specific topics. The classmate who could explain it is often sitting a few seats away, but nobody knows who understands what, asking for help feels awkward, and tutoring costs money. Most "study buddy" apps are one-way: a few strong students get flooded with requests and quit.

## How StudySwap works

1. **Post a swap.** Every post says what you need help with *and* what you can help with in return. No one-way asks.
2. **See mutual matches.** StudySwap only suggests students where both people can help each other, from your school or (if you both allow it) students at your level elsewhere in the US.
3. **Know why you matched.** Matching is simple, open rules, never a made-up "92% match". Each suggestion says why: "You can help Maya R. with “Biology”. Maya R. can help you with “Quadratics”."
4. **Connect and study.** Accept a swap to open a safe chat (text and links only). Accepted connections can start an audio call with screen sharing, or schedule one.
5. **Give feedback.** After a call, rate it 1 to 5 stars. Feedback is built into the MVP.

## Built for students who may be minors

- **13+ only**, checked at sign-up. Your age has to fit your level (middle school 13 to 15, high school 13 to 19, college 16+).
- **Matched within your own school** by default. Students at other schools only see you if you both pick "Anywhere", and you're at the same level in the same country.
- **Restricted chat:** text and links only, no file uploads. Calls are audio and screen share only: no camera, never recorded, with a Report button during the call.
- **Block and report** everywhere, plus an **admin page** for a trusted adult to review reports and suspend accounts.
- **Private by default:** birthdate and email are never shown to other students. StudySwap never asks for a phone number, address or location.
- **Security Rules enforce all of this on the server**, so a student can't read or change data they shouldn't, even by editing the app's code.

## Smart details

- **Same school, same name:** "plano west hs", "PLANO WEST H.S." and "Plano West High" all match the same school. Typos get a "Did you mean…?" School lists cover public middle and high schools in every state (free government data).
- **Topic autocorrect:** "bio" becomes Biology and "fwench" asks "Did you mean French?". Each topic has a level (middle school, high school, AP, college).
- **Grade levels:** every student picks their grade (6th to 12th, Freshman to Graduate), so matches are never vague.
- **No AI needed:** everything runs on clear rules you can check.

## Tech

| Part | What we use |
|---|---|
| Front end | Plain HTML, CSS and JavaScript (no framework), works on phones, tablets and laptops, with dark mode and accessibility settings |
| Sign-in | Firebase Authentication (email + password or Google, email verification) |
| Database | Cloud Firestore with detailed Security Rules (`firestore.rules`) |
| Calls | Browser-to-browser audio (WebRTC), set up through Firestore |
| Hosting | Firebase Hosting |
| Cost | **$0.** Firebase free (Spark) plan only: no paid services, no Cloud Functions |

## Where things are in the code

| What | File |
|---|---|
| Mutual matching and the "why you matched" text | `public/js/requests.js` (`matchKind`, `matchReason`), `public/js/home.js` (`matchesForPost`) |
| Same school, same name | `public/js/school-match.js`, school lists built by `scripts/build-schools.py` |
| Topic autocorrect | `public/js/topic-check.js`, `public/js/spelling.js` |
| Chat safety (text and links only) | `public/js/chat-safety.js`, `public/js/text-safety.js` |
| Audio calls with screen share (WebRTC) | `public/js/calls.js`, `public/js/call-ui.js` |
| Reports, suspensions and the admin page | `public/js/admin.js`, `public/admin.html` |
| Who can read and write what | `firestore.rules` |
| Product spec | `docs/spec.md` |

## How it's tested

- **52 automatic Security Rules tests** (`tests/rules/rules.test.js`) run against the Firebase emulator, a fake database on your own computer. They check, for example, that students at another school stay hidden unless both picked "Anywhere", a connection request with a fake name is refused, a blocked pair can't message, nobody can edit or delete the other person's messages, and calls to another school are refused. Setup: [tests/rules/README.md](tests/rules/README.md). Run: `npm run test:rules`.
- A hand-run checklist for the parts that need two real people (sign-up, swaps, chat, calls): [docs/testing-checklist.md](docs/testing-checklist.md).

## Run it yourself

1. Install [Node.js](https://nodejs.org) and the Firebase CLI: `npm install -g firebase-tools`
2. Clone the repo and sign in: `firebase login`
3. Start it locally: `firebase serve --only hosting`, then open the address it prints (it uses the real Firebase project)
4. Deploy (project owners only): `firebase deploy --only firestore:rules,hosting`

Rebuild the school lists (about once a year): `python3 scripts/build-schools.py` (Windows: `py scripts/build-schools.py`).

## Team

Built by two high school students in Texas, one on a Mac and one on Windows, with every change going through a GitHub pull request reviewed by the other person.
