# StudySwap Product Specification (v0.1)

Prepared October 6, 2026 | Status: awaiting approval before any code is written
Updated November 6, 2026: open sign-up for middle school, high school and college students (see "Changes since v0.1")
Updated November 7, 2026: swaps only, no one-way help requests (see "Swaps only")

Platform pricing below was checked against current sources; everything else is original design. Several recommendations differ from the original brief, and those come first because they change the rest of the spec.

## Swaps only (November 7, 2026)

The team decided StudySwap is about **mutual swaps** only:

- **No one-way help.** "Ask for help" and "Offer to help" are removed.
- **Swap posts.** Every post says what you need help with (one topic) AND every topic you can help with in return (1 to 8, required each time; pre-filled from your profile). Optional course, deadline, details.
- **Only mutual suggestions.** A classmate is suggested only when you can help with something they need AND they can help with something you need. Matches come from their open swap posts (shown first, "Accept swap") or from the topics on their profile ("Suggest swap"; respects "Suggest me for swaps" and the privacy of wanted topics).
- Every suggestion explains both directions in plain words. No scores.
- Where older text below talks about help requests, one-way helpers, or "help-request mode", this section wins.

## Changes since v0.1 (November 6, 2026)

The team decided to open sign-up instead of starting invite-only:

- **Who can join:** anyone 13 or older who is in middle school, high school, or college. There is no maximum age.
- **No invite code.** Students sign up on their own and choose their school during sign-up.
- **Sign-up steps:** (1) first name, last name, email, password (country is always United States: StudySwap is US-only for now); (2) birthdate, which must make them 13+ today; (3) level of study (middle school, high school, college) and a required grade (6th-8th, 9th-12th, or Freshman/Sophomore/Junior/Senior/Graduate); (4) school. College students must pick their college from the US list (free public university list, stored in `public/data/universities.json`). Middle and high school students pick their state, then pick from our own list (`public/data/schools/XX.json`: about 43,600 open public middle/high schools in all 50 states + DC from the free NCES data, built by `scripts/build-schools.py`; a name used in more than one place gets "(City, ST)") or type their school's full name. Names written differently count as the same school ("plano west hs" = Plano West Senior High School); close spellings get a "Did you mean ...?" the student must answer; names not on the list are saved in one standard spelling plus the state, e.g. "St Marks School of Texas (TX)" (`public/js/school-match.js`). Then email verification.
- **Every page needs an account.** Signed-out visitors are sent to the welcome page.
- **Birthdate:** the full date is stored (not just the year), so we can check age reliably. It is private: only the account owner can read it.
- **Matching is scoped to your school by default:** "Where to find swaps" in Settings > Privacy is "Only my school" by default. A student can turn on "Anywhere": students at different schools only see each other when BOTH turned it on, are at the same level (middle school, high school, college) and live in the same country (US for now). Swaps from another school show the school name. Calls stay between students at the same school. Firestore Security Rules enforce this (`anywhereMatch` in `firestore.rules`, tested in `tests/rules/`).

Sections below are updated to match. Where older text still says "invite-only", this section wins.

## Where this spec disagrees with the brief

- **Lead with help requests, not profile browsing.** The origin story is "I have a test tomorrow and don't get this." That is an urgent, specific request, not a browsing session. The core loop: post "I need help with quadratics, test Friday" → StudySwap finds the 3 best helpers → one accepts → you study. Profiles, strengths, and swap matching feed that loop.
- **Cold start is the biggest product risk.** Matching only works if several students share your course and are on the app. Launch with open sign-up, match within each school by default, and focus early promotion on one or two schools so each has enough students. Students who both opt in to "Anywhere" can also swap with students at their level at other US schools, so a student who is the only one at their school can still find swaps.
- **Direct messaging between students, many of them minors, is the biggest safety risk.** With a $0 budget there is no moderation team, so the MVP chat must be heavily restricted (see Moderation).
- **File uploads should wait.** Uploads bring copyright problems, malware, inappropriate images, and storage limits. For the MVP, share text notes and links only.
  - Exception (decided 2026-11-07): an optional **profile photo**. It is cropped and shrunk in the browser to a 256 x 256 JPEG and saved in Firestore (no Firebase Storage, stays $0). The owner chooses who sees it (class, or only connections; default connections). Others see colored initials. It can be reported ("Inappropriate profile photo") and removed by the owner or an admin in the Firebase console. Chat stays text only.
  - Exception (decided 2026-11-07, owner): **audio calls with screen sharing** inside a chat, between accepted connections only. Built with WebRTC: Firestore only carries the start-up handshake, the sound and screen go directly between the two browsers (no Cloud Functions, no paid relay, stays $0). Rules: no camera video; never recorded; a call only rings if the other person has StudySwap open (otherwise a "Missed call" note in the chat); one person shares their screen at a time (computers only, phone browsers can't); Report button on the call; blocking or removing the connection ends the call at once; 1 to 5 star rating (+ optional note) after each call, readable only by admins. Known limit: without a paid relay ("TURN") server, some strict networks (often school Wi-Fi) can't connect.
  - Added (decided 2026-11-07, owner, moved up from P1): **scheduling calls**. Each student can mark their usual weekly free times (half-hour blocks, 7 AM to 11 PM, in their own time zone; only accepted connections can see them). In a chat, a calendar shows the next 14 days with the times both people are free highlighted; one sends an invite (30, 45, 60 or 90 minutes, optional topic), the other accepts or declines, either can cancel. Blocking or removing the connection cancels invites. Reminders only while StudySwap is open (5 minutes before, and "Call now" for the person who sent the invite at the start time); no email or push, since those need a paid server. Matching does not use free times yet.
- **Cut for now:** study rooms, groups, gamification, trust scores, adaptive weights, the AI study assistant, diagnostics, and public material discovery. Each is a product on its own.
- **Drop the "94% match" number.** It implies precision that self-reported data cannot support. Use labels like "Can help you with 2 topics" and "You can help them with 1."

## A. Product vision

StudySwap becomes the place a student goes when class explanations fail and a peer could fix it in 20 minutes. Long term, it holds the best student-written explanations of concepts, matched to how each learner thinks. "Explain It Your Way" is the long-term flagship; it needs content and users first, so it is P2.

## B. Core problem

Students often leave class with gaps in specific concepts. Peers could fill those gaps, but students do not know who understands what, and nothing makes asking low-risk.

## C. Target users

- **First:** middle school, high school, and college students (13+), matched within their own school by default (or, if both students turn on "Anywhere", with students at the same level at other US schools).
- **Two roles, same person:** seekers (stuck now) and helpers (strong on a topic).
- **Not yet:** teachers, parents.

## D. Unique value proposition

| Competitor | What it lacks that StudySwap has |
| --- | --- |
| Discord / group chats | Nobody knows who understands what; no structure around concepts |
| Traditional tutoring | Costs money, scheduling friction, tutor is not a peer |
| AI tutors | One explanation style, no human who took your class |
| Quizlet-style tools | Content, not people |
| Social networks | Optimized for attention, not learning |

The real differentiator is concept-level matching with reciprocity, inside a trusted class context.

## E. Core user journey

- Sign up in steps: basic info → birthdate (13+ gate) → level of study → school, then email verification
- Pick classes at their school (no invite code)
- Mark topic levels (strong / okay / struggling) for 1–2 courses
- Dashboard shows "People who can help you" and "People you can help"
- Post a help request or send a swap request (capped)
- Other student accepts → limited chat opens
- They study (off-platform is fine at first)
- Both rate: "Did this help?"
- Feedback adjusts future ranking

**Failure branches:** No helpers yet → empty state with "invite a classmate." Request declined → auto-suggest the next helper. Helper overloaded → request cap.

## F. MVP (P0 only)

- Auth, multi-step sign-up, profile, class join (no code)
- Curated topics for 1–2 courses, with self-rated levels
- Rule-based matching with plain-language explanations
- Help requests and swap requests (limited pending)
- Accept/decline, block, report
- Restricted text chat after mutual accept
- Text/link notes (no uploads)
- Dashboard and in-app notifications
- Post-session feedback (one question, thumbs up/down)

Feedback moved into P0 because it is the only signal that tells you whether matching works.

## G. Feature roadmap

| Priority | Features |
| --- | --- |
| P0 | Everything in the MVP above |
| P1 | Study sessions with scheduling (call scheduling done early, Nov 2026), availability matching, search, goals/test dates, email notifications, file uploads (after a safety review) |
| P2 | Diagnostics, study plans, AI explanation assistant, "Explain It Your Way," small groups, material library |
| P3 | Mobile app, school/teacher integration, calendar sync, voice/video, learned recommendation models |

## H. Database architecture (initial)

Postgres via Supabase. Every table gets row-level security (RLS).

| Table | Purpose | Key fields |
| --- | --- | --- |
| profiles | Public student card | id (= auth user), display_name, grade, avatar_key, bio, age_confirmed_13plus |
| users (private) | Sign-up info, owner-only | id (= auth user), first_name, last_name, country (US), birthdate, level (middle/high/college), grade, school, school_from_list |
| schools / classes | Scoped communities | id, name, country, level, school_id |
| enrollments | Who is in which class | user_id, class_id (unique pair) |
| topics | Curated topic list per class | id, class_id, name, order |
| topic_levels | Strengths/weaknesses | user_id, topic_id, level (0–3), source (self/confirmed), updated_at; unique (user, topic) |
| help_requests | Urgent need | id, requester_id, topic_id, note, due_at, status |
| connections | Friend/swap relationship | id, requester_id, addressee_id, status (pending/accepted/declined), origin (request/swap) |
| blocks | Safety | blocker_id, blocked_id |
| reports | Moderation queue | id, reporter_id, target_type, target_id, reason, status |
| conversations / messages | Restricted chat | Conversation tied to an accepted connection; message body, sent_at |
| notes | Text/link materials | owner_id, topic_id, body/url, visibility |
| notifications | In-app alerts | user_id, type, ref_id, read_at |
| session_feedback | Learning signal | connection_id, rater_id, helped (bool), optional tag |

**Indexes:** topic_levels(topic_id, level); enrollments(class_id); connections(addressee_id, status); messages(conversation_id, sent_at).

**Security rule of thumb:** a user can read only their own private rows and only the public profile fields of classmates; chat is readable only by the two participants; blocked users cannot see or message each other.

## I. Matchmaking algorithm (v1, transparent)

Hard filters first: same class, not blocked, not already connected, active in the last 14 days, under the helper's pending-request cap.

Levels: 0 = lost, 1 = struggling, 2 = okay, 3 = strong.

Directional value (A helps B): sum over shared topics where A ≥ 3 and B ≤ 1, weighted by gap size and doubled for topics tied to B's upcoming test or open help request, capped at the top 3 topics so no one wins by volume.

Score = 50% A→B coverage + 25% B→A coverage (reciprocity) + 10% urgency + 10% availability overlap + 5% freshness/tie-break.

- In help-request mode, only A→B counts; reciprocity is a bonus, not a requirement.
- In swap mode, mutual matches rank above one-way ones.
- A helper load cap (e.g., 3 open requests) prevents your best student from being buried.
- v2 blends in feedback (the "helped" rate per topic). Adaptive weights come later, once there is real data.
- Every result carries an explanation generated from a template (not an LLM) listing the overlapping topics.

The weights differ from the brief's example because relevance to the specific need matters more than general compatibility. Treat all numbers as starting guesses to tune.

## J. AI architecture

Algorithms beat AI for: matching, ranking, filtering, rate limits, blocklists.

AI genuinely helps with (P2): explaining a concept in several styles, generating practice questions, summarizing session notes, and flagging abusive text as a first pass for human review.

MVP AI usage: none required. That keeps costs at $0 and avoids rate-limit surprises.

When AI is added: Frontend → backend function → AI service layer → provider, so models can be swapped. Verify free-tier model limits and terms at that time, and never send students' personal details to a model provider.

## K. UI/UX architecture

Screens: Welcome (Sign up / Sign in) → Sign-up steps (basic info, birthdate/age gate, level, school) → Verify email → Join class → Onboarding (topic rating, progressive, about 2 minutes) → Dashboard ("Need help now" button, People who can help, People you can help, Requests) → Match detail with explanation → Request composer → Chat → Notes → Profile/Privacy → Settings → Report/Block flows.

On mobile, use a bottom tab bar (Home, Help, Chat, Profile). Every list needs loading, empty, and error states.

## L. Design system

Friendly but credible: one accent color, a neutral base, a single geometric or humanist sans-serif plus a legible body font, an 8px spacing grid, 12px card radius (not everything pill-shaped), thin borders over heavy shadows, WCAG AA contrast. Define tokens once (colors, type scale, spacing, radius) and have every component use them. Skip gradients and glass effects.

## M. Animation system

Short and purposeful: 150–250 ms ease-out. Use it for match-card entrance (fade + 8px rise, staggered), request accept/decline feedback, modal and dropdown transitions, skeleton loaders, and toast success states. Animate only transform and opacity. Honor prefers-reduced-motion. Use CSS first; add an open-source library such as Motion only if needed.

## N. Security

Top risks for an AI-generated app: misconfigured row-level security (the most common data leak in AI-built Supabase apps), secrets in frontend code, missing server-side validation, and IDOR (guessing another user's ID).

- RLS on every table, with tests
- Only the public anon key in the client; all privileged logic in server functions
- Input validation and rate limiting on requests/messages
- Reputable auth (Supabase Auth); never roll your own
- Keep dependencies updated
- Before launch, run a "can user A read user B's private data?" test

## O. Student privacy

- 13+ only; collect the full birthdate (decided Nov 6, 2026) and keep it private to the account owner
- No phone, address, or exact location; show display name and grade only
- Profile visibility limited to the same class
- Account and data deletion in-app
- No analytics that track individuals; no ads, no selling data
- Write a short, plain privacy policy; parents and schools will ask what you collect

Not legal advice: COPPA applies to data from children under 13, which is why 13+ is a sound MVP choice. Some US states, Texas included, have their own rules for minors online. If a school ever adopts StudySwap, FERPA requirements come into play. Get a qualified review before any public launch. A school-run pilot with the teacher's blessing is also safer than open signups. We chose open sign-up anyway (Nov 6, 2026), which makes block/report and fast review of reports even more important.

## P. Moderation (initial)

- Report on every profile, message, and note, feeding the reports table
- Chat only after mutual accept; text only; no images; links blocked or stripped; rate-limited
- Audio calls (+ screen sharing) only between accepted connections; Report on the call; block ends the call; never recorded; no camera
- Block is instant and hides both users from each other
- Basic word filter for obvious abuse, as a flag for review and never the sole defense
- You (or a trusted adult/teacher) review reports in a simple admin view

Honest warning: if you cannot commit to reviewing reports within a day, keep StudySwap small (one or two schools) until you have help. Add an "I need urgent help" contact path for anything involving safety.

## Q. $0 architecture

| Layer | Pick | Free-tier notes | Alternative / lock-in |
| --- | --- | --- | --- |
| UI generation | Lovable | Free plan gives 5 daily build credits, capped around 30 per month; credits are the scarcest resource | Replit or Claude-written code; output is standard React, low lock-in |
| DB + Auth + Realtime | Supabase | Generous free tier per background knowledge (500 MB DB, 50k monthly users, inactive projects can pause). Verify before relying on these numbers | Plain Postgres + other auth; moderate lock-in |
| Hosting | Cloudflare Pages / Vercel / Netlify | Free frontend hosting; verify limits at deploy time | Interchangeable |
| Email | Supabase default (verification only) | Heavily rate-limited; real email later needs an SMTP provider (verify free quotas then) | n/a |
| AI | None in MVP | Add a free-tier model API at P2 | Provider-swappable layer |
| Domain | Free *.lovable.app / *.pages.dev | Custom domain costs money | Skip until needed |

Honest limit: the platform is free, but building speed is capped by credits, not money.

## R. Base44 vs Lovable vs Replit

- **Base44:** the free plan gives 25 message credits and 100 integration credits per month, with a 5-credit daily message cap. Integration credits are consumed when your users interact with the live app, so a classroom pilot could exhaust them quickly. Its docs also appear to list GitHub integration under paid plans (read from a snippet; verify). Skip it.
- **Replit:** the free Starter plan offers free daily agent credits, one published app, and limited compute, with a built-in database. Good as a backup for backend debugging, not as the primary tool.
- **Lovable:** best polish per credit, and Supabase is its natural backend. Caveat: sources disagree on free-plan details (one says free projects are public only, with no custom domain or code download; another says private projects are included). Check in the app, especially GitHub sync, before committing.

### Options compared

| Option | Pros | Cons | Cost / Complexity |
| --- | --- | --- | --- |
| A: Lovable + Supabase (recommended) | Fastest UI, low lock-in | Tight credits | $0 / medium |
| B: Replit only | One environment | Weaker UI polish, one published app | $0 / medium |
| C: Claude-written code + free hosting | No credit cap, you learn the code | More setup | $0 / higher |

Recommendation: A, with C as the escape hatch if credits or GitHub sync block you. Schema, RLS rules, and prompts are designed in chat so each Lovable credit is spent on a precise, tested instruction.

## S. Testing strategy

Per-feature checklists: matching (complementary pair, no overlap, blocked, duplicates, ties, empty class), accounts (signup, wrong password, reset, deletion), chat (blocked, deleted user, offline), and security tests (user A cannot read user B's data). Plus mobile and keyboard checks, and a real session with 5 classmates before widening access.

## T. Deployment

Git/GitHub from day one → deploy from the repo → environment variables set in the host dashboard (never committed) → HTTPS automatic → rollback by redeploying a prior commit. Launch invite-only for one class.

## U. Future opportunities

Explain It Your Way, topic mastery profiles, teacher dashboards (anonymous class-gap insights), study-group formation, calendar sync, school partnerships.

## V. Biggest risks

- Child-safety incident from chat (mitigate: restrictions, 13+, review habit)
- Too few users per class (mitigate: single-class launch)
- Dishonest or inaccurate self-ratings (mitigate: feedback loop, confirmation)
- RLS/data leak (mitigate: test before launch)
- Free-credit exhaustion stalls development
- Helper burnout and answer-giving drift (mitigate: load caps, explanation-first design)

## W. Competitive advantage

Not the tech, since anyone can copy matching. The moat is class-level density, trusted-context norms, and a feedback dataset of which students explain which concepts well. That only exists if StudySwap wins one school first.

## Complexity and first implementation

Trimmed MVP: medium complexity, roughly 8–12 weeks part-time if credits hold up.

Recommended first step: finalize the schema and RLS policy list, create the Supabase project, then write the first Lovable prompt covering auth, class join, and topic rating only.

## Decisions awaiting approval

Defaults unless changed:

- Help-request-first product
- Open sign-up for 13+ middle school, high school, and college students, no invite code (changed Nov 6, 2026)
- 13+ with text-only restricted chat and no uploads (plus audio calls with screen sharing, added Nov 7, 2026)
- Option A, with C as fallback
- No AI in the MVP

Also needed: which course and school to start with, so the first topic list can be defined.
