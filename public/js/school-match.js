// Makes sure everyone at the same school ends up with the SAME school name, because
// matching (and the Security Rules) compare school names exactly.
// No AI and no server: it compares the typed name with data/schools.json.
//
//   matchSchool('plano west hs', list)
//     -> { kind: 'exact', value: 'Plano West Senior High School' }   same school, just written differently
//   matchSchool('plano wst high', list)
//     -> { kind: 'suggest', value: 'Plano Wst High School', options: ['Plano West Senior High School', ...] }
//   matchSchool('st marks school of texas', list, 'TX')
//     -> { kind: 'new', value: 'St Marks School of Texas (TX)' }     not on the list: one standard spelling,
//                                                                    plus the state so it can't clash with
//                                                                    a school of the same name elsewhere
//
// Only formatting differences ("HS" vs "High School", capitals, periods, "Senior") count as the same
// school automatically. A spelling that is merely CLOSE is only suggested, never merged on its own:
// "Plano East High" and "Plano West High" are 2 letters apart but are different schools.
import { distance, allowed } from './spelling.js';

// Short forms -> one spelling. NOT_FIRST: only when it isn't the first word ("MS Smith Academy").
const SAME = {
  hs: 'high school', jh: 'junior high', jhs: 'junior high school', shs: 'senior high school',
  ms: 'middle school', mid: 'middle', hi: 'high', int: 'intermediate', intermed: 'intermediate',
  acad: 'academy', sch: 'school', schl: 'school', ctr: 'center', cntr: 'center', prep: 'preparatory',
  elem: 'elementary', univ: 'university', mt: 'mount', ft: 'fort', alt: 'alternative', echs: 'early college high school'
};
const NOT_FIRST = new Set(['hs', 'jh', 'ms', 'hi', 'int', 'mid']);
// Left out when comparing: "Plano West High" = "The Plano West Senior High School"
const IGNORE = new Set(['the', 'school', 'senior', 'campus']);
// Left out for "you typed only the start of the name": "Plano West" -> Plano West Senior High School
const LEVEL_WORDS = new Set(['high', 'middle', 'junior', 'intermediate', 'elementary']);

// Lowercase words with short forms spelled out: "Plano West H.S." -> plano west high school
export function schoolWords(text) {
  const raw = String(text || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[’'.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i], next = raw[i + 1];
    if (i > 0 && w === 'h' && next === 's') { out.push('high', 'school'); i++; continue; }
    if (i > 0 && w === 'j' && next === 'h') { out.push('junior', 'high'); i++; continue; }
    if ((w === 'jr' || w === 'sr') && (next === 'high' || next === 'hi')) { out.push(w === 'jr' ? 'junior' : 'senior'); continue; }
    if (SAME[w] && (i > 0 || !NOT_FIRST.has(w))) { out.push(...SAME[w].split(' ')); continue; }
    out.push(w);
  }
  return out;
}

// The comparison key: two names with the same key are the same school.
export const schoolKey = (text) => schoolWords(text).filter((w) => !IGNORE.has(w)).join(' ');
const coreKey = (key) => key.split(' ').filter((w) => !LEVEL_WORDS.has(w)).join(' ');

// ---------- One standard spelling for schools that aren't on the list ----------
const SMALL = new Set(['of', 'at', 'and', 'for', 'in', 'on', 'the']);
const UPPER = new Set(['isd', 'cisd', 'kipp', 'idea', 'stem', 'steam', 'ib', 'ap', 'cte', 'ii', 'iii', 'iv', 'ut', 'yes']);
function titleWord(w, first) {
  if (UPPER.has(w)) return w.toUpperCase();
  if (SMALL.has(w) && !first) return w;
  if (w.length > 2 && w.startsWith('mc')) return 'Mc' + w.charAt(2).toUpperCase() + w.slice(3);
  return w.charAt(0).toUpperCase() + w.slice(1);
}
// "plano west hs" and "Plano West High" -> "Plano West High School"
export function standardName(text) {
  const words = schoolWords(text);
  if (!words.length) return '';
  if (['high', 'middle', 'intermediate', 'elementary'].includes(words[words.length - 1])) words.push('school');
  return words.map((w, i) => titleWord(w, i === 0)).join(' ').slice(0, 150);
}

// ---------- The list, ready to search (built once per list) ----------
let indexFor = null, index = null;
function buildIndex(list) {
  if (indexFor === list) return index;
  const byKey = new Map();
  const byCity = new Map();
  const entries = list.map((name) => {
    // "Memorial High School (Frisco)": compare without the city, so "Memorial HS" finds every Memorial
    const key = schoolKey(name.replace(/\s*\([^)]*\)\s*$/, ''));
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(name);
    // ...and with the city too, so "Memorial HS Frisco" finds "Memorial High School (Frisco, TX)"
    const withCity = schoolKey(name.replace(/,\s*[A-Z]{2}\)\s*$/, ')'));
    if (withCity !== key) byCity.set(withCity, name);
    return { name, key, core: coreKey(key), words: key.split(' ') };
  });
  indexFor = list;
  index = { byKey, byCity, entries };
  return index;
}

// The key of each list name, for the "contains" search while typing (signup.js).
export function listKeys(list) { return buildIndex(list).entries.map((e) => e.key); }

const MAX_OPTIONS = 5;
const perWord = (w) => Math.max(1, allowed(w.length));   // at least 1 typo per word ("wst" -> west)
export function matchSchool(typed, list, tag) {
  // Typed a list name exactly, with its "(City, ST)"? That's the one.
  const lower = String(typed || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const typedExactly = (list || []).find((n) => n.toLowerCase() === lower);
  if (typedExactly) return { kind: 'exact', value: typedExactly };
  const base = String(typed || '').replace(/\s*\([^)]*\)\s*$/, '');   // drop a typed "(TX)" or "(City)"
  const key = schoolKey(base);
  const std = standardName(base);
  const value = std && tag ? `${std.slice(0, 140)} (${tag})` : std;
  if (!key) return { kind: 'none', value: '' };
  const { byKey, byCity, entries } = buildIndex(list || []);

  // 1. Same school, written differently (with or without the city)
  if (byCity.has(key)) return { kind: 'exact', value: byCity.get(key) };
  const same = byKey.get(key) || [];
  if (same.length === 1) return { kind: 'exact', value: same[0] };
  if (same.length > 1) return { kind: 'suggest', value, options: same.slice(0, MAX_OPTIONS) };

  // 2. Close spellings (same number of words, a few letters off) -> "Did you mean ...?"
  const words = key.split(' ');
  const max = Math.min(3, allowed(key.replace(/\s/g, '').length));
  const close = [];
  if (max > 0) {
    for (const e of entries) {
      if (e.words.length !== words.length) continue;
      const d = distance(key, e.key, max);
      // Each word must be close too, so "Coppel High" doesn't suggest "Hope High"
      if (d <= max && words.every((w, i) => distance(w, e.words[i], perWord(w)) <= perWord(w))) close.push({ name: e.name, d });
    }
  }
  close.sort((a, b) => a.d - b.d || a.name.localeCompare(b.name));
  // 3. Only the start of the name ("Plano West" -> Plano West Senior High School)
  const core = coreKey(key);
  const partial = core.length >= 4 ? entries.filter((e) => e.core === core).map((e) => e.name) : [];

  const options = [...new Set([...close.map((c) => c.name), ...partial])].slice(0, MAX_OPTIONS);
  return options.length ? { kind: 'suggest', value, options } : { kind: 'new', value };
}
