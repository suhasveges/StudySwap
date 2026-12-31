// Automatic tests for firestore.rules.
// They run against the Firebase emulator: a fake, empty database on your own computer.
// Nothing here touches the real StudySwap database, and no real emails are needed.
//
// How to run (from the StudySwap folder; needs Java, see tests/rules/README.md):
//   npx firebase-tools emulators:exec --only firestore --project demo-studyswap "npm --prefix tests/rules test"
//
// Each test: put some sample data in the fake database (rules switched off), then act as one
// student and check the rules ALLOW (assertSucceeds) or REFUSE (assertFails) what they try.
import { test, before, after, beforeEach, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, writeBatch,
  serverTimestamp, deleteField, Timestamp
} from 'firebase/firestore';

const RULES = readFileSync(fileURLToPath(new URL('../../firestore.rules', import.meta.url)), 'utf8');
let env;

const ago = (days) => Timestamp.fromMillis(Date.now() - days * 86400000);
const inDays = (days) => Timestamp.fromMillis(Date.now() + days * 86400000);

// ---------- Sample students ----------
// alice, bob: high school at Plano West (same school). cara: high school at another school.
// dan: middle school at Plano West. eve: 15-year-old high schooler.
const S1 = 'Plano West Senior High School';
const S2 = 'Jasper High School';
const people = {
  alice: { firstName: 'Alice', lastName: 'Adams', level: 'high', grade: '10', school: S1, birthdate: '2010-05-01' },
  bob: { firstName: 'Bob', lastName: 'Brown', level: 'high', grade: '11', school: S1, birthdate: '2009-09-09' },
  cara: { firstName: 'Cara', lastName: 'Cruz', level: 'high', grade: '10', school: S2, birthdate: '2010-02-02' },
  dan: { firstName: 'Dan', lastName: 'Diaz', level: 'middle', grade: '8', school: S1, birthdate: '2012-03-01' },
  eve: { firstName: 'Eve', lastName: 'Evans', level: 'high', grade: '10', school: S1, birthdate: '2011-06-01' }
};
const userDoc = (uid, extra = {}) => ({
  ...people[uid], country: 'US', schoolFromList: true, createdAt: ago(100),
  termsVersion: '2026-11-07', termsAcceptedAt: ago(100), ...extra
});
const profileDoc = (uid, extra = {}) => ({
  firstName: people[uid].firstName, lastInitial: people[uid].lastName[0], level: people[uid].level,
  school: people[uid].school, avatarColor: 'blue', cover: 'graph', skills: ['Algebra'], suggest: true,
  updatedAt: ago(1), reach: 'school', country: 'US', grade: people[uid].grade, ...extra
});
const pair = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const card = (uid) => ({ firstName: people[uid].firstName, lastInitial: people[uid].lastName[0], avatarColor: 'blue' });
const connDoc = (a, b, status = 'accepted', extra = {}) => ({
  members: [a, b].sort(), requester: a, addressee: b, status, school: people[a].school, topic: 'Algebra',
  cards: { [a]: card(a), [b]: card(b) }, createdAt: ago(10), updatedAt: ago(10), ...extra
});

// Put data in with the rules switched off
async function seed(fn) { await env.withSecurityRulesDisabled(async (ctx) => { await fn(ctx.firestore()); }); }
// The database as a signed-in student (verified email unless told otherwise)
const as = (uid, verified = true) => env.authenticatedContext(uid, { email_verified: verified }).firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-studyswap', firestore: { rules: RULES } });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    for (const uid of Object.keys(people)) {
      await setDoc(doc(db, 'users', uid), userDoc(uid));
      await setDoc(doc(db, 'profiles', uid), profileDoc(uid));
    }
  });
});

// ---------- Sign-up + verified email ----------
describe('Verified email', () => {
  const post = (uid, extra = {}) => ({
    uid, firstName: people[uid].firstName, lastInitial: people[uid].lastName[0], level: people[uid].level,
    school: people[uid].school, avatarColor: 'blue', topic: 'Quadratics', offers: ['Biology'], course: '',
    deadline: '', details: 'Need help with the quiz', status: 'open', createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(), reach: 'school', country: 'US', ...extra
  });
  test('a NEW account can save its sign-up record before verifying its email', async () => {
    const db = env.authenticatedContext('newbie', { email_verified: false }).firestore();
    await assertSucceeds(setDoc(doc(db, 'users', 'newbie'), {
      firstName: 'New', lastName: 'Person', country: 'US', birthdate: '2010-01-01', level: 'high', grade: '10',
      school: S1, schoolFromList: true, createdAt: serverTimestamp(), termsVersion: '2026-11-07', termsAcceptedAt: serverTimestamp()
    }));
  });
  test('an UNVERIFIED email cannot post a swap', async () => {
    await assertFails(setDoc(doc(as('alice', false), 'requests', 'p1'), post('alice')));
  });
  test('a verified email can post a swap', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'requests', 'p1'), post('alice')));
  });
  test('a post can’t claim "Anywhere" when the student’s record says Only my school', async () => {
    await assertFails(setDoc(doc(as('alice'), 'requests', 'p1'), post('alice', { reach: 'all-schools' })));
  });
});

// ---------- Anywhere is off by default ----------
describe('Only my school is the default', () => {
  test('an old "anywhere" record does NOT show a student to another school', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'users', 'alice'), userDoc('alice', { reach: 'anywhere' }));
      await setDoc(doc(db, 'profiles', 'cara'), profileDoc('cara', { reach: 'anywhere' }));
    });
    await assertFails(getDoc(doc(as('alice'), 'profiles', 'cara')));
  });
  test('two students who BOTH turned on Anywhere (same level) can see each other', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'users', 'alice'), userDoc('alice', { reach: 'all-schools' }));
      await setDoc(doc(db, 'profiles', 'cara'), profileDoc('cara', { reach: 'all-schools' }));
    });
    await assertSucceeds(getDoc(doc(as('alice'), 'profiles', 'cara')));
    await assertSucceeds(getDocs(query(collection(as('alice'), 'profiles'), where('reach', '==', 'all-schools'),
      where('level', '==', 'high'), where('country', '==', 'US'), where('suggest', '==', true))));
  });
  test('only ONE of them turned on Anywhere: still hidden', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'profiles', 'cara'), profileDoc('cara', { reach: 'all-schools' })); });
    await assertFails(getDoc(doc(as('alice'), 'profiles', 'cara')));
  });
  test('a different level never matches, even with Anywhere on', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'users', 'dan'), userDoc('dan', { reach: 'all-schools', school: 'Lake Middle School' }));
      await setDoc(doc(db, 'profiles', 'cara'), profileDoc('cara', { reach: 'all-schools' }));
    });
    await assertFails(getDoc(doc(as('dan'), 'profiles', 'cara')));
  });
  test('an old "anywhere" student’s profile copy gets fixed to "school" (and can’t stay "anywhere")', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'users', 'alice'), userDoc('alice', { reach: 'anywhere' })); });
    const p = { ...profileDoc('alice'), updatedAt: serverTimestamp() };
    await assertFails(setDoc(doc(as('alice'), 'profiles', 'alice'), { ...p, reach: 'anywhere' }));
    await assertSucceeds(setDoc(doc(as('alice'), 'profiles', 'alice'), { ...p, reach: 'school' }));
  });
  test('classmates at the same school still see each other', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'profiles', 'bob')));
  });
});

// ---------- Connection requests ----------
describe('Connection requests', () => {
  const request = (cards) => ({
    members: ['alice', 'bob'], requester: 'alice', addressee: 'bob', status: 'pending', school: S1, topic: 'Algebra',
    cards, createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  test('a request with the real names is allowed', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'connections', 'alice_bob'), request({ alice: card('alice'), bob: card('bob') })));
  });
  test('a request pretending to be someone else (fake name) is refused', async () => {
    await assertFails(setDoc(doc(as('alice'), 'connections', 'alice_bob'),
      request({ alice: { ...card('alice'), firstName: 'Ms. Johnson' }, bob: card('bob') })));
  });
  test('a fake name for the OTHER person is refused too', async () => {
    await assertFails(setDoc(doc(as('alice'), 'connections', 'alice_bob'),
      request({ alice: card('alice'), bob: { ...card('bob'), firstName: 'Robert' } })));
  });
  test('a wrong last initial is refused', async () => {
    await assertFails(setDoc(doc(as('alice'), 'connections', 'alice_bob'),
      request({ alice: { ...card('alice'), lastInitial: 'Z' }, bob: card('bob') })));
  });
  test('the asker can NOT delete a declined request (so they can’t ask again and again)', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'connections', 'alice_bob'), connDoc('alice', 'bob', 'declined')); });
    await assertFails(deleteDoc(doc(as('alice'), 'connections', 'alice_bob')));
  });
  test('the person who declined CAN delete it', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'connections', 'alice_bob'), connDoc('alice', 'bob', 'declined')); });
    await assertSucceeds(deleteDoc(doc(as('bob'), 'connections', 'alice_bob')));
  });
  test('either person can still remove an ACCEPTED connection', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'connections', 'alice_bob'), connDoc('alice', 'bob')); });
    await assertSucceeds(deleteDoc(doc(as('alice'), 'connections', 'alice_bob')));
  });
  test('the person asked can accept', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'connections', 'alice_bob'), connDoc('alice', 'bob', 'pending')); });
    await assertSucceeds(updateDoc(doc(as('bob'), 'connections', 'alice_bob'), { status: 'accepted', updatedAt: serverTimestamp() }));
  });
});

// ---------- Chat ----------
describe('Chat', () => {
  beforeEach(async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'connections', 'alice_bob'), connDoc('alice', 'bob'));
      await setDoc(doc(db, 'connections', 'alice_bob', 'messages', 'm1'), { from: 'bob', text: 'hi', sentAt: ago(1) });
      await setDoc(doc(db, 'connections', 'alice_bob', 'messages', 'm2'), { from: 'alice', text: 'hello', sentAt: ago(1) });
    });
  });
  test('sending a message + "newest message" time together works (what the app does)', async () => {
    const db = as('alice');
    const b = writeBatch(db);
    b.set(doc(collection(db, 'connections', 'alice_bob', 'messages')), { from: 'alice', text: 'Want to study?', sentAt: serverTimestamp() });
    b.update(doc(db, 'connections', 'alice_bob'), { lastMsgAt: serverTimestamp(), lastFrom: 'alice' });
    await assertSucceeds(b.commit());
  });
  test('you can’t mark the newest message as from the OTHER person', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'connections', 'alice_bob'), { lastMsgAt: serverTimestamp(), lastFrom: 'bob' }));
  });
  test('reading the chat works for the two members', async () => {
    await assertSucceeds(getDocs(query(collection(as('bob'), 'connections', 'alice_bob', 'messages'), where('sentAt', '>=', ago(10)))));
  });
  test('👍: you can add your own', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'connections', 'alice_bob', 'messages', 'm1'), { 'thumbs.alice': true }));
  });
  test('👍: you can’t add one for the other person', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'connections', 'alice_bob', 'messages', 'm1'), { 'thumbs.bob': true }));
  });
  test('👍: you can take yours away', async () => {
    await seed(async (db) => { await updateDoc(doc(db, 'connections', 'alice_bob', 'messages', 'm1'), { thumbs: { alice: true } }); });
    await assertSucceeds(updateDoc(doc(as('alice'), 'connections', 'alice_bob', 'messages', 'm1'), { 'thumbs.alice': deleteField() }));
  });
  test('you can’t edit the text of a message', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'connections', 'alice_bob', 'messages', 'm1'), { text: 'edited' }));
  });
  test('you can delete a message YOU sent (account deletion)', async () => {
    await assertSucceeds(deleteDoc(doc(as('alice'), 'connections', 'alice_bob', 'messages', 'm2')));
  });
  test('you can NOT delete the other person’s message', async () => {
    await assertFails(deleteDoc(doc(as('alice'), 'connections', 'alice_bob', 'messages', 'm1')));
  });
  test('pin: allowed as yourself', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'connections', 'alice_bob'), { pin: { text: 'Desmos link', by: 'alice', at: serverTimestamp() } }));
  });
  test('pin: can’t pretend the other person pinned it', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'connections', 'alice_bob'), { pin: { text: 'x', by: 'bob', at: serverTimestamp() } }));
  });
  test('unpin works', async () => {
    await seed(async (db) => { await updateDoc(doc(db, 'connections', 'alice_bob'), { pin: { text: 'x', by: 'bob', at: ago(1) } }); });
    await assertSucceeds(updateDoc(doc(as('alice'), 'connections', 'alice_bob'), { pin: deleteField() }));
  });
  test('"they helped me": you can tick your own box', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'connections', 'alice_bob'), { 'gotHelp.alice': true }));
  });
  test('"they helped me": you can’t tick the other person’s box', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'connections', 'alice_bob'), { 'gotHelp.bob': true }));
  });
  test('a blocked pair can’t message', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'blocks', 'bob_alice'), { blocker: 'bob', blocked: 'alice', card: card('alice'), createdAt: ago(1) }); });
    await assertFails(setDoc(doc(as('alice'), 'connections', 'alice_bob', 'messages', 'm9'), { from: 'alice', text: 'hey', sentAt: serverTimestamp() }));
  });
});

// ---------- Suspensions, reports, swap posts ----------
describe('Posts, reports and suspensions', () => {
  test('a suspended student can’t reopen a post an admin closed', async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'requests', 'p1'), { uid: 'alice', school: S1, status: 'closed', topic: 'x', offers: ['y'], createdAt: ago(5), updatedAt: ago(1) });
      await setDoc(doc(db, 'suspended', 'alice'), { by: 'admin', reason: 'test', reportId: 'r1', at: ago(1) });
    });
    await assertFails(updateDoc(doc(as('alice'), 'requests', 'p1'), { status: 'open', updatedAt: serverTimestamp() }));
  });
  test('a normal student can pause and resume their post', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'requests', 'p1'), { uid: 'alice', school: S1, status: 'open', topic: 'x', offers: ['y'], createdAt: ago(5), updatedAt: ago(1) }); });
    await assertSucceeds(updateDoc(doc(as('alice'), 'requests', 'p1'), { status: 'paused', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as('alice'), 'requests', 'p1'), { status: 'open', updatedAt: serverTimestamp() }));
  });
  test('you can read the status of a report YOU filed', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'reports', 'r1'), { reporter: 'alice', targetUid: 'bob', status: 'new', school: S1 }); });
    await assertSucceeds(getDoc(doc(as('alice'), 'reports', 'r1')));
    await assertSucceeds(getDocs(query(collection(as('alice'), 'reports'), where('reporter', '==', 'alice'))));
  });
  test('the reported person can NOT read the report', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'reports', 'r1'), { reporter: 'alice', targetUid: 'bob', status: 'new', school: S1 }); });
    await assertFails(getDoc(doc(as('bob'), 'reports', 'r1')));
  });
  test('swap rating with the new questions (explain it back, no-show)', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'requests', 'p1'), { uid: 'alice', school: S1, status: 'solved', topic: 'x', offers: ['y'], createdAt: ago(5), updatedAt: ago(1) }); });
    const fb = { uid: 'alice', requestId: 'p1', stars: 5, note: '', school: S1, createdAt: serverTimestamp() };
    await assertFails(setDoc(doc(as('alice'), 'swapFeedback', 'p1_alice'), { ...fb, canExplain: 'maybe' }));
    await assertSucceeds(setDoc(doc(as('alice'), 'swapFeedback', 'p1_alice'), { ...fb, canExplain: 'yes', noShow: true }));
  });
});

// ---------- Calls: same school only ----------
describe('Calls', () => {
  const call = (from, to) => ({
    caller: from, callee: to, connId: pair(from, to), status: 'ringing', offer: 'v=0', answer: '', sharer: '',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  const invite = (from, to) => ({
    from, to, members: [from, to], connId: pair(from, to), startAt: inDays(2), minutes: 30, topic: '',
    status: 'pending', cancelledBy: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  beforeEach(async () => {
    await seed(async (db) => {
      await setDoc(doc(db, 'connections', 'alice_bob'), connDoc('alice', 'bob'));
      await setDoc(doc(db, 'connections', 'alice_cara'), connDoc('alice', 'cara'));
    });
  });
  test('calling a connection at your school works', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'calls', 'c1'), call('alice', 'bob')));
  });
  test('calling a connection at ANOTHER school is refused', async () => {
    await assertFails(setDoc(doc(as('alice'), 'calls', 'c1'), call('alice', 'cara')));
  });
  test('scheduling a call: same school works, another school is refused', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'scheduledCalls', 's1'), invite('alice', 'bob')));
    await assertFails(setDoc(doc(as('alice'), 'scheduledCalls', 's2'), invite('alice', 'cara')));
  });
});

// ---------- Study sessions ----------
describe('Study timer', () => {
  test('one session per timer: the right id works, a made-up id is refused', async () => {
    const started = ago(30 / 1440);   // 30 minutes ago
    await seed(async (db) => { await setDoc(doc(db, 'timers', 'alice'), { topic: 'Algebra', kind: 'learning', startedAt: started }); });
    const s = { uid: 'alice', topic: 'Algebra', kind: 'learning', startedAt: started, endedAt: serverTimestamp(), minutes: 20 };
    await assertFails(setDoc(doc(as('alice'), 'sessions', 'random-id'), s));
    await assertSucceeds(setDoc(doc(as('alice'), 'sessions', `alice_${started.toMillis()}`), s));
  });
  test('a session can’t claim more minutes than really passed', async () => {
    const started = ago(10 / 1440);   // 10 minutes ago
    await seed(async (db) => { await setDoc(doc(db, 'timers', 'alice'), { topic: 'Algebra', kind: 'learning', startedAt: started }); });
    await assertFails(setDoc(doc(as('alice'), 'sessions', `alice_${started.toMillis()}`),
      { uid: 'alice', topic: 'Algebra', kind: 'learning', startedAt: started, endedAt: serverTimestamp(), minutes: 120 }));
  });
});

// ---------- Change school or level ----------
describe('Change school or level', () => {
  const move = (extra) => ({ schoolChangedAt: serverTimestamp(), schoolFromList: true, ...extra });
  test('8th grader moves up to high school', async () => {
    await assertSucceeds(updateDoc(doc(as('dan'), 'users', 'dan'), move({ level: 'high', grade: '9', school: S1 })));
  });
  test('a 16-year-old high schooler moves up to college', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'users', 'alice'), move({ level: 'college', grade: 'fr', school: 'Some University' })));
  });
  test('transfer to another high school (same level)', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'users', 'alice'), move({ school: S2 })));
  });
  test('moving DOWN a level (high school -> middle school) is refused', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users', 'alice'), move({ level: 'middle', grade: '8' })));
  });
  test('a 15-year-old can’t move to college (age must fit)', async () => {
    await assertFails(updateDoc(doc(as('eve'), 'users', 'eve'), move({ level: 'college', grade: 'fr', school: 'Some University' })));
  });
  test('changing again within 90 days is refused', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'users', 'bob'), userDoc('bob', { schoolChangedAt: ago(10) })); });
    await assertFails(updateDoc(doc(as('bob'), 'users', 'bob'), move({ school: S2 })));
  });
  test('changing school without the "changed at" time is refused', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users', 'alice'), { school: S2 }));
  });
  test('normal edits (grade, name) still work, and the cooldown can’t be reset by hand', async () => {
    await seed(async (db) => { await setDoc(doc(db, 'users', 'bob'), userDoc('bob', { schoolChangedAt: ago(10) })); });
    await assertSucceeds(updateDoc(doc(as('bob'), 'users', 'bob'), { grade: '12', firstName: 'Bobby' }));
    await assertFails(updateDoc(doc(as('bob'), 'users', 'bob'), { schoolChangedAt: ago(200) }));
  });
  test('birthdate still can’t change', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users', 'alice'), { birthdate: '2000-01-01' }));
  });
});
