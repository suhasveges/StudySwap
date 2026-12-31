# Testing checklist (by hand, two accounts)

Run this after every Security Rules deploy (`firebase deploy --only firestore:rules,hosting`).
Automatic rules tests need Java for the Firebase emulator, so for now we check by hand.
Takes about 15 minutes. Use two browsers (or one normal window + one private window) so both accounts are signed in at once.

- **Account A:** a new test account you make during the check
- **Account B:** an existing test account at the same school

Write the date and ✅/❌ next to each line. Any ❌: open the browser console (right-click → Inspect → Console) and copy the red error into a GitHub issue.

## 1. Sign-up (Account A)
- [ ] Step 1 shows "Country: United States", no country dropdown
- [ ] Step 2: a birthdate under 13 is refused
- [ ] Step 3: pick High school → a Grade dropdown appears; Next without a grade shows an error
- [ ] Step 3: switch to College → options change to Freshman … Graduate
- [ ] Step 3: a 14-year-old birthdate + College is refused
- [ ] Step 4 (middle/high): a State dropdown shows; without a state you can't continue
- [ ] Step 4: type `plano west hs` (state Texas), click outside → becomes "Plano West Senior High School"
- [ ] Step 4: type a typo (`Plano Wst High`) → "Did you mean …?" appears and blocks until you choose
- [ ] Step 4: type a made-up school → "We'll save it as … (TX)"
- [ ] Create account → verification email arrives → after verifying you get into Home

## 2. Profile and grade
- [ ] Sidebar shows "High school, 10th grade" (your level + grade)
- [ ] Edit and save your profile, then open it: the card shows your grade
- [ ] Settings → Account: change your grade → "Grade saved." and the sidebar updates; reload → still there
- [ ] An older account with no grade still signs in, and can add a grade in Settings

## 3. Who can see what (A and B at the same school)
- [ ] B can see A's profile card and swap posts
- [ ] A post set to "Only my school" isn't visible to an account at another school
- [ ] B can't see A's birthdate or email anywhere
- [ ] Settings → Privacy → "Only my school": A disappears for students at other schools

## 4. Swaps, chat, calls
- [ ] A posts a swap; B sees it with a "why you matched" reason
- [ ] B accepts → chat opens for both; text and links work, there's no file upload
- [ ] Audio call between A and B rings only while the other has StudySwap open; rating shows after hanging up

## 5. Safety
- [ ] A blocks B → B can no longer message A
- [ ] A reports B → the report shows on the admin page (admin account only)
- [ ] A non-admin account opening admin.html sees nothing (no reports)
- [ ] Suspend B from the admin page → B is locked out

## Safety + experience update (Nov 15, 2026, branch feat/safety-and-experience)
Deploy rules + hosting together first. Use two accounts at the SAME school (A, B) and, if you can, a third (C) at ANOTHER school, same level.

**Security rules**
- [ ] A new email account that has NOT clicked the verification link can't post a swap (welcome page sends it back to verify)
- [ ] After verifying + Continue, posting, connecting and chatting work right away (no reload needed)
- [ ] A sends B a request → B sees A's real name. (Rules check names; an edited request would be refused)
- [ ] B declines A → A's request still shows as "Waiting" → A presses Cancel request → it disappears for A, and A can't send a new one
- [ ] Admin suspends A → A's posts close → A can't reopen them (Post again fails)
- [ ] Settings → Privacy → Your reports: a report you filed shows "Waiting for review", then "Reviewed" after an admin resolves it

**Only my school (new default)**
- [ ] A new account: Settings → Privacy shows "Only my school" selected
- [ ] An OLD account that never touched Privacy is no longer visible to C (other school)
- [ ] A and C both turn on Anywhere → they see each other's posts/profile cards again
- [ ] A chats with C (other school): no call or calendar button; "Calls are only between students at the same school" if forced
- [ ] A ↔ B (same school): call + schedule buttons work as before

**Text filter**
- [ ] Bio "add my snap: maya22" → not saved, error toast. Bio "I love Emily Dickinson" → saves
- [ ] Swap post summary with a phone number → refused with a message
- [ ] Adding the topic "f.u.c.k" → refused; "Moby Dick" → allowed
- [ ] Settings name "StudySwap Admin" → refused

**Chat**
- [ ] Empty chat shows the starter message button + 3 short rules; pressing it fills the box (doesn't send)
- [ ] Quick reply buttons fill the box
- [ ] Hover (or tap on a phone) a message → 👍 and Pin; 👍 count shows for both people; Pin shows the bar at the top; Unpin removes it
- [ ] "B helped me" checkbox: B sees "✓ A says you helped"
- [ ] B sends A a message while A is on Home → Connections badge + tab title "(1) StudySwap"; opening the chat clears it
- [ ] Turn on pop-ups → with StudySwap open in another tab, a new message shows a pop-up WITHOUT the message text
- [ ] In a chat with another school, clicking a link asks "Leaving StudySwap" first

**Home**
- [ ] "Since you were last here" shows new requests/unread chats; × hides it
- [ ] "Get set up" checklist ticks items as you add topics, a bio, free times
- [ ] School with < 5 students shows "Invite classmates" (share menu on phones, copy on computers)
- [ ] Pause all → posts show "Paused", classmates can't see them → Resume all brings them back
- [ ] Hide on a suggested swap → gone, Undo brings it back
- [ ] Done → rating has "Could you explain this now?" + "didn't show up" → saves; admin page counts them
- [ ] Learning hours → Helping hours log downloads a CSV (or says you have no helping time yet)
- [ ] Study timer: stop → one session saved (hours go up once)

**Account + data**
- [ ] Settings → Account → Download my data → a JSON file with your profile, posts, connections, messages you sent
- [ ] Change school or level: 8th grader → High school + new school works; trying again right away is refused (90 days)
- [ ] Delete account (test account!) → the other person's chat no longer shows its messages

**Other**
- [ ] Scheduler: Reschedule cancels the old invite and opens a new one; partner's time zone shows if different
- [ ] Phone: "Add to Home Screen" shows the StudySwap icon; opens full screen
- [ ] Turn Wi-Fi off → "You're offline" message; on → "back online"
- [ ] Admin page shows "Impact so far" tiles
- [ ] parents.html ↔ parents-es.html links work
