# Security Rules tests

52 automatic checks that `firestore.rules` allows what it should and refuses what it shouldn't
(verified email, Only my school default, real names on requests, chat, calls same-school only,
study timer, change school or level...). They run on the **Firebase emulator**: a fake, empty
database on your own computer. They never touch the real StudySwap data.

## One-time setup
1. Install **Java 21** (free). Mac: `brew install openjdk@21`. Windows: install "Microsoft Build of OpenJDK 21" or Temurin 21.
2. In the StudySwap folder: `npm --prefix tests/rules install`

## Run them (from the StudySwap folder)
Mac (Java from Homebrew isn't on the PATH by default, so add it for this command):
```
PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH" npx firebase-tools emulators:exec --only firestore --project demo-studyswap "npm --prefix tests/rules test"
```
Windows (if `java -version` works in a new terminal):
```
npx firebase-tools emulators:exec --only firestore --project demo-studyswap "npm --prefix tests/rules test"
```
The end should say `fail 0`. Run them **before every rules deploy**.

`demo-studyswap` is a pretend project name: the emulator only runs locally with it, so nothing can reach the real project.
