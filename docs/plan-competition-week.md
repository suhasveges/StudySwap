# Plan: competition week (from 2026-11-10)

Status: **waiting for approval** (owner hasn't said go yet). Submission is due around this week. No judge is expected to use the live app. What gets submitted (video, slides, link) is still unknown: check the competition rules.

## Decisions made (2026-11-10)
- School names: **A + B** (Texas school list + same school, same name)
- Demo: **real accounts** (owner, teammate, friends in one school). No made-up data
- Reports: **admin page** (built 2026-11-11; chat reports keep a copy of the last 10 messages; Suspend = suspended/{uid})
- Topic autocorrect: done, PR #55 (deployed to the live site from the branch, needs merge)

## Order
1. Schools (Plan 1). Real users need this most
2. Admin page (Plan 2)
3. Quick: fix docs/spec.md (still says Supabase, we use Firebase) + README as a pitch
4. Owner: real accounts in one school for the demo; check what the competition wants submitted

Later, smaller: decide on Firebase Analytics (spec says no individual tracking), free Lighthouse check in Chrome, test with a few classmates, Security Rules checklist with two accounts (automatic emulator tests after the competition; they need Java installed).

## Plan 1: School names (branch `feat/school-list`, about 1 day)

**BUILT 2026-11-12** (PR after #60): list = 3,929 schools, matcher in js/school-match.js. Close spellings are only suggested, never merged silently (Plano East vs Plano West). Also 2026-11-12: sign-up is US-only and asks for a required grade (PR #60).

Problem: middle/high school students type their school freely and data/schools.json is empty. The app matches on the exact school name (about 15 places in code + rules), so "Plano West HS" and "Plano West Senior High School" never see each other.

**A. Fill the Texas school list**
- Free source: Urban Institute Education Data API (repackages the government NCES list), no key. Tested: about 4,000 open Texas public middle, high and K-12 schools
  (`https://educationdata.urban.org/api/v1/schools/ccd/directory/2022/?fips=48&school_level=2`, levels 2 middle, 3 high, 4 other)
- `scripts/build-schools.py` downloads them and writes public/data/schools.json (format `{"US": [names]}`, about 150 KB, only loads on the sign-up school step). Re-run yearly
- Tidy names: `DRIPPING SPRINGS H S` -> Dripping Springs High School, `DANFORTH J H` -> Danforth Junior High
- Same name in two cities: add the city, "Lincoln High School (Dallas)"
- Private schools aren't in this data: they type their own (B keeps them consistent)

**B. Same school, same name**
- Compare typed names ignoring endings/short forms ("plano west hs" = "Plano West Senior High" = "PLANO WEST H.S.")
- Matches a list school: "Did you mean ...?" (same style as the topic box, reuse topic-check.js ideas)
- Not on the list: save one standard form ("plano west hs" -> Plano West High School)
- **No Security Rules change needed**
- Limits: existing accounts keep their saved school name (only test accounts now). Texas only for the list

## Plan 2: Admin page (branch `feat/admin-page`) — BUILT 2026-11-11, live, PR open

- Admin = an `admins/{uid}` record the owner adds by hand in the Firebase console. Rules check it, nobody can make themselves admin
- `admin.html` (sidebar link only for admins):
  1. Reports, newest first: reporter, reported person, reason, note, time. Buttons: Resolve, Dismiss, Suspend user
  2. Call ratings with notes and the average

Two choices inside (proposed, not yet approved):

| Question | Docs say | Other option | Proposed |
|---|---|---|---|
| Seeing a reported chat message | Only the two people in a chat can read it | Admins read all chats | Save a copy of only the reported message inside the report |
| What Suspend does | Nothing (block is user to user) | Only mark reports resolved | `suspended/{uid}` record; rules lock that account out with a one-line check in hasAccount(). Free, no Cloud Functions |

- Spec says "you or a trusted adult/teacher" reviews reports: a teacher can be added as an admin the same way
- Rules changes: admins read/update reports and read call ratings; reports get an optional message copy; suspended accounts blocked. **Deploy rules only after owner OK**
