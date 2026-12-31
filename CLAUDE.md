# StudySwap

Peer-to-peer study app built on mutual swaps. Students post a swap ("I need help with quadratics; I can help with factoring and biology"), StudySwap suggests classmates who fit both ways, one accepts, and they study together. Full spec: docs/spec.md (source of truth).

## Product rules (from Spec v0.1, do not break these)
- Lead with mutual swap posts, not profile browsing. Every post lists what you need help with AND what you can help with in return.
- Only suggest mutual swaps (both people can help each other), from swap posts or profile topics. No one-way "ask for help" / "offer to help".
- Open sign-up (no invite code) for middle school, high school, and college students. Students are matched within their own school by default ("Only my school"). A student can turn on "Anywhere" in Settings > Privacy; students at different schools only see each other when BOTH turned it on, are at the same level (middle school, high school or college) and live in the same country (US for now). Calls stay between students at the same school.
- 13+ only.
- Chat is restricted: text and links only, no file uploads in the MVP. Exception: audio calls with screen sharing between accepted connections (no camera video, never recorded, Report on the call, 1-5 star rating after). Calls ring only when the other person has StudySwap open. Calls can be scheduled: weekly free times (connections only) + invites the other person accepts; reminders only while the app is open.
- Matching is transparent and rule-based. No fake match percentages. Explain why someone matched.
- Include feedback in the MVP.
- No AI dependence in the MVP.
- Cut for now: study rooms, groups, gamification, trust scores, adaptive weights, AI study assistant.
- Include block/report and basic moderation, since users may be minors.

## Tech and budget
- Backend: Firebase (Authentication + Firestore). Free Spark plan only.
- Do NOT use Cloud Functions or any paid service.
- Everything must stay at $0.
- Write Firestore Security Rules early. Users may only read and write what they should.
- Secrets and config go in .env files that are in .gitignore. Never commit them.

## Team workflow
- Two people, each with their own Claude Code and their own clone of the repo (one Mac, one Windows).
- Never commit directly to main. Make a branch, commit, push, and open a pull request. The other person reviews and merges.
- Run `git checkout main` and `git pull` before starting a new branch.
- One task per branch. Keep pull requests small.
- Don't use paths that only work on one OS. Use forward slashes in code.

## How to work with us
- We are beginners. Explain what you change in plain language.
- For anything bigger than a small change, show a short plan first and wait for approval.
- Build the thinnest working slice first: sign up/log in -> post a help request -> see a list of requests.
- Don't add features that aren't in the spec without asking.
- At the end of a session, update docs/progress.md.
