// Load and save the signed-in person's profile and settings in Firestore.
// Used by Settings (to save) and by Home / Profile (to show real data).
//
// Where things live (see firestore.rules for who can read each one):
//   users/{uid}         private details from sign-up (name, birthdate, school...). Owner only.
//   profiles/{uid}      name, level, grade, school, avatar color, cover, topics you can help with
//                       (+ skillLevels: the level of each topic, see TOPIC_LEVELS in requests.js).
//                       Students at your school can see it, so they can find a mutual swap.
//   profileMore/{uid}   bio + who can see it ("class" or "connections"). (headline and courses
//                       are no longer used; they are always saved empty.)
//   profileWants/{uid}  topics you want help with (+ wantLevels) + who can see them.
//   profilePhotos/{uid} your profile photo (a small JPEG saved as text, '' = none) + who can see it.
//   reach (on profiles, profileMore, profileWants and swap posts): 'all-schools' = students at
//                       your level at other schools in your country can find you too, 'school' =
//                       only your school (the default; the old value 'anywhere' also means this). Each also carries a copy of your country (and level).
//                       Your choice is saved in users/{uid}; these copies must match it (rules).
//   settings/{uid}      old notification choices (no longer used; still deleted with the account).
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, collection, query, where, getDocs
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import { db } from './firebase.js';
import { paired, levelsOf, ANYWHERE, clearListCache } from './requests.js';

export const DEFAULTS = {
  avatarColor: 'blue', cover: 'graph', skills: [], skillLevels: [], suggest: true,
  headline: '', bio: '', courses: [], profileVis: 'class',
  wants: [], wantLevels: [], wantsVis: 'class',
  photo: '', photoVis: 'connections'
};

// Everything about me, merged with defaults for anything not saved yet.
export async function loadMine(uid) {
  const [p, m, w, ph] = await Promise.all([
    getDoc(doc(db, 'profiles', uid)),
    getDoc(doc(db, 'profileMore', uid)),
    getDoc(doc(db, 'profileWants', uid)),
    getDoc(doc(db, 'profilePhotos', uid))
  ]);
  const out = { ...DEFAULTS };
  if (p.exists()) {
    const d = p.data();
    Object.assign(out, { avatarColor: d.avatarColor, cover: d.cover, skills: d.skills || [], skillLevels: levelsOf(paired(d.skills, d.skillLevels)), suggest: d.suggest });
  }
  if (m.exists()) {
    const d = m.data();
    Object.assign(out, { headline: d.headline || '', bio: d.bio || '', courses: d.courses || [], profileVis: d.vis });
  }
  if (w.exists()) {
    const d = w.data();
    Object.assign(out, { wants: d.wants || [], wantLevels: levelsOf(paired(d.wants, d.wantLevels)), wantsVis: d.vis });
  }
  if (ph.exists()) {
    const d = ph.data();
    Object.assign(out, { photo: isPhoto(d.photo) ? d.photo : '', photoVis: d.vis === 'class' ? 'class' : 'connections' });
  }
  out.exists = p.exists();
  return out;
}

// Save the three profile documents together (all succeed or none do).
// `me` comes from auth-guard (uid, first, last, school, levelKey).
export async function saveProfile(me, data) {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const reach = reachOf(me);
  batch.set(doc(db, 'profiles', me.uid), {
    firstName: me.first,
    lastInitial: (me.last || '').charAt(0).toUpperCase(),
    level: me.levelKey,
    ...(me.grade ? { grade: me.grade } : {}),   // shown on your profile card
    school: me.school,
    reach,
    country: me.country,
    avatarColor: data.avatarColor,
    cover: data.cover,
    skills: data.skills.slice(0, 8),
    skillLevels: levelsOf(paired(data.skills, data.skillLevels)).slice(0, 8),
    suggest: !!data.suggest,
    updatedAt: now
  });
  batch.set(doc(db, 'profileMore', me.uid), {
    school: me.school,
    level: me.levelKey,
    reach,
    country: me.country,
    headline: '',
    bio: data.bio.slice(0, 160),
    courses: [],
    vis: data.profileVis === 'connections' ? 'connections' : 'class',
    updatedAt: now
  });
  batch.set(doc(db, 'profileWants', me.uid), {
    school: me.school,
    level: me.levelKey,
    reach,
    country: me.country,
    wants: data.wants.slice(0, 8),
    wantLevels: levelsOf(paired(data.wants, data.wantLevels)).slice(0, 8),
    vis: data.wantsVis === 'connections' ? 'connections' : 'class',
    updatedAt: now
  });
  await batch.commit();
}

// ---------- Where to find swaps: "Anywhere" or "Only my school" ----------
export const reachOf = (me) => (me.reach === ANYWHERE ? ANYWHERE : 'school');

// Change it: your private record first (the rules check every copy against it), then the copies.
export async function saveReach(me, reach) {
  const next = reach === ANYWHERE ? ANYWHERE : 'school';
  await updateDoc(doc(db, 'users', me.uid), { reach: next });
  clearListCache();
  me.reach = next;
  if (window.StudySwapMe) window.StudySwapMe.reach = next;
  await syncMyReach(me);
}

// Make sure every copy (profile, bio, wanted topics, swap posts) matches your choice.
// Runs on every page visit, so accounts made before "Anywhere" existed get it, and
// nothing can quietly drop out of other schools' lists.
export async function syncMyReach(me) {
  const reach = reachOf(me);
  const wanted = (withLevel) => (withLevel ? { reach, country: me.country, level: me.levelKey } : { reach, country: me.country });
  const differs = (data, want) => Object.keys(want).some((k) => data[k] !== want[k]);
  const refs = ['profiles', 'profileMore', 'profileWants'].map((c) => doc(db, c, me.uid));
  const [docs, posts] = await Promise.all([
    Promise.all(refs.map((r) => getDoc(r))),
    getDocs(query(collection(db, 'requests'), where('school', '==', me.school), where('uid', '==', me.uid)))
  ]);
  let changes = 0;
  // The three profile parts together...
  const batch = writeBatch(db);
  docs.forEach((d, i) => {
    if (!d.exists() || !differs(d.data(), wanted(i > 0))) return;
    batch.update(d.ref, { ...wanted(i > 0), updatedAt: serverTimestamp() });
    changes++;
  });
  if (changes) await batch.commit();
  // ...then each swap post on its own (keeps each write small for the rules)
  for (const d of posts.docs) {
    if (!differs(d.data(), wanted(false))) continue;
    await updateDoc(d.ref, { ...wanted(false), updatedAt: serverTimestamp() });
    changes++;
  }
  return changes;
}

// ---------- Profile photo ----------
// A photo is a small JPEG saved as text: "data:image/jpeg;base64,....". Only that exact
// shape is accepted (the Security Rules check it too), so it's safe to show as an image.
export const isPhoto = (v) => typeof v === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v);

// Show a photo inside an avatar circle (or go back to the colored initials if there's none).
export function paintAvatar(el, photo) {
  if (!el) return;
  if (isPhoto(photo)) { el.style.backgroundImage = `url("${photo}")`; el.classList.add('has-photo'); }
  else { el.style.backgroundImage = ''; el.classList.remove('has-photo'); }
}

// Someone's photo, if the Security Rules let me see it ('' = none or hidden from me).
// Remembered for this page visit, so each person's photo is only read once.
const photoCache = new Map();
export function loadPhoto(uid) {
  if (!photoCache.has(uid)) {
    photoCache.set(uid, getDoc(doc(db, 'profilePhotos', uid))
      .then((d) => (d.exists() && isPhoto(d.data().photo) ? d.data().photo : ''))
      .catch(() => ''));   // permission denied = they chose "Only people I've connected with"
  }
  return photoCache.get(uid);
}

// Save a new photo ('' removes it). vis = who can see it ('class' or 'connections').
// merge: true so changing the photo never touches the privacy choice, and the other way around.
export async function savePhoto(me, photo, vis) {
  await setDoc(doc(db, 'profilePhotos', me.uid), {
    school: me.school, photo: isPhoto(photo) ? photo : '',
    vis: vis === 'class' ? 'class' : 'connections', updatedAt: serverTimestamp()
  }, { merge: true });
}
export async function savePhotoVis(me, vis) {
  await setDoc(doc(db, 'profilePhotos', me.uid), {
    school: me.school, vis: vis === 'class' ? 'class' : 'connections', updatedAt: serverTimestamp()
  }, { merge: true });
}

// Change first/last name: the private record and (if it exists) the public profile, together.
export async function saveName(uid, firstName, lastName, profileExists) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), { firstName, lastName });
  if (profileExists) {
    batch.update(doc(db, 'profiles', uid), {
      firstName, lastInitial: lastName.charAt(0).toUpperCase(), updatedAt: serverTimestamp()
    });
  }
  await batch.commit();
}

// Change your grade (Settings > Account): the private record and (if it exists) your profile card, together.
// The Security Rules check the grade fits your level and that both copies match.
export async function saveGrade(uid, grade, profileExists) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), { grade });
  if (profileExists) batch.update(doc(db, 'profiles', uid), { grade, updatedAt: serverTimestamp() });
  await batch.commit();
}

// Delete everything this person has stored. (The login itself is deleted separately.)
export async function deleteMyData(uid) {
  for (const c of ['profilePhotos', 'profiles', 'profileMore', 'profileWants', 'settings', 'prefs', 'users']) {
    await deleteDoc(doc(db, c, uid));
  }
}

// Someone else's profile, as much as the Security Rules let me see.
//   null                    = not available (other school, deleted, or no profile yet)
//   { ...profile, more, wants, moreLocked, wantsLocked }
//   more/wants are null when locked (they chose "Only people I've connected with")
export async function loadPublicProfile(uid) {
  let p;
  try { p = await getDoc(doc(db, 'profiles', uid)); } catch (err) { return null; }
  if (!p.exists()) return null;
  const part = async (c) => {
    try { const d = await getDoc(doc(db, c, uid)); return { data: d.exists() ? d.data() : {}, locked: false }; }
    catch (err) { return { data: null, locked: true }; }   // permission denied = hidden from me
  };
  const [more, wants, photo] = await Promise.all([part('profileMore'), part('profileWants'), part('profilePhotos')]);
  return {
    uid, ...p.data(),
    photo: photo.data && isPhoto(photo.data.photo) ? photo.data.photo : '',
    more: more.data, moreLocked: more.locked,
    wants: wants.data ? (wants.data.wants || []) : null, wantsLocked: wants.locked,
    wantLevels: wants.data ? levelsOf(paired(wants.data.wants, wants.data.wantLevels)) : []
  };
}
