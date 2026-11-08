# StudySwap UI master prompt

Read this before building or changing any StudySwap screen. It follows docs/spec.md (sections K, L, M, O, P), which is the source of truth.

## Who and what
- Users: high school students, 13+, in one school, in 1-2 shared courses. Many are minors.
- Main job: a student is stuck, asks for help in under a minute, and sees who can help and why.
- Feeling: calm, clear, trustworthy. Closer to a good school notebook than a game or a social feed.

## Hard product rules (never break)
- Lead with the help request. Not profiles, not browsing.
- No fake match percentages. Every match shows a plain-language reason.
- No file uploads, no images in chat. Text notes and links only.
- Every person card has a way to report and block.
- Show only display name and grade. No location, no phone. Optional profile photo (decided 2026-11-07): the owner crops it in the browser and chooses who sees it (class or connections only); everyone else sees colored initials. No other images.
- Not in the spec, so not in the UI: groups, study rooms, badges, streaks, leaderboards, trust scores, AI assistant, resources library, scheduled sessions (P1).
- Every list needs a loading, empty, and error state.

## Behavior rule for drafts
- Nothing is functional until the user says so. No click handlers, no form submits, no Firebase reads or writes from the UI.
- Buttons are real `<button type="button">` elements so the markup is ready to wire up later.

## Tokens (define once in `:root`, use everywhere)
- Light mode first. Dark mode comes later; keep colors as variables so it can be added without rewrites.
- Color: background #F7F9FA, surface #FFFFFF, text #17212B, secondary #64748B, muted #94A3B8, border #E5EAF0, accent #0F9F92, hover #0B887E, soft teal #E8F6F4, deadline amber text #8A4B0B on #FBEFD9.
- Contrast-safe teals: white text on #0F9F92 fails AA (about 3.3:1). Use `--accent-strong` #0B7F75 for button backgrounds and `--accent-ink` #0A6F67 for teal text. Keep #0F9F92 for borders, dots, and accents only.
- One accent color. Amber appears only for deadlines.
- Type: one family, Hanken Grotesk (400, 500, 600, 700), system sans-serif as fallback. Scale 14 / 16 / 20 / 28 / 40. Body line length under 70 characters.
- Spacing: 8px grid. Radius: 12px cards, 8px buttons and inputs. Small tags may be 6px. Not everything is a pill.
- Borders are 1px lines. No heavy shadows. No gradients, no glass, no glow.
- Contrast: WCAG AA at minimum. Visible keyboard focus on everything clickable. Tap targets at least 44px.
- Motion: 150-250ms, transform and opacity only. Page changes use a cross-fade (CSS view transitions). One short staggered reveal on the page title only, nothing else animates on load. Hover lift only on request cards you can act on. Respect prefers-reduced-motion.

## Layout
- Desktop: sticky 240px left sidebar (wordmark, Home, Ask for help, Chat, Profile, the user at the bottom). Main area plus a right column for context (helpers, notes, preview).
- Mobile: later. Plan is one column and a bottom tab bar with the same four tabs.
- Content is left aligned. Max width about 1080px.

## Voice
- Plain verbs, sentence case, written to the student. "Ask for help", not "Submit". The same action keeps the same name everywhere.
- Errors say what happened and what to do. Empty states invite an action. No apologies, no hype.

## AI-slop checklist (fail the draft if any are true)
- Gradient banner, glowing blue hero, or mascot illustration.
- Same rounded card with the same shadow on everything.
- Tracked-out ALL-CAPS labels, labels with arrows, or meta text strung together with middle dots.
- Decorative icons on every row, emoji as icons, stock avatars.
- A headline with one word picked out in a different color or italic.
- Numbers or percentages that imply precision we do not have.
- Placeholder copy like "Empowering peer learning" or "Unlock your potential".
- Fade-and-slide-up on every section, hover lift on every card.
- Features the spec cut.

## Before showing the user anything
1. Check phone width (about 390px) and laptop width.
2. Tab through the page: focus is visible and the order makes sense.
3. Run the web-design-guidelines skill on the file.
4. Show a draft first. Publish (Firebase deploy) only after approval.
