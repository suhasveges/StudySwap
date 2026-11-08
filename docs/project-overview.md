# StudySwap: project overview

Your reference for what StudySwap is, where it stands, what is wrong or risky, and what comes next. Last updated November 6, 2026.

Related files: docs/spec.md (source of truth for the product), docs/progress.md (session log), docs/ui-master-prompt.md (design rules), docs/later-skills.md (design tools to add later), CLAUDE.md (rules Claude follows in this repo).

## 1. What StudySwap is

A peer-to-peer study app for high school students. The core loop:

1. A student posts a help request: "I need help with quadratics, test Friday."
2. StudySwap finds the best classmates to help, using simple rules, and explains why each one matched.
3. One helper accepts. A restricted text chat opens.
4. They study together (off the app is fine at first).
5. Both answer one question: "Did this help?"

**Why it exists:** Students leave class with gaps in specific topics. Classmates could fill them, but nobody knows who understands what, and asking feels risky.

**Who it is for first:** Students 13 and older, in one school, in one or two shared courses (for example Algebra II). Not for teachers, parents, middle schoolers, or college students yet.

**What makes it different:** Matching by specific topic (not just by course), reciprocity (you help them too), and a trusted class context. It is not Discord (no structure), not paid tutoring (costs money), not an AI tutor (no human who took your class).

## 2. Goals

**Product goals**
- Get one real class using it and finding help in under a minute.
- Learn whether the matching actually works, using the thumbs up/down feedback.
- Keep students safe. Many users are minors.

**Project goals**
- Total cost stays at $0.
- You and your friend learn by building, with small pull requests and clear explanations.
- Build the thinnest working slice first: sign up or log in, post a help request, see a list of requests.

**Your bigger goal:** Become an AI engineer and land an AI internship. StudySwap is a real project to show for it. The MVP deliberately has no AI. AI features come later, once there are users and data.

## 3. Product rules (do not break)

- Lead with help requests, not profile browsing.
- Invite-only pilot: one school, 1-2 courses.
- 13+ only.
- Chat is restricted and text-only. No file uploads. Share text notes and links only. Exception (Nov 7, 2026): audio calls with screen sharing between connections (no camera, never recorded, Report on the call).
- Matching is rule-based and transparent. No fake match percentages. Always explain why someone matched.
- Feedback is in the MVP.
- No AI dependence in the MVP.
- Block and report plus basic moderation are required.
- Cut for now: study rooms, groups, gamification, trust scores, adaptive weights, the AI study assistant.
- Show only display name and grade. No phone, address, or location.

## 4. Tech and tools

| Piece | Choice |
| --- | --- |
| Backend | Firebase Authentication and Firestore, free Spark plan only |
| Hosting | Firebase Hosting (free). Project ID: studyswap-d0cd1 |
| Site URLs | https://studyswap-d0cd1.web.app and https://studyswap-d0cd1.firebaseapp.com (never opened or confirmed by us) |
| Front end | Plain HTML, CSS, and JavaScript in public/ (no framework yet) |
| Code sharing | GitHub, private repo, pull requests, the other person reviews and merges |
| Machines | You on a Mac, your friend on Windows. Use forward slashes in paths. |
| Not allowed | Cloud Functions or any paid service |
| Secrets | In .env files that are in .gitignore. Never commit them. |

## 5. How we work

- Never commit directly to main. Run `git checkout main` and `git pull`, make a branch, commit, push, open a pull request.
- One task per branch. Keep pull requests small.
- For anything bigger than a small change, Claude shows a short plan first and waits for approval.
- Do not add features that are not in the spec without asking.
- At the end of each session, update docs/progress.md.

## 6. Where things stand

**Done**
- GitHub repo, collaborators, and the pull request workflow
- Product spec v0.1
- Firebase project created, Hosting set up with a placeholder page
- Project CLAUDE.md and progress log
- (Not yet committed, branch feat/ui-draft) a calm light-mode UI draft of all four screens (Home, Ask for help, Chat, Profile), desktop only, with nothing wired up, plus the design master prompt and three design skills

**Not done yet**
- Sign up and log in
- Firestore data and Security Rules
- Posting and listing help requests
- Matching, chat, feedback, block and report
- Choosing the school and first course

## 7. Issues and risks

These are the things most likely to cause trouble. Biggest first.

**Safety and privacy**
1. **Chat with minors is the biggest risk.** With no moderation team, chat must stay text-only, restricted, and only after both people accept. If nobody can review reports within a day, keep the group small and known.
2. **No Firestore Security Rules exist yet.** The Firebase key in public/index.html is public by design, so the rules are the only thing protecting data. Write them early and test that user A cannot read user B's private data.
3. **Analytics.** The old page loaded Firebase with Analytics on. The UI draft removed that script (recover it from commit 92b254b). The spec says no analytics that track individuals, so decide whether to leave Analytics out when we wire Firebase back in.
4. **The font loads from Google Fonts.** That sends visitors' IP addresses to Google. Hosting the font file ourselves would avoid that.
5. **Legal.** 13+ avoids the COPPA rules for under-13s, but Texas has its own rules for minors online, and a school pilot raises FERPA. Get a qualified review before any public launch. A school-run pilot with a teacher's blessing is safer than open signups.

**Technical**
6. **The spec was written for Supabase, but we chose Firebase.** The spec (sections H, N, Q, R) talks about Postgres, row-level security, Supabase Auth, and Lovable. We use Firestore, Security Rules, Firebase Auth, and Claude-written code. The product ideas still hold, but the database design needs redoing as Firestore collections, and the spec should be updated to say so.
7. **No Cloud Functions means no trusted server code.** Anything the spec wants "on the server" has to be done another way: rate limits, helper caps (3 open requests), block enforcement, and request limits can only be enforced through Security Rules and careful data design. Some may not be fully enforceable. We should decide which ones we accept as limits.
8. **Matching without a server.** Matching runs in the browser, so it needs to read classmates' topic ratings. The rules must allow that without exposing private data. This needs a careful design before we build it.
9. **Free-tier limits.** Check the current Spark plan limits for Firestore reads and writes before the pilot. List pages that read too much can use up the daily quota.
10. **Email verification and password reset** need free sending that works. Firebase Auth handles basic ones, but check the limits.

**Product**
11. **Too few users per class.** Matching only works if several classmates are on the app. That is why the pilot is one class.
12. **Self-ratings can be wrong.** Students may over- or under-rate themselves. The feedback loop and later confirmation help.
13. **Helper burnout and answer-giving.** A great student can get buried in requests or end up just giving answers. Load caps and explanation-first design help.
14. **Decisions still open:** which school, which first course, and who reviews reports.

**Process**
15. **docs/progress.md is out of date.** It still lists Firebase setup as "next." Update it at the end of each session.
16. **Placeholder UI.** The live site is still the "Coming soon" page until the UI draft is approved and deployed.

## 8. Roadmap

**Now: thinnest working slice**
1. Approve the UI draft and open a pull request for it.
2. Write Firestore Security Rules (first version) and a plan for the collections.
3. Sign up and log in with email, with the 13+ confirmation and invite code.
4. Post a help request.
5. See a list of requests (loading, empty, and error states).

**Next: finish the MVP (P0)**
- Join a class by code, and rate topics for 1-2 courses
- Rule-based matching with a plain-language reason for each match
- Accept or decline, then restricted text chat
- Text and link notes
- Block and report, with a simple review view
- In-app notifications
- One-question feedback after a session
- Test with about 5 real classmates before widening access

**Later (P1)**
- Scheduling study sessions, availability matching, search
- Test dates and goals, email notifications
- File uploads, only after a safety review
- Dark mode and smooth transitions (see docs/later-skills.md)

**Much later (P2 and P3)**
- AI explanations ("Explain It Your Way"), practice questions, study plans, small groups, a notes library
- Mobile app, calendar sync, teacher or school tools, voice or video

**Future bets from the spec:** topic mastery profiles, anonymous class-gap insights for teachers, school partnerships. The long-term advantage is not the matching code, which anyone can copy. It is winning one school first, trusted norms, and data on which students explain which topics well.

## 9. Matching in one paragraph

Hard filters first: same class, not blocked, not already connected, active in the last 14 days, and the helper is under their cap. Then a score: 50% how much the helper covers what you need, 25% how much you can help them back, 10% urgency, 10% overlapping availability, 5% freshness. In help-request mode only the helper-to-you direction counts. Every result shows a reason from a template (not AI), such as "Strong at factoring, which is on your list." These weights are starting guesses to tune with real feedback.

## 10. Design in one paragraph

Calm and clean, light mode first. One teal accent, a cool neutral base, one font (Hanken Grotesk), an 8px spacing grid, 12px cards, thin borders, no gradients. Desktop first for now, with a left sidebar (Home, Ask for help, Chat, Profile) and a right column for context. Phone layout comes later. The memorable piece is the request written as a sentence with blanks. Full rules and the AI-slop checklist are in docs/ui-master-prompt.md.

## 11. Open questions for you and your friend

- Which school and which first course?
- Who reviews reports, and can they do it within a day?
- Keep or remove Firebase Analytics?
- Self-host the font?
- Update the spec to Firebase, or keep it as the original plan with a note?
- Who builds the sign-up slice, and who reviews?
