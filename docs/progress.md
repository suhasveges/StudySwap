# StudySwap Progress

Update this at the end of every work session, then commit it.

## Done
- Repo created on GitHub (private), both collaborators added
- Product Spec v0.1 added as docs/spec.md
- Git + pull request workflow tested end to end

- Firebase project created (Spark plan), Hosting placeholder page deployed via PR
- Project CLAUDE.md and progress log added

- UI draft remade from the master prompt (desktop only, nothing wired up): Home, Ask for help, Chat, Profile in public/, shared styles in public/css/styles.css. Sidebar layout, smooth page transitions (transitions-dev skill), darker teals for readable contrast

## In progress
- UI draft on branch feat/ui-draft, not committed yet, awaiting approval
- Full reference: docs/project-overview.md

## Known draft limits
- The sidebar is copied into all 4 pages. Changing it means editing 4 files (fix later with a shared component)
- Chat opens at the oldest message, not the newest (needs JavaScript)
- The Firebase config script was removed from index.html. Recover it from commit 92b254b or the Firebase console when we wire things up

## Next
- Approve UI draft, commit, open PR (then deploy only after approval)
- Phone layout (skipped for this draft)
- Write Firestore Security Rules (first version)
- First slice: sign up/log in -> post a help request -> see a list of requests

## Decisions
- Backend: Firebase Auth + Firestore, free plan only
- Frontend for now: plain HTML and CSS, no framework, no build step
- Design: calm light mode, one teal accent, Hanken Grotesk, desktop sidebar layout (see docs/ui-master-prompt.md)

## Open questions / blockers
- Spec still describes Supabase/Postgres/RLS; we use Firebase. Needs updating
- Keep or remove Firebase Analytics (spec says no individual tracking)?
- Which school and first course? Who reviews reports?
- Self-host the font instead of loading it from Google Fonts?
- Add .playwright-mcp/ (screenshot folder) to .gitignore?
