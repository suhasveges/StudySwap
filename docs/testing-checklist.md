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
