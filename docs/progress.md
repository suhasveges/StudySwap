# StudySwap Progress

Update this at the end of every work session, then commit it.

## Done
- Repo created on GitHub (private), both collaborators added
- Product Spec v0.1 added as docs/spec.md
- Git + pull request workflow tested end to end

- Firebase project created (Spark plan), Hosting placeholder page deployed via PR
- Project CLAUDE.md and progress log added

- UI draft v1: calm light mode, teal accent (save point: commit 05212e9)
- UI draft v2 "Energetic Blue" (2026-11-06): blue sidebar with a sliding yellow pill, blue banner on Home, Bricolage Grotesque headings + Hanken Grotesk body
  - Lively touches: 3D tilt cards with glare, flip cards on Profile, math doodles that drift with the mouse, cycling example topics in the Home ask box, fill-in-the-blank request form, typing dots in Chat, smooth page transitions
  - Works at phone, tablet, laptop and wide screens (checked at 390, 768, 1024, 1440, 1920 px). Phones get a bottom nav bar
  - Keyboard focus rings on everything; all motion turns off for people with "reduce motion" set
  - New favicon (the two-dot logo), shared JS in public/js/ui.js (visual only)
  - Still a draft: buttons do nothing, all people shown are sample data

- UI final draft (2026-11-06): yellow removed, blue + white only
  - Home rebuilt on a clean 12-column grid: ask banner, profile, 4 stat tiles, learning-hours bar chart (Week/Month toggle, hover tooltips), coming up, 3D skills roadmap (cubes on a tilting board, Algebra II/Biology toggle, click a topic for details), requests, helpers, your requests, time-by-subject donut, topics you could teach
  - Pages now fill wide screens; Profile no longer stops at 1100px
  - Pressing any button shows a small "Design draft" message instead of doing nothing silently
  - Fixed: duplicate "Algebra II test" in Coming up; doodles no longer sit behind the Ask button; squeezed cards between 1024 and 1199px
  - Checked at 390, 800, 1024, 1100, 1470, 1920 px, no sideways scrolling, no console errors, reduced motion respected

- UI final draft merged (PR #7) and deployed to Firebase Hosting

- Settings page (2026-11-06, branch feat/settings-ui): public/settings.html with 8 categories (Account, Profile, Privacy, Notifications, Appearance, Accessibility, Connections, Help & Support)
  - Really works now, saved in this browser only (localStorage, js/prefs.js): theme (match device / light / dark), playful effects on/off, text size (default / large / larger), reduce motion, higher contrast, stronger focus outlines, always underline links. Applies on every page
  - Dark mode added for the whole site (new color tokens in styles.css)
  - Preview only, waits for sign-in: everything in Account, Profile, Privacy, Notifications, Connections. Marked "Coming with sign-in"; buttons say nothing was saved/sent
  - Save/Cancel bar, "Discard changes?" when leaving, confirm dialogs, delete account needs typing DELETE, inline errors, keyboard friendly, phone layout (list then panel)
  - Privacy options limited to what Security Rules can enforce (class or connections only; "can help with" topics stay visible to class because matching needs them)
  - Settings link added to the sidebar on every page (5 tabs on phones); Profile header links to Settings
  - Checked at 390, 800, 1024, 1470, 1920 px in light and dark, default and larger text: no sideways scrolling, no text under 12px, no console errors


- Sign-up (2026-11-06, branch feat/signup)
  - New welcome page (public/welcome.html) with Sign up and Sign in. Sign in is NOT built yet (shows "coming soon")
  - Sign-up has 4 steps: (1) first name, last name, email, password (8+ chars), country/region; (2) birthdate, must be 13+ today, no max age; (3) level: middle school / high school / college; (4) school
  - School step: college students must pick from a list of ~10,000 universities (free MIT-licensed Hipo list, saved in public/data/universities.json). Middle/high school students can type their school's full name, with suggestions from public/data/schools.json (empty for now, add pilot schools there)
  - After sign-up: Firebase sends a verification email; the "Check your email" screen waits until it's verified
  - All 4 app pages now require a signed-in, verified account (public/js/auth-guard.js). Otherwise they send you to welcome.html. The pages themselves did not change
  - Profile saved to Firestore at users/{uid}: firstName, lastName, country, birthdate (full date), level, school, schoolFromList, createdAt
  - First Firestore Security Rules (firestore.rules): you can only read/write your own profile, every field is checked, the rules re-check 13+, birthdate can't be changed later, everything else is locked
  - Tested in a headless browser: redirect works, every step's errors show, under-13 is blocked, college must be picked from the list, high school accepts typed names, no sideways scroll at 390px, no console errors. The final "Create account" press was NOT tested against real Firebase yet (see below)
  - Spec and CLAUDE.md updated: open sign-up for middle/high/college, no invite code
  - Merged Settings into it; sign-in guard on Settings too; the sample "Alex M." becomes the signed-in person's name and level. Deployed to studyswap-d0cd1.web.app (2026-11-07)

- Sign in (2026-11-07, branch feat/signin, built on top of feat/signup)
  - Scope rule from the owner: a person's work is saved in their own account (Firestore, keyed by their user id, locked by Security Rules). Same account on any device
  - Sign in screen: "Continue with Google" (real Google account picker in a popup; falls back to a full-page redirect if popups are blocked) + email/password + "Forgot password?" (reset email)
  - Sign up step 1 has "Sign up with Google"
  - First-time Google users must still finish the sign-up steps (name prefilled from Google, then country, birthdate 13+, level, school). Under 13 or Cancel: the Google login is deleted, nothing kept
  - Pages now also require a finished profile (auth-guard.js), so nobody skips the 13+ step
  - Settings > Account > Sign out really signs you out (owner approved). The rest of Settings is still preview-only
  - Tested (headless browser, real Firebase, no server): wrong password message, forgot-password check, Google popup opens accounts.google.com, closing it shows a friendly message, no sideways scroll at 390px, no page errors. A full real Google sign-in needs a person, so the owner should try it

- Full review (2026-11-07, branch fix/full-review): tested every link and button on all 5 pages (39 buttons, all give feedback, all links work), every Settings switch/radio, save/cancel, dialogs, keyboard
  - Fixed: Settings form fields named like built-in browser features (matches, focus, text, links) were breaking form code; renamed
  - Fixed: on short or zoomed-in windows the bottom of the sidebar got cut off; the draft note now moves into the page and the sidebar scrolls if needed
  - "Settings disappeared on Ask for help" was the browser's old 1-hour saved copy (fixed by PR #9); the live page has the link

- Smoother clicks (2026-11-07, branch fix/smooth-nav): removed the page-to-page cross-fade. In Chrome it held the old page and snapshotted the whole screen on every click, which felt laggy on big displays (Zen/Firefox never ran it, so it felt fine there). Card entrance animation shortened (380ms, smaller stagger)
  - Tested in Firefox's engine (what Zen uses) on local and live: Settings link always visible at 6 sizes, through clicks and Back/Forward; every Settings tab shows; dark mode saves
  - If a browser ever shows an old page: Cmd + Shift + R once (copies saved before PR #9 could last up to an hour)

- Settings per account (2026-11-07, branch feat/account-prefs, on top of feat/signin)
  - Appearance + Accessibility settings now save to the account in Firestore at prefs/{uid} (owner-only rule, every value checked), and load on any device after sign-in
  - The device keeps a copy (localStorage) so pages draw in the right theme with no flash
  - First sign-in after this change: settings already on the device are copied into the account
  - Sign out resets the device to default settings, so the next person doesn't get yours
  - Needs the new rules deployed: `npx firebase-tools deploy --only firestore:rules`

- Settings refinement (2026-11-07, branch feat/settings-refine)
  - Cleaner: one card per section with thin dividers, one small "Preview" pill per section instead of repeated banners and tags
  - Quality of life: search settings (press /), Cmd/Ctrl+S saves, Esc cancels, "Saved just now" next to the title, dot on the category with unsaved changes, "Reset section", Undo on the saved message (Appearance/Accessibility)
  - Profile, LinkedIn/Instagram style: cover band (graph paper / notebook / plain) with overlapping avatar, headline, avatar color picker (initials only, no photo uploads), topics as round bubbles (solid ring = can help, dashed = wants help), live preview with "View as: Classmate / Connection" that follows the Privacy choices
  - Connections: Connected / Requests / Sent tabs with counts, search by name or course, cards with cover, shared courses, "how you know each other", mutual connections, Message + menu (Remove, Block, Report with confirm); requests with a ring around the avatar
  - Notifications: "Allow notifications" master switch mutes the rest (important notices stay on)
  - Password form folds away behind "Change password"; Help has a keyboard shortcuts list and a "why no profile photo" answer
  - Keeps the teammate's sign-in work: auth guard on the page and the real Sign out button. Wording changed from "until sign-in is ready" to "not connected to your account yet"
  - No follower counts, likes or scores (spec cuts gamification)
  - Tested in Chrome and Firefox engines: every feature, every button gives feedback, 6 screen sizes x light/dark x normal/larger text with no sideways scroll, no text under 12px, no errors

- 2026-11-07: Terms of Service (branch feat/terms), deployed to the live site
  - Page: public/terms.html (https://studyswap-d0cd1.web.app/terms.html). Not in any menu, only linked from sign-up and the popup; marked noindex
  - Only people with push access to the repo can change it. To make everyone agree again, bump TERMS_VERSION in public/js/terms.js and the "Version" line in terms.html
  - Sign-up: a required "I agree to the Terms of Service" checkbox on the last step. Profile saves termsVersion + termsAcceptedAt
  - Existing accounts: a popup on every signed-in page asks them to accept (Accept and continue, or Sign out; Escape doesn't close it)
  - Security rules: new accounts must include the terms; the accepted time must be the server's clock
  - Starter text written by Claude, not reviewed by a lawyer. Get it checked before a real launch (users may be minors)

- 2026-11-07: Privacy Policy (branch feat/privacy), deployed to the live site
  - Page: public/privacy.html (https://studyswap-d0cd1.web.app/privacy.html). Public (search engines may list it) so parents and schools can find it
  - Linked from: the sign-up checkbox ("I agree to the Terms ... and have read the Privacy Policy"), the terms popup, the welcome page footer (wide screens), Terms section 7, and Settings > Help (Read policy, plus a new Read terms row)
  - Describes what the app really does today; features not built yet (help requests, chat, notes, reports) are marked "as these features are added"
  - Says account deletion is by contacting the team until the Delete account button works

- 2026-11-07: contact emails (shlokckansara@gmail.com, suhasveges@gmail.com) added to the Terms of Service and Privacy Policy (branch feat/contact-email), deployed

- Real account info everywhere (2026-11-07, branch fix/real-account-info)
  - Settings > Account now shows your real name (in the name box), email, school, level and join date instead of the sample "Alex M." / alex.m@student.example.org / Sample High School
  - Email shows "Verified" (you can't get into the app without a verified email), so the "Not verified / Resend" sample was removed
  - "Grade 10" under your name (home card, profile, Ask preview) now shows your level; the "How classmates will see it" card on the Ask page shows your name
  - Filling the name box doesn't count as an unsaved change in Settings

- Review + real names (2026-11-07, branch fix/review-2)
  - The signed-in person's details now show everywhere: sidebar, headers, Home profile card, Profile page, Ask for help preview, and Settings (name box, email marked Verified, school, level, join date, profile preview initials). auth-guard.js fills anything marked data-me="..." and sends a "studyswap:me" event
  - Settings: sample bio/headline removed (placeholders instead); no false "unsaved changes" bar when your name loads
  - Phone bottom-bar labels raised to 12px; on tiny phones (under 360px) "Ask for help" reads "Ask"
  - Verify-email screen: Continue shows a message instead of freezing when offline
  - Full review, Chrome + Firefox engines: 6 pages (incl. welcome/sign-up) x 10 sizes (320 to 2560 px, plus a short window) x light/dark x normal/larger text: no errors, no broken files, no sideways scroll, no text under 12px, no unlabeled controls, no duplicate ids, no tiny tap targets
  - Live site is behind main until someone runs: npx firebase-tools deploy --only hosting,firestore:rules --project studyswap-d0cd1

- Part 1: Settings saves for real (2026-11-07, branch feat/settings-save, built on fix/review-2)
  - Account: change first/last name (updates the private record and public profile together), change password (re-enter current one; Google users are told they have no StudySwap password), email me a reset link, delete account (type DELETE + password or Google popup; deletes profiles, settings, prefs, users docs, then the login)
  - Profile: avatar color, cover, headline, bio, courses (free text now, any school), topics you can help with / want help with all save to Firestore
  - Privacy: who sees your profile details and wanted topics, helper suggestions, message-text-in-notifications all save; Notifications switches save
  - Profile page and the Home profile card show your real headline, bio, courses and topics
  - New Firestore data: profiles/{uid} (school can read), profileMore/{uid} and profileWants/{uid} (school can read only if you chose "My class"), settings/{uid} (owner only). Split into documents so Security Rules can really hide parts (Firestore can't hide single fields). Writes are owner-only, every field checked, school/name/level must match your private record. users/{uid} can now be deleted by its owner
  - Blocked list shows an honest empty state; blocking arrives with Part 3. Connections is still a preview
  - Tested with a stand-in Firebase running the real site code: full save/reload journey, privacy + notifications, offline error, name change, wrong/right password, reset link, delete account (all docs gone, login gone), Google-account path. Full layout review (7 pages x 10 sizes x light/dark x normal/larger, long text): clean, no errors
  - NOT yet tested against the real Firestore rules engine (the emulator needs Java, download was blocked). Deploy needs the rules: npx firebase-tools deploy --only hosting,firestore:rules --project studyswap-d0cd1

- Part 2: Help requests (2026-11-07, branch feat/help-requests, built on feat/settings-save)
  - Ask for help: editable topic / course / deadline / details, live preview, real "Who might help" (students at your school who listed the topic, with the reason), Post request saves to Firestore (requests/{id}); limit 5 open requests per person
  - Home: the banner box works (carries the topic to Ask for help); "Classmates who could use you" shows real open requests at your school, matches with your topics first; "Your requests" with Mark solved / Close / Reopen; "Who might help" for your latest request; "Topics you could teach" counts open requests per topic; "open requests" stat is real
  - Matching: plain rules, no scores: exact topic, one contains the other, or a shared word (plural endings ignored). Skips people who turned off "Suggest me as a helper"
  - Learning hours, Coming up, Skills roadmap, Time by subject and 3 stat tiles are tagged "Sample" (no real data source until study sessions are tracked)
  - Rules: requests readable by your school only, created only as yourself (name/level/school checked), only status can change, only by the owner; deleting your account deletes your requests
  - "Offer to help" and "Report" say they arrive with Part 3
  - Tested with stand-in Firebase: other schools and solved requests hidden, matching (incl. plural), banner hand-off, errors, post, solve/reopen, 5-request limit, offline. Full layout review with long text: clean

- Part 3: Connections, chat, block, report (2026-11-07, branch feat/connections, built on feat/help-requests)
  - "Offer to help" (Home) and "Ask" (next to suggested helpers on Home and Ask for help) send a study request; Settings > Connections shows Connected / Requests / Sent live, with Accept, Decline, Cancel, Remove, Block, Report; the sidebar count shows new requests
  - Chat: only accepted connections; live messages (Firestore listeners), opens at the newest message (fixes the old "opens at oldest" limit), Enter sends, Shift+Enter new line, text only up to 1000 characters
  - Block: instant, ends the connection and chat, hides both people from each other's requests, helpers, connections and chat; Security Rules stop connecting or messaging either way; unblock in Settings > Privacy
  - Report: reason required, optional note, optional "also block"; saved to reports/{id}, which nobody can read from the app (a trusted adult reviews them in the Firebase console)
  - Old messages stay hidden after remove + reconnect (rules only allow messages newer than the current connection)
  - Deleting your account also removes your connections and blocks (messages become unreadable since the connection is gone)
  - Tested with a stand-in Firebase as two students: offer, duplicate offer, decline, accept, chat both ways, empty message blocked, report (reason required), block (chat ends, hidden both ways), unblock, cancel. Full layout review incl. Chat with long text: clean
  - Still not tested in Firebase's real rules engine (needs Java). Open question: who at the school reviews reports, and how fast?

- Autosave (2026-11-07, branch feat/autosave-v2; rebuilds the important parts of the teammate's PR #25, which was closed because it was branched before Parts 1-3 and its data layout clashed)
  - No Save button: switches, choices and topic edits save right away; typing (name, headline, bio) saves about a second after you stop; switching sections, leaving or hiding the page sends anything waiting
  - Next to each section title: "Saving…", "Saved just now", "Couldn't save" (with a message; retries on the next change), "Not saved: fix the name", or "Couldn't load. Reload to edit."
  - A section only autosaves after its saved values have loaded, so an account is never overwritten with blanks (e.g. offline)
  - Reset section saves; Cmd/Ctrl+S just says settings save automatically
  - Removed: Save/Cancel bar, Discard changes?, unsaved dots, Undo
  - Rules: each topic/course must be 1 to 40 characters (per-item check from #25). All rules compile in Firebase's checker (deploy --only firestore:rules --dry-run), the first real compile check of the Parts 1-3 rules
  - Tested with stand-in Firebase: opening saves nothing, each kind of change saves at the right time, leaving mid-typing saves, bad name not saved, offline error then recovery, load failure overwrites nothing, Reset saves; Parts 1-3 journeys still pass; all pages clean at 4 sizes x light/dark
- 2026-11-07: Only real people on Home (branch feat/real-people-swap-matching)
  - Removed made-up classmates (Maya R., Leo C., Priya S., Sam K., Jordan) from the Skills roadmap and Coming up cards
  - Roadmap "Classmates strong at this" now lists real students at your school who listed that topic (and have "Suggest me as a helper" on), or says no one has yet
  - "Classmates who could use you" is now a two-way swap: a request shows only if it matches a topic you're good at AND the person listed a topic you want help with (your "want help with" topics or your open requests). Each card says both reasons
  - "Who might help" is unchanged (one way: people who listed the topic you asked about)
  - Removed every other made-up name: the "Alex M." / "AM" placeholders (now "You" until your real name loads), "Sam K." example in Settings > Account (now "First L."), and "Maya R." in the message-preview hint (now explains it without a name)

- 2026-11-07: Home redesign + real study time (branch feat/simple-home)
  - Home is easier to read: "Where do you want to go?" box (Get help / Help a classmate / My chats), no sample data anywhere
  - "Classmates who need help" shows every open request at your school: Swap (you help each other) first, then "You can tutor", then the rest
  - "My questions" lists classmates who could help right under each open question; plain buttons ("It's solved", "Close", "Ask again")
  - 3D Skills roadmap is back and real. I'm learning: your wanted topics + requests (solved / asked, waiting / not asked yet). I can teach: your topics and who is asking now
  - Study timer: Start studying (topic + getting help / helping), live clock, keeps running across refreshes and devices, stops on its own at 3 hours, Undo after saving
  - Learning hours (Week/Month bars) and Time by subject (donut) use your real sessions. Only you can see them
  - New Firestore data: timers/{uid} and sessions/{id}, owner-only. Rules check a session matches your timer and isn't longer than the real time (max 180 min). Deleting your account deletes them. Privacy Policy mentions study time
  - Tested with a stand-in Firebase (all features, offline, 3-hour stop, empty states, phone/tablet/laptop, light/dark). Rules compile in Firebase's checker but weren't run in the real rules engine (needs Java)
  - Live site deployed from this branch for review before merge. If someone deploys from main before it's merged, Home goes back to the old version

- 2026-11-07: Swaps only (branch feat/swap-only). Owner decision, teammate agreed
  - Removed one-way features: "Ask for help", "Offer to help", "You can tutor", "Who might help", and the list of every open request
  - "Ask for help" page is now "Post a swap" (menu: Swap): "I need help with ___" + "In return, I can help with" chips (1 to 8, required every time, pre-filled from your profile topics)
  - Only mutual swaps are suggested: you can help them AND they can help you. From their open swap posts first ("Accept swap"), then from their profile topics ("Suggest swap"). Each card explains both directions. Both send a normal connection request, so chat/block/report work as before
  - Home: "Your mutual swaps", "My swap posts" (Done / Close / Post again, mutual swaps under each), roadmap counts mutual swaps
  - Rules: swap posts must include offers (1 to 8 topics, each 1 to 40 characters). Old help requests without offers are ignored by the app. Rules compile (dry run)
  - Wording updated in Settings, Privacy Policy and Terms (matching sentence only; terms version not bumped)
  - Tested with a stand-in Firebase in Chrome and Firefox engines at 1440 and 390 px: 41/41 checks (matches both ways, one-way and old requests hidden, opted-out and hidden-wants classmates not suggested, post requires offers, accept/report/done work, no errors, no sideways scroll)
  - Owner deployed this branch (hosting + rules) to the live site for review before merge. Do not deploy from main until PR #30 is merged, or Home goes back to the old version

- 2026-11-07: Topics on Home (branch feat/home-topics)
  - Home's upper-right box: "Post a swap" link replaced by "Adjust your topics" (shows "Help with N, need N"). Post a swap is still the banner button and the Swap menu item
  - It opens a pop-up with two lists: "I can help with" and "I need help with" (up to 8 each), Save / Cancel. Saves to the same profile documents as before, so mutual swaps, roadmap, Profile page and the Swap page all use them right away
  - Settings > Profile no longer edits topics; it links to Home instead (index.html#topics opens the pop-up). "Reset section" no longer clears topics
  - Links that said "add topics in Settings" (Home tip, roadmap, Profile page) now open the pop-up
  - Tested with a stand-in Firebase in Chrome and Firefox engines at 1440 and 390 px: 26/26 (open, add, duplicate refused, remove, typed-but-not-added counts, save keeps the rest of the profile, swaps update, cancel, #topics link, Settings still keeps topics, Profile shows them, no errors, no sideways scroll); earlier swap tests still 41/41

- 2026-11-07: Simpler edit profile (branch feat/simpler-profile-edit)
  - Settings > Profile now has only Avatar, Cover and Bio. Removed: Headline, Courses, and the "Your topics" link (topics are edited on Home)
  - Headline and courses are no longer shown anywhere (Settings preview, Profile page). The Profile page's "Courses" card is now "About" with the bio
  - They're saved as empty from now on (the rules still expect the fields), so an old headline/course list is cleared the next time the profile saves
  - The Swap page no longer suggests courses from the profile; the course blank is still free text
  - Tested with a stand-in Firebase in Chrome and Firefox engines at 1440 and 390 px: 24/24 (fields gone, bio saves, topics kept, no errors, no sideways scroll); swap tests 41/41

- 2026-11-07: Welcome tour (branch feat/welcome-tour)
  - The first time someone opens Home, a short tour offers itself: a welcome, then 5 steps (topics, Swap, mutual swaps, Chat, safety + Settings). Each step dims the page and highlights one part
  - Skippable: "No thanks", "Skip tour", the X, or Esc. Skipping or finishing counts as seen. Back/Next to move around
  - Settings > Help & Support > "Take the tour" starts it again any time (opens index.html?tour=1)
  - "Seen" is saved on the device and in the account (prefs/{uid}.tourDone), so it won't pop up again on another device. Older accounts see the offer once too
  - Rules: prefs/{uid} may now also hold tourDone (true/false). Settings saves now merge into prefs instead of replacing it, so tourDone isn't wiped
  - If the Terms pop-up is showing, the tour waits until it's accepted
  - New file public/js/tour.js (loaded on Home only), styles at the end of styles.css
  - Tested with a stand-in Firebase in Chrome and Firefox engines at 1440 and 390 px: 59/59
  - Needs `firebase deploy --only firestore:rules` after merging (the rules changed)

- 2026-11-07: Real profiles + Connections page (branch feat/real-profiles)
  - Every student has a real profile page: profile.html?u=<their id> (profile.html = you). Cover, avatar, name, school, bio and topics, all following their privacy choices (locked parts say "only for connections")
  - Main button depends on how you know each other: Message (connected), Connect (not connected), Accept / Decline (they asked), Request sent + Cancel (you asked). Report and Block on every profile. Shows "You can help each other" when it's a mutual swap
  - Names and avatars link to profiles on Home, the Swap page, Chat (header + Profile link) and Connections
  - Connections moved out of Settings into its own menu item (phones: "People"), with tabs Connected / Requests / Sent / Recommended and search. Recommended = mutual swaps only (same matching as Home), minus people you already connected with or asked. Red number on the menu item = requests waiting
  - Settings > Profile preview: real topics, no fake "3 connections" (other people's counts stay private), shows what a classmate (Connect) or connection (Message) sees, plus "Open my real profile". Your real count is on your own Profile page
  - Rules fix: "Only people I've connected with" now really lets accepted connections read those parts (before, nobody but you could)
  - Old Settings > Connections links go to the new page. Sidebar note no longer mentions "Sample" cards
  - Study groups were requested but are on the spec's cut list; owner chose to skip them
  - Tested with a stand-in Firebase that enforces the privacy rules: all four tabs, connect/accept/decline/cancel/search, every profile state (connected, private + pending, stranger with swap, incoming then accept unlocks details, other school hidden, yourself), Settings preview, redirect, links on Home/Chat, phone layout. Rules compile (dry run), not run in the real rules engine

- 2026-11-07: Chat moved into Connections (branch feat/connections-chat)
  - One place for people and chats: connections.html. Without a chat open, the list (Connected / Requests / Sent / Recommended) fills the page as compact cards; press Message and the chat opens next to the list
  - "Hide list" gives the chat the whole width (remembered on this device); Close (X) or Esc goes back to the list. On phones the chat is full screen with a Back arrow and the page title hides to save room
  - Chat menu item removed (menu is now Home, Swap, Connections, Profile, Settings). chat.html redirects to connections.html (old links with ?c= open the same chat). Profile "Message" opens the chat in Connections
  - Connections removed from Settings completely
  - Chat quality of life: message box grows as you type (no scrollbar for short messages), letter count after 800 of 1000, Enter sends / Shift+Enter new line, unsent drafts kept per chat on this device, "New messages ↓" button when you've scrolled up, links in messages are clickable (open in a new tab), themed scrollbars (fixes the odd brown track in dark mode), "/" jumps to search, Esc clears search
  - Accepting a request jumps straight into the new chat. If a chat ends (removed or blocked) while open, it closes with a message
  - Welcome tour step now points at Connections; Home "Where do you want to go?" says "Connections & chats"
  - Tested with a stand-in Firebase: open/send/hide/show/close/Esc/draft/redirect/accept-to-chat, Settings and menu, profile Message link, phone (390 px) light and dark, no errors, no sideways scroll

- 2026-11-07: Topic levels (branch feat/topic-levels)
  - Every topic has a level: Middle school, High school, AP / Honors, College, Professional. Picked from a dropdown when adding a topic (starts at your own level of study), changeable on each chip
  - "Can help with" level = the highest level you can teach it at. "Need help with" level = the level you're at
  - Matching rule: a classmate fits only if their level is at or above the level needed; the closest level is listed first. Match reasons say the level ("…with Chemistry (High school level)")
  - Where: Your topics pop-up (Home), Post a swap ("My level in this topic" + level per offer, shown in the preview), profile chips and flip cards, Home roadmap and My swap posts, Settings preview
  - Stored as lists next to the topics: profiles.skillLevels, profileWants.wantLevels, requests.topicLevel + offerLevels. Old topics without a level count as "any level" and still match. Rules check every level is one of the allowed values, one per topic (optional fields, so older data still saves)
  - Tested: matching rules (9 cases, all pass), plus pages with a stand-in Firebase: save levels, change a level and watch matches update, post a swap with levels, profile, Settings (saving the bio keeps levels), phone width. Rules compile (dry run)
- 2026-11-07: Home shortcut swap (branch feat/home-profile-shortcut)
  - "Where do you want to go?" no longer has "Mutual swaps" (it only scrolled down the same page). It's now "Your profile" (How classmates see you), which opens profile.html
- 2026-11-07: Home "Chats" shortcut (branch feat/home-chat-shortcut)
  - "Connections & chats" is now "Chats" and opens your most recent chat directly (connections.html?c=...). With no chats yet it still opens Connections so you can find people
- 2026-11-07: Layout polish pass (branch fix/layout-polish)
  - Connections: all four tabs always visible (2x2 grid on phones and when a chat is open; "Recommended" used to be cut off). Gap added between the tabs/search row and the list
  - Sliding tab highlight can now move to a second row (js/ui.js)
  - Home: "Where do you want to go?" is one list at every size (on tablets it was squeezed into 3 columns, one word per line). The "Not posted yet" tag no longer stretches across the whole roadmap card
  - Profile: cover band is edge to edge on phones too (a phone rule was adding card padding around it; same fix for the chat panel). Name no longer touches the cover band. Both topic cards have a note under the title so they line up. Flip hint has space above it and mentions tap
  - Welcome: card bottom spacing now matches the top (empty message line no longer takes room)
  - Level dropdowns on topic chips (from topic levels) are 28 px tall so they are easy to tap (were 22 px)
  - Tested with a stand-in Firebase: 13 pages x 7 sizes (360 to 1920 px) x light/dark+larger text: no errors, no sideways scroll, nothing off screen or cut off; tab clicks, chat open at 390/768/1024/1280/1440/1920 px
- 2026-11-07: Profile photos (branch feat/profile-photo)
  - Settings > Profile > Avatar: "Upload photo" opens an editor. Drag (or arrow keys) to move, zoom (slider, wheel, pinch, + and -), Turn left/right 90°, Tilt slider (-45° to 45°), Reset. The photo always covers the circle
  - Saved as a 256 x 256 JPEG (about 20 to 40 KB, as text) in Firestore profilePhotos/{uid}, because Firebase Storage needs the paid plan. Never uploaded at full size
  - Settings > Privacy: "Who can see your profile photo": My class, or Only people I've connected with (default). Everyone else sees colored initials. Rules enforce this, check it's a real JPEG and under 150,000 characters
  - Shows on: the header/sidebar avatar (every page), Profile page (yours and classmates'), Settings preview (follows "View as"). "Adjust" and "Remove" after saving
  - New report reason "Inappropriate profile photo". An admin can delete the photo doc in the Firebase console. Deleting your account deletes your photo
  - Spec, UI rules, Privacy Policy and the Settings FAQ updated (they used to say "no profile photos")
  - Not yet: photos on Home suggestions, Connections and Chat (still initials). Needs the new rules deployed: npx firebase-tools deploy --only hosting,firestore:rules --project studyswap-d0cd1
- 2026-11-07: Photos everywhere (branch feat/photos-everywhere)
  - Classmates' photos now show on Home (mutual swaps + matches under your posts), Post a swap suggestions, the Connections lists and the chat header. Same privacy rules: people who can't see a photo get initials
  - How: avatars carry data-photo-uid; js/auth-guard.js watches the page and fills each one in (each person's photo is read once per page visit)
  - Profile photos (PR #40, merged) + this branch deployed to the live site (hosting + rules) at the owner's request, before this branch was reviewed. Live is AHEAD of main until this PR is merged: don't deploy from main before merging it, or classmates' photos disappear from the live site
- 2026-11-07: Audio calls + screen sharing (branch feat/calls). Owner decision: audio only (no camera), screen sharing, Report on the call, star rating after
  - Phone button in the chat header (accepted connections only). Rings on ANY signed-in page the other person has open (bar across the top: "Sam K. is calling", Decline / Accept, ring sound, blinking tab title). Rings 30 seconds, then "Missed call" note in the chat
  - On a call: timer, Mute, Share screen (computers only; phone browsers can't share), Report, Hang up. One person shares at a time; the other sees a big viewer (Make smaller / Full screen). The page moves down so the bar never covers the chat
  - After a call: "How was your call?" 1 to 5 stars + optional note (Skip is fine). Saved to callFeedback/{callId_uid}; nobody can read it from the app (admins use the Firebase console)
  - Safety: blocking or removing the connection ends the call at once; report reason saved as a "call" report; never recorded; leaving the page asks "Leave site?" first
  - How it works ($0): WebRTC. Firestore only holds the handshake (calls/{id} + candidates); sound and screen go straight between the two browsers. Free Google STUN servers, no paid TURN relay, so some strict networks (school Wi-Fi) can't connect; the app says so
  - New files js/calls.js (call logic) and js/call-ui.js (bar, ringing, viewer, rating). auth-guard.js starts it on every page. Rules: calls (only the two people; only accepted, unblocked connections; only the callee accepts; one sharer), candidates, callFeedback, messages may carry call: missed/ended, reports may be type "call". Rules compile (dry run), not run in the real rules engine (needs Java)
  - Privacy Policy, Terms (one new line, version NOT bumped), Settings FAQ, welcome tour, spec, CLAUDE.md and project overview updated
  - Tested in headless Chromium as two students in two tabs, with real WebRTC (fake microphone, fake screen) and a stand-in Firebase: 75/75 (ring on Home, accept, both hear audio, mute, share + viewer + one-sharer rule, report, hang up, chat note, rating, decline, cancel, missed after 30 s, block during a call, phone 390 px and 1024 px, light and dark, no sideways scroll, no errors)
  - Still needs a real test: two people on two devices on the live site (after deploying hosting + rules)
- 2026-11-07: Simpler chat header (branch feat/chat-menu, built on feat/calls)
  - Removed "Hide list" (the chat always sits next to the list on bigger screens; phones still go full screen) and the "Profile" link (their photo or name opens the profile)
  - The X is now a "⋯" button. Its menu holds Block, Report and Close chat (Close chat hidden on phones, which use Back). Esc closes the menu; arrow keys move through it
  - Header is now: photo, name, call button, ⋯ (one row on phones too)
  - Person cards in the Connected list no longer have their own "⋯" menu. "Remove connection" moved into the chat's ⋯ menu (Remove connection, Block, Report, Close chat); it still asks "Remove Lee B.?" first. "View profile" was dropped (the photo/name already open it)
  - Tested with the call test suite + new menu checks: 92/92
- 2026-11-07: Bio keeps its line breaks (branch fix/bio-line-breaks). A bio written on several lines now shows on several lines on the Profile page (yours and classmates') and in the Settings preview (it was always saved with the breaks; the display ignored them). Tested 10/10 at 1440 and 390 px

- 2026-11-07: Topics banner on Home (branch feat/home-topics-banner)
  - The big blue Home banner ("Stuck on something? Swap for it." with the "I need help with ___" box) is now "Adjust your topics": a short explanation, an "Adjust your topics" button that opens the topics pop-up, and a line like "Right now you can help with 2 topics and need help with 3 topics."
  - Posting a swap is still the Swap item in the sidebar
  - The "Adjust your topics" row in the upper-right "Where do you want to go?" box is now a greyed-out "Coming soon" placeholder (not clickable). We'll decide what goes there later
  - The welcome tour's topics step still points at the (moved) Adjust your topics button
- 2026-11-07: Schedule calls with a calendar (branch feat/schedule-calls). Owner asked for it; moved up from P1
  - "My free times": weekly grid (half hours, 7 AM to 11 PM, your time zone), quick picks, saves by itself. Opens at your first free time or 3 PM. Mouse drag, tap on phones, arrow keys + Space
  - Calendar button in each chat: next 14 days, times you're BOTH free highlighted ("Times that fit you both", "3 fit" per day), length 30/45/60/90 min, optional topic, shows the other person's clock if their time zone differs
  - Invites: Accept / Decline / Cancel / Pick another time, in the chat and in "Upcoming calls" on Connections. Toasts when someone invites, accepts, declines or cancels. Clash check (no double-booking)
  - Reminders (only while StudySwap is open): 5 min before, then "Call now" for the person who sent the invite (so you never call each other at once). No email/push (needs a paid server)
  - Block or remove cancels invites; account deletion deletes free times + invites
  - New files js/schedule.js (data + time-zone math) and js/schedule-ui.js (calendar, grid, cards, reminders). Rules: availability (owner writes, accepted connections read), scheduledCalls (only the two people; only the invited person accepts, before it starts; either cancels)
  - Fixed while testing: long toasts on phones were squeezed into a narrow bubble (affected all long toasts)
  - Tested for real against the local Firebase emulator (real rules, real Firebase SDK, real WebRTC call): rules 38/38, browser 118/118 as two students in Chicago + New York (390 px, 1024 px, 1366 px, light + dark, no sideways scroll, no console errors). The test browser had no working microphone, so the test fed calls a generated tone
  - Still needs: deploy rules + hosting, then a real two-device test on the live site
  - Idea for later (not built): use free times in matching (the spec's 10% "availability overlap")

- Topic levels always save to your profile (2026-11-07, branch fix/save-topic-levels-to-profile)
  - Bug: on Post a swap, changing a topic's level (e.g. Algebra I: Middle school -> High school) only changed that post, not your profile
  - Now, if the topic is on your profile ("I can help with" or "I need help with"), picking a new level on Post a swap saves it to your profile right away (toast confirms). Also re-checked when you post
  - Topics that aren't on your profile still only apply to that post. "Adjust your topics" on Home already saved levels (on Save); Settings has no level pickers

- Calendar on Home (2026-11-07, branch feat/home-calendar)
  - The "Coming soon" placeholder in "Where do you want to go?" is now a Calendar tile: the next 7 days (dot = a call, coral dot = an invite to answer) and your next call ("Next: Tomorrow · 4:00–5:00 PM with Maya")
  - The tile opens a calendar window that looks like a normal week calendar: Today / ‹ › / Week or Day, 7 AM to midnight, red "now" line. Calls are blocks (solid = confirmed, outlined = invite to answer or waiting), your usual free times are lightly shaded. Cancelled/declined calls stay off the grid (still in the chat) to keep it clean
  - Click a call: details with the same Accept / Decline / Cancel / Call now buttons, plus Open chat / Schedule again
  - Click an empty time: pick a study partner (shows who's usually free then), and the Schedule a call window opens with that time already picked
  - "Schedule" button: schedule with or call any study partner now. "Free times" opens the weekly grid; the calendar shading updates when it saves
  - Maximize (full screen) / restore, minimize to a small "Calendar" button in the corner. Remembers Week/Day and size on this device. Phones: full screen, Day view. Keys: T, ← →, W, D
  - No new data or rules: it reads the invites + free times js/schedule-ui.js already loads. New file js/calendar-ui.js
  - Welcome tour: new "Audio calls" and "Your calendar" steps; the Connections step no longer repeats the call details
  - Tested with fake data in a local browser (not real Firebase): 1280 px, full screen, 390 px, light + dark, no sideways scroll, no console errors. Fixed while testing: clicks on empty times were swallowed, status pills inside dialogs were unreadable
  - Still needs: a real test with two accounts on the live site after merge + deploy

- Post a swap: topic summary (2026-11-07, branch feat/swap-topic-summary)
  - "I need help with" is no longer typed: it's a dropdown of your "I need help with" topics from your profile (add new ones in Adjust your topics on Home). Matching still uses that topic, and its level starts at the one saved on your profile
  - "What's confusing? (optional)" is now "Topic summary": required (at least 10 characters), moved right under the topic, and it's the description classmates read
  - No topics on your profile yet: the page says so and links to Adjust your topics. A topic picked from Home is chosen for you; if you have only one topic it's chosen too

- Post a swap: header is just "I need help with [topic]." (2026-11-07, branch feat/swap-topic-only). Removed the optional "in a course" and "before a day" blanks (and their chips in the preview). New posts save them empty; older posts still show theirs

- Better call scheduler (2026-11-07, branch feat/better-scheduler). Screen changes only: no database or rules changes
  - "Schedule a call" window can be maximized (remembered on this device) or minimized to a button in the corner. Your picks are kept, and opening it again for the same person brings it back
  - Easier to read: suggested times you're both free at the top, days shown one week at a time with arrows (a green dot = you're both free that day), call length as 4 buttons, and a footer with the summary + Send that stays visible
  - "Who's free": a bar for you, a bar for them, and where you overlap, across the whole day. Click a bar to pick that time
  - Start times grouped into Morning / Afternoon / Evening. "Both free" shows only times that fit you both, "All times" shows the rest
  - Times that overlap one of your other calls say Busy and can't be picked (before, you only found out after pressing Send)
  - If they haven't marked free times: one button sends a fixed chat message asking them to (at most once a day per person)
  - My free times: "Show [name]'s free times" switch outlines their free times (in your time zone) under yours
  - Connections > Upcoming calls: folds away with the arrow (remembered), the count turns blue when an invite needs your answer, and new Free times + Calendar buttons (the calendar opens the full week view). With a chat open they become icons, so the header doesn't wrap
  - Tested in a browser with a fake database (desktop, maximized, phone width, light + dark). Still needs a test with two real accounts

- Simple scheduler (2026-11-07, branch feat/simple-scheduler). Replaces most of the one above: owner found it too cluttered
  - "Schedule a call" is now: a small month calendar (next 2 weeks) + an alarm-style time picker (type the time, or ▲ ▼ / arrow keys, hold to repeat, AM/PM) + length + topic. Send, and the other person accepts or declines
  - Checks the time before you can send: 7:00 AM to 10:30 PM, at least 10 minutes away, within 2 weeks, and not overlapping another call. The reason shows next to the Send button
  - Removed: suggested times, "Who's free" bars, the both-free filter, the "ask them to add free times" button, and the free-times comparison (also the "usually free/busy" line in the Home calendar's classmate picker)
  - Kept: maximize / minimize. "My free times" is now its own small window (still in the spec, still shades the calendar)
  - Not browser-tested (Playwright turned off). Needs a click-through by hand

- Home calendar card + taken times when scheduling (2026-11-08, branch feat/home-calendar-taken-slots)
  - Home: "Where do you want to go?" is now the "Calendar" card with only the calendar preview (Your profile and Chats links removed; both are still in the sidebar). The tour's "Audio calls" step now points at Connections in the sidebar
  - "Schedule a call" pop-up: days that already have a call get a ring, and the picked day lists "Already taken that day" (time, who, waiting or not). It redraws by itself whenever a call is scheduled, accepted or cancelled, so a new call shows as taken right away
  - Checked: the big Calendar window (next to Upcoming calls) already redraws live when a call is scheduled

- Topic autocorrect (2026-11-10, branch feat/topic-autocorrect). Screen changes only: no database or rules changes
  - Where: "Adjust your topics" on Home and "I can help with" on Post a swap
  - Dropdown while typing ("Fre" -> French, French I, ...), arrow keys + Enter or click
  - On Add: capitals fixed ("ap calc bc" -> AP Calculus BC), nicknames swapped ("bio" -> Biology, "apush" -> AP US History, "algebra 2" -> Algebra II), "I need help with ..." trimmed off
  - Typos: "Did you mean “French”?" with a button, plus "Keep “Fwench”"
  - Blocked with a message: keyboard mashing / random letters, "idk"/"stuff", too short, rude words, contact info (phone, email, links, @handles, Snapchat etc.), two topics in one box, repeats (also "Bio" when "Biology" is listed)
  - Topics not on the list are still allowed, tidied ("marine biology" -> Marine Biology)
  - Older saved topics show with tidy capitals in those two editors (saved that way on the next save)
  - New files: js/topic-list.js (330 courses/topics + nicknames, add lines to grow it), js/topic-check.js (the rules), js/topic-input.js (the box). No AI, nothing sent anywhere
  - Tested the rules in the terminal with ~120 inputs. Not browser-tested: needs a click-through by hand

- 2026-11-07: live site is deployed from main (includes PRs #23 to #27). Verified on studyswap-d0cd1.web.app: no made-up names left (Maya R., Leo C., Priya S., Sam K., Jordan, Alex M.). Deploy from main from now on
- Google sign-in window should say "to continue to StudySwap": owner sets App name in Google Cloud > Google Auth Platform > Branding
- Settings merged (PR #8) and deployed. Sign out is now wired; other sign-in parts of Settings (email, password, profile) are still preview-only
- Full reference: docs/project-overview.md

- Admin page (2026-11-11, branch feat/admin-page). Owner decisions: admins = owner + teammate; reported chats keep a copy of the last messages; Suspend really locks the account
  - Admin = an admins/{uid} record added by hand in the Firebase console (Firestore > Start collection "admins" > Document ID = the person's user id from Authentication > any field, e.g. role: "admin"). Nobody can make themselves admin from the app
  - admin.html (an "Admin" sidebar link appears only for admins): Reports (New / Handled tabs) with reason, type, time, who was reported, who reported, note, and the chat copy. Buttons: Resolve, Dismiss, Move back to New, Suspend, Lift suspension. Also a list of suspended accounts and Call ratings (average + written notes)
  - Reporting from a chat now saves a copy of the last 10 text messages between the two people (the report pop-up says so). Admins still can't read chats. The copy comes from the reporter's browser, so treat it as a lead; the owner can check the real chat in the Firebase console
  - Suspend saves suspended/{uid}: the rules treat that account as having none (no posting, connecting, messaging, calling, rating, reporting, accepting calls or invites), its open swap posts are closed, and it sees "Your account is suspended" with only Sign out. Admins can't suspend themselves
  - Rules: admins read/update reports, read call ratings, profiles, photos and swap posts, close swap posts, add/lift suspensions. Rules and site deployed to the live app from the branch on 2026-11-11 (owner OK), before merging. Non-admins who open admin.html see their exact user id + Copy, to add the admins record without typos, so owner + teammate can review it live. Not tested in the real rules engine (needs Java)
  - Known limit: a suspended student's profile card can still show up for classmates (the rules can't hide it without telling classmates who is suspended). They just can't respond to anything

- Swap anywhere (2026-11-12, branch feat/swap-anywhere). Owner decisions: other schools = same level only (middle/high/college); "Anywhere" on by default, "Only my school" to opt out
  - Settings > Privacy: new "Where to find swaps" (Anywhere / Only my school). Saved as reach in users/{uid}; copies go on profiles, profileMore, profileWants (+ level) and swap posts
  - Home, Post a swap, Connections (Recommended) and Profile load your school + "anywhere" students at your level. Cards from another school show " · School name". Your photo is never shown to other schools unless connected
  - Fix for swaps disappearing: other people's posts are now loaded open-only (before: any 200 posts, closed ones could push open ones off the list)
  - Doesn't drop out: every page visit re-syncs your reach onto your profile + posts (js/profile-data.js syncMyReach), so older accounts join Anywhere the next time they open the app. If the other-schools query fails, your school's swaps still show
  - Rules: canFind() = same school OR (both "anywhere" AND same level); connection requests allowed the same way; connections can always see each other's card. Rules compiled on Firebase (dry run, not deployed). Matching tested in the terminal with a fake database (11 checks)
  - Deploy rules together with (or before) the site, or profile saves fail: npx firebase-tools deploy --only firestore:rules,hosting --project studyswap-d0cd1
  - Known gap: level is self-reported at sign-up and not cross-checked with birthdate in the rules. Privacy Policy, Post a swap and Connections text updated

- Safe anywhere (2026-11-12, branch feat/safe-anywhere). Owner: "do whatever is safe"
  - Anywhere now = same level AND same country (middle school in Texas <-> middle school in Florida). Profiles + swap posts carry a country copy; rules check it; existing accounts get it on their next visit (syncMyReach)
  - Sign-up: age must fit level (middle 13-15, high 13-19, college 16+), in the form and in the rules (new accounts only, so nobody gets locked out)
  - Rules: country, level, school and birthdate can't be changed after sign-up (no switching groups). Downside: moving up a level needs a "change level" feature later
  - Chats with students from another school (js/chat-safety.js): "From [school]" on connection cards and in the chat header, a one-time safety notice, and messages with phone numbers, emails or social media don't send (normal links still work). Browser-side, so a nudge; Report/Block are the backstop
  - Checked: rules compiled (dry run). Terminal tests: country + level matching (3), age vs level (9), chat filter (16 blocked, 13 normal study messages allowed), earlier matching tests still pass
  - Deploy rules together with the site (the new site saves a country field the old rules reject)

- Fix: removed topics came back (2026-11-14, branch fix/topics-autosave)
  - Bug: in the "Your topics" pop-up, removing a topic only changed the pop-up. Nothing saved until "Save topics", so the Skills roadmap didn't change and closing with Cancel / Esc / clicking outside lost it (it was back after a refresh)
  - Now every change (add, remove, level) saves right away, one save at a time, and Home (roadmap, mutual swaps, topic count) redraws behind the pop-up. Cancel + "Save topics" replaced by one "Done" button (it retries a failed save). If a save fails after the pop-up is closed, an error toast shows
  - Note: a topic you still have an open swap post for stays on the roadmap ("Posted, waiting") until you close that post. That's on purpose

- Safety + experience update (2026-11-15, branch feat/safety-and-experience, one big branch by owner's choice)
  - Expert review (child-safety security engineer + ed-tech designer) found 28 security items and 58 improvements; this branch builds the ones that fit the spec and $0
  - Rules: verified email needed to post/connect/chat/call; real names on connection requests; suspended can't reopen posts; declined requests can't be re-sent; delete your own messages (account deletion removes them); reporters see report status; calls + scheduled calls same school only; one session per timer; school/level change (up only, age fits, every 90 days); 👍, pin, "they helped me", lastMsgAt, paused posts, explain-back/no-show feedback
  - Owner decisions: "Anywhere" OFF by default (new value 'all-schools'; old 'anywhere' = Only my school, so old accounts are hidden from other schools right away); calls same-school only; helping-hours log + Spanish approved
  - Contact info + rude words blocked in bios, posts, topics, names (js/text-safety.js, tested on real topics like "Emily Dickinson")
  - Security headers (firebase.json); installable app (manifest + icons); 2-minute list cache (fewer reads)
  - Chat: starter message, rules card, quick replies, 👍, pin, swap halves, unread badge + tab count (js/unread.js, one shared connections listener), pop-ups, "Leaving StudySwap" for other-school links
  - Home: since-last-visit, setup checklist, invite card, pause/resume, renew + 1-week review nudges, Hide suggestions, share posts, helping-hours CSV
  - Settings: Download my data, Your reports, Change school or level, swap guide, Staying safe, Share an idea
  - Scheduler: Reschedule, agenda tip, partner's time zone. Admin: Impact so far tiles. parents-es.html (Spanish)
  - Checked: rules compile (dry run), all JS passes a syntax check, text filter tested in the terminal. NOT tested in a browser yet: run the new section in docs/testing-checklist.md
  - Not done: Spanish for the whole app (only the parents page), rate limits, TURN relay, App Check, Lighthouse, console settings (API key restriction, Auth settings, admin 2-step)

## Known draft limits
- Browsers now re-check files on every visit (firebase.json Cache-Control: no-cache), so updates show without a hard refresh
- The sidebar is copied into all 4 pages. Changing it means editing 4 files (fix later with a shared component)
- The Firebase config script was removed from index.html. Recover it from commit 92b254b or the Firebase console when we wire things up

## Next
- Teammate reviews + merges the sign-up PR, then the sign-in PR
- Owner tests a real Google sign-in and a real email sign-up on the live site
- Connect Account/Profile/Privacy/Notifications settings to Firebase (Security Rules must enforce Privacy)
- First slice: post a help request -> see a list of requests

## Decisions
- Backend: Firebase Auth + Firestore, free plan only
- Frontend for now: plain HTML, CSS and a little JS, no framework, no build step
- Design: "Energetic Blue", blue #2554D6 + white only (no yellow), lively but clean; the spec's look is outdated, the draft is the reference now
- Learning hours, stat tiles and the skills roadmap lean toward the gamification the spec cut. Kept as plain facts (no streaks, points or scores); revisit before real data
- 2026-11-06: open sign-up (no invite code) for 13+ middle school, high school and college students. Full birthdate stored (private to the owner). Spec and CLAUDE.md updated
- 2026-11-07: optional profile photos allowed (cropped in the browser, stored in Firestore, owner picks class or connections-only). Chat stays text only. Spec + ui-master-prompt updated
- Firebase web config lives in public/js/firebase.js. It is not a secret (every browser needs it); the security rules protect the data. A .env file doesn't work without a build step

## Open questions / blockers
- Terms of Service and Privacy Policy need a legal review before launch
- Spec still describes Supabase/Postgres/RLS; we use Firebase. Needs updating
- Keep or remove Firebase Analytics (spec says no individual tracking)?
- Which school and first course? (Reports: owner + teammate review them on admin.html)
- Which middle/high schools go into public/data/schools.json?
- If a country has no colleges in the university list, college students there can't sign up. OK for now?
- Self-host the fonts instead of loading them from Google Fonts?

- Sign-up: US only + required grade (2026-11-12, PR #60, branch feat/us-grade)
  - Country is fixed to United States; Security Rules require `US` for new accounts
  - Step 3 asks for a grade after the level (6th-8th, 9th-12th, Freshman-Graduate); saved as `grade`, shown as "High school, 10th grade" in the sidebar and on the profile card
  - Rules: grade must belong to the level (optional for older accounts). **Deploy rules + hosting together** or sign-up breaks
- Smart school names (2026-11-12, branch feat/school-list, stacked on PR #60)
  - public/data/schools.json filled: 3,929 open Texas public middle/high schools (scripts/build-schools.py, free NCES data via the Urban Institute API, re-run yearly)
  - js/school-match.js: "plano west hs" / "PLANO WEST H.S." / "Plano West High" all save as "Plano West Senior High School"; close typos get "Did you mean ...?" (must answer); unlisted schools saved in one standard spelling
  - Spelling distance moved to js/spelling.js (shared with the topic box)
  - Not done: grade change in Settings (later), private schools only match if typed the same way after cleanup
- Settings: change your grade (2026-11-12, PR #62) + README pitch and docs/testing-checklist.md (PR #63)
- Deployed rules + hosting 2026-11-12 (#60-#63 live). Deploy command: `npx firebase-tools deploy --only firestore:rules,hosting --project studyswap-d0cd1`
- School lists for every state (2026-11-12, branch feat/us-schools)
  - Sign-up step 4 asks for your state (middle/high school), loads public/data/schools/XX.json (43,640 schools, 51 files, biggest 134 KB). Old public/data/schools.json removed
  - Names must be unique in the whole US (same name = same school for matching): repeated names get "(City, ST)"; typed schools get "(ST)"
  - "Memorial HS Frisco" matches "Memorial High School (Frisco, TX)"


- Repo ready for judging (2026-12-30, branch repo-standard-files)
  - GitHub repo made **public** (secret scan of all history first: no keys found; the only emails are the contact ones already on the live site). Homepage, description and topics set; private vulnerability reporting on
  - Added LICENSE (MIT), SECURITY.md, CONTRIBUTING.md, PR template, bug and idea issue forms
  - README: links row, "Where things are in the code" table, "How it's tested" section
  - Root `npm run test:rules` runs the 52 rules tests (52 pass, fail 0). Mac needs Java on PATH, see tests/rules/README.md
  - PRs #82, #81, #83, #84 merged 2026-12-30 (no app code or rules changed, nothing to deploy)

- Docs: how matching is scoped (2026-12-30, branch docs/nationwide-matching, PR #81)
  - CLAUDE.md and docs/spec.md now say what the app and rules do: "Only my school" is the default; students at different schools only match when BOTH turn on "Anywhere", at the same level and in the same country. Calls stay same-school. (The PR first said nationwide was the default; firestore.rules, auth-guard.js and Settings show it isn't.)

- README: demo video link added (2026-12-30, branch readme-demo-video): https://www.youtube.com/watch?v=rifgcRPLItw ("StudySwap Demo", 3:53, unlisted)
- README: "No AI needed" line removed from Smart details (2026-12-30, PR #84). The app's help text and the spec still say matching uses rules, not AI (both true)

## Session 2026-12-30: ready for ConstructED judging
- Done: repo public, standard repo files, README code map + testing + demo video, docs match the matching rules, 52 rules tests pass
- Skipped on purpose (owner's call): screenshots, checking ConstructED's rules (Devpost blocks automated reading)
- Open:
  - Demo video is 3:53: check ConstructED's video length limit
  - Shlok: PR #81's text was corrected before merging (nationwide is not the default; Only my school is)
  - Optional later: a Firestore emulator port in firebase.json, since 8080 can clash with other local tools
