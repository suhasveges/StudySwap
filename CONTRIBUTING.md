# Contributing to StudySwap

Thanks for helping! StudySwap is for students who may be minors, so safety and privacy come before new features.

## Ideas and bugs
- **Bug:** open an issue with the [Bug report](https://github.com/suhasveges/StudySwap/issues/new/choose) form. Please don't include passwords or anyone's personal details.
- **Idea:** use the Feature idea form, or **Settings > Share an idea** in the app.
- **Security problem:** don't open an issue; see [SECURITY.md](SECURITY.md).

## Change the code
1. Setup (Mac or Windows): see "Run it yourself" in the [README](README.md).
2. `git checkout main`, `git pull`, then make a branch for **one** change.
3. If you changed `firestore.rules`, run the rules tests before you push: `npm run test:rules` (setup in [tests/rules/README.md](tests/rules/README.md)).
4. Push and open a pull request. The other team member reviews and merges. Nobody commits straight to `main`.

## Rules we keep
- Plain HTML, CSS and JavaScript in `public/`, no build step. Paths use forward slashes so everything works on Mac and Windows.
- Everything stays on Firebase's free plan: no Cloud Functions, no paid services.
- No API keys or secrets in the repo, ever.
- Every match is mutual and explained in plain words. No made-up match percentages.
- Chat is text and links only. Calls are audio and screen share only, never recorded.
- Every new Security Rule needs a test in `tests/rules/rules.test.js`.
