// Checks a topic a student typed, before it's added to their list.
// No AI and no server: it compares the text with the list in topic-list.js.
//
//   checkTopic('fwench', ['Biology'])
//     -> { kind: 'ok', value: 'French' }                       spelled right (capitals fixed)
//     -> { kind: 'ok', value: 'Biology', note: '...' }         a nickname ("bio") swapped for the full name
//     -> { kind: 'suggest', value: 'Fwench', options: ['French'] }   "Did you mean French?"
//     -> { kind: 'error', message: '...' }                     junk, rude, contact info, or already listed
//
// A real-looking topic that isn't on the list is allowed (kind 'ok'), just tidied.
import { TOPIC_LINES, UPPER, SPECIAL, SMALL, NOT_TOPICS, BLOCKED, BLOCKED_PARTS } from './topic-list.js';

export const MAX_LEN = 40;
const NUM_WORDS = { 1: 'i', 2: 'ii', 3: 'iii', 4: 'iv', one: 'i', two: 'ii', three: 'iii', four: 'iv' };

// A comparison key: lowercase, "&" -> "and", no punctuation (except C++ / C#), "2" -> "ii".
export function key(text) {
  return String(text || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[’']/g, '').replace(/[^a-z0-9+#\s]/g, ' ')
    .split(/\s+/).filter(Boolean).map((w) => NUM_WORDS[w] || w).join(' ');
}

// ---------- The list, ready to search ----------
const NAMES = [];                 // every correct name, in list order
const BY_KEY = new Map();         // key (name or nickname) -> correct name
const VOCAB = new Map();          // single words from names (4+ letters) -> how they're written
TOPIC_LINES.forEach((line) => {
  const [name, ...nicks] = line.split('|').map((s) => s.trim()).filter(Boolean);
  NAMES.push(name);
  [name, ...nicks].forEach((n) => { const k = key(n); if (k && !BY_KEY.has(k)) BY_KEY.set(k, name); });
  name.split(/[\s-]+/).forEach((w) => { const k = key(w); if (k.length >= 4 && !VOCAB.has(k)) VOCAB.set(k, w.replace(/[:,]/g, '')); });
});
const KEYS = [...BY_KEY.keys()];

// The correct name for a topic, if it's on the list (typed exactly, any capitals, or a nickname)
export const known = (text) => BY_KEY.get(key(text)) || '';

// ---------- Spelling distance ----------
// How many single-letter changes (add, remove, replace, swap two neighbours) turn a into b.
// Stops early once it's clearly more than `max`.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}
// Longer words can have more typos. Very short words aren't guessed at all.
const allowed = (len) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3);

// Names that are spelled close to `k`, closest first (at most 3)
function closeNames(k) {
  const max = allowed(k.replace(/\s/g, '').length);
  if (!max) return [];
  const hits = new Map();   // name -> best score
  const kw = k.split(' ');
  KEYS.forEach((cand) => {
    const d = distance(k, cand, max);
    if (d > max) return;
    // Several words: each word must be close on its own, so "NATO History" isn't "State History"
    if (kw.length > 1) {
      const cw = cand.split(' ');
      if (cw.length !== kw.length || kw.some((w, i) => distance(w, cw[i], allowed(w.length)) > allowed(w.length))) return;
    }
    const name = BY_KEY.get(cand);
    // closer is better; then same first letter; then similar length
    const score = d * 10 + (cand[0] === k[0] ? 0 : 3) + Math.min(Math.abs(cand.length - k.length), 2);
    if (!hits.has(name) || score < hits.get(name)) hits.set(name, score);
  });
  return [...hits].sort((x, y) => x[1] - y[1]).slice(0, 3).map(([n]) => n);
}

// Fix typos word by word, for topics that aren't on the list ("marine biolgy" -> "marine biology").
function fixWords(k) {
  let changed = false;
  const out = k.split(' ').map((w) => {
    if (w.length < 4 || VOCAB.has(w) || BY_KEY.has(w)) return w;
    const max = w.length <= 6 ? 1 : 2;
    let best = '', bestD = max + 1;
    VOCAB.forEach((_, v) => { const d = distance(w, v, max); if (d < bestD) { bestD = d; best = v; } });
    if (best) { changed = true; return best; }
    return w;
  });
  return changed ? out.join(' ') : '';
}

// ---------- Tidy capitals ----------
// "ap calc BC" -> "AP Calc BC", "acids AND bases" -> "Acids and Bases".
// Short words typed in capitals stay that way (like "NATO"), unless everything was in capitals.
export function tidy(text) {
  const clean = cleanText(text);
  const shouting = clean === clean.toUpperCase();
  let first = true;
  return clean.split(' ').map((word) => word.split('-').map((part) => {
    const isFirst = first;
    first = false;
    const k = part.toLowerCase().replace(/[^a-z0-9+#]/g, '');
    if (!k) return part;
    if (SPECIAL[k]) return SPECIAL[k];
    if (UPPER.has(k) || /^[a-z]{1,2}&[a-z]{1,2}$/i.test(part)) return part.toUpperCase();   // AP, E&M
    if (!isFirst && SMALL.has(k)) return part.toLowerCase();
    if (!shouting && part === part.toUpperCase() && /[A-Z]/.test(part) && k.length <= 5) return part;   // NATO
    if (!shouting && /[a-z][A-Z]/.test(part)) return part;                                               // McGraw
    const v = VOCAB.get(k);
    if (v && v !== v.toLowerCase() && v.slice(1) !== v.slice(1).toLowerCase()) return v;                 // a list word with odd capitals
    return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
  }).join('-')).join(' ');
}

// Keep letters, numbers, spaces and a few symbols topics use (C++, C#, Newton's, Physics C: E&M).
// Emoji and other symbols are dropped.
function cleanText(text) {
  return String(text || '').normalize('NFC').replace(/[‘’`´]/g, '\'')
    .replace(/[^\p{L}\p{N}\s+#&'.,:()\/-]/gu, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(/^[\s.,:\-'/]+|[\s.,:\-'/]+$/g, '');
}

// ---------- Things that aren't allowed ----------
function contactInfo(raw) {
  const t = raw.toLowerCase();
  if (/\S+@\S+\.\S+/.test(t)) return true;                                  // email
  if (/(^|\s)@\w/.test(t)) return true;                                     // @handle
  if (/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|me|ly|co|app|xyz|tv|link)\b/.test(t)) return true;   // link
  if ((t.replace(/[\s().-]/g, '').match(/\d{7,}/) || []).length) return true; // phone number
  return /\b(snap|snapchat|insta|instagram|ig|discord|tiktok|whatsapp|telegram|kik|venmo|cashapp)\b/.test(t);
}

function rude(raw) {
  // undo simple tricks like "sh1t" or "b!tch"
  const t = raw.toLowerCase().replace(/[0@4]/g, (c) => ({ 0: 'o', '@': 'a', 4: 'a' }[c]))
    .replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[5$]/g, 's');
  const ws = t.split(/[^a-z]+/).filter(Boolean);
  if (ws.some((w) => BLOCKED.has(w))) return true;
  return ws.some((w) => BLOCKED_PARTS.some((p) => w.includes(p)));
}

const ROMAN = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/;
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];
// Keyboard mashing and random letters: "asdfgh", "aaaa", "xkcdqz", "jjjj"
function gibberish(k) {
  const ws = k.split(' ').filter((w) => /[a-z]/.test(w));
  if (!ws.length) return true;   // only numbers or symbols
  return ws.some((w) => {
    if (ROMAN.test(w) || UPPER.has(w)) return false;
    if (/(.)\1\1/.test(w)) return true;                                     // "aaa"
    if (w.length >= 4 && ROWS.some((r) => r.includes(w) || [...r].reverse().join('').includes(w))) return true;
    if (w.length >= 4 && ROWS.some((r) => { for (let i = 0; i + 4 <= w.length; i++) if (r.includes(w.slice(i, i + 4))) return true; return false; })) return true;
    if (w.length >= 5 && !/[aeiouy]/.test(w)) return true;                  // no vowels at all
    return /[^aeiouy\s\d+#]{6,}/.test(w);                                   // 6 consonants in a row
  });
}

// "I need help with factoring" -> "factoring"
// Only when it reads like a sentence ("I need help with ..." / "help with ..."), and not for real topics like "Study Skills"
const FILLER = [
  /^(i\s+)?(really\s+)?(need|want|can|could|would like to|am good at|m good at)\s+((get|some)\s+)?((help|learn|learning|study|studying|teach|teaching|tutor|tutoring)\s+)?((me|you|people|others|someone)\s+)?((with|in|on)\s+)?/i,
  /^(help|tutoring)\s+(with|in|on)\s+/i,
];
const stripFiller = (t) => {
  if (known(t)) return t;
  const out = FILLER.reduce((x, re) => x.replace(re, ''), t).trim();
  return out.length >= 2 ? out : t;
};

// "Algebra 1 and Geometry" -> ['Algebra I', 'Geometry'] when every part is a known topic
function twoTopics(text) {
  const parts = text.split(/\s*(?:,|\/|;|\+(?!\+)|&|\band\b|\bor\b)\s*/i).filter(Boolean);
  if (parts.length < 2) return null;
  const names = parts.map((p) => known(p));
  return names.every(Boolean) ? names : null;
}

const sameTopic = (a, b) => (known(a) || key(a)) === (known(b) || key(b));

// ---------- The check ----------
// `existing` = topics already on this list (so "Bio" isn't added next to "Biology").
// `keep` = the student chose to keep their own spelling after a suggestion.
export function checkTopic(raw, existing = [], { keep = false } = {}) {
  const text = stripFiller(cleanText(raw));
  if (!text) return { kind: 'error', message: 'Type a topic first, like “Biology” or “Factoring”.' };
  if (contactInfo(raw)) return { kind: 'error', message: 'Topics can’t include contact info, links, or social media. Share those in chat once you’ve connected.' };
  if (rude(raw)) return { kind: 'error', message: 'That topic isn’t allowed. Please keep topics school-appropriate.' };
  if (text.length > MAX_LEN) return { kind: 'error', message: `Keep topics short (${MAX_LEN} characters or less). Try just the course or topic name.` };

  const k = key(text);
  const done = (value, note) => {
    const dup = existing.find((e) => sameTopic(e, value));
    if (dup) return { kind: 'error', message: dup.toLowerCase() === value.toLowerCase() ? `“${dup}” is already on your list.` : `“${value}” is already on your list as “${dup}”.` };
    return note ? { kind: 'ok', value, note } : { kind: 'ok', value };
  };

  // 1. On the list (any capitals, or a nickname like "bio" or "apush")
  const hit = BY_KEY.get(k);
  if (hit) {
    const swapped = key(hit) !== k;   // more than just capitals changed
    return done(hit, swapped ? `Saved as “${hit}”.` : '');
  }

  // 2. Two topics in one box
  const both = twoTopics(text);
  if (both) return { kind: 'error', message: `Add one topic at a time: ${both.map((n) => `“${n}”`).join(', then ')}.` };

  // 3. Not a topic at all
  if (NOT_TOPICS.has(k)) return { kind: 'error', message: 'Please name a specific course or topic, like “Algebra I” or “Photosynthesis”.' };
  if (k.replace(/[^a-z]/g, '').length < 2) return { kind: 'error', message: 'That’s too short. Type the full course or topic name.' };
  if (gibberish(k)) return { kind: 'error', message: 'That doesn’t look like a topic. Check the spelling, or try something like “Geometry”.' };

  // 4. Probably a typo: "Did you mean ...?"
  if (!keep) {
    let options = closeNames(k);
    if (!options.length) {
      const fixed = fixWords(k);
      if (fixed) options = [BY_KEY.get(fixed) || tidy(fixed)];
    }
    options = options.filter((o) => !existing.some((e) => sameTopic(e, o)) || options.length === 1);
    if (options.length) return { kind: 'suggest', value: tidy(text), options };
  }

  // 5. Not on the list, but looks like a real topic: allow it, tidied
  return done(tidy(text));
}

// Topics that start with (or contain) what's typed, for the dropdown under the box.
export function suggestTopics(typed, n = 6) {
  const k = key(typed);
  if (k.length < 2) return [];
  const starts = [], wordStarts = [], nick = [], contains = [];
  NAMES.forEach((name) => {
    const nk = key(name);
    if (nk.startsWith(k)) starts.push(name);
    else if (nk.split(' ').some((w) => w.startsWith(k))) wordStarts.push(name);
    else if (nk.includes(k) && k.length >= 3) contains.push(name);
  });
  BY_KEY.forEach((name, nickKey) => { if (nickKey.startsWith(k) && nickKey !== key(name)) nick.push(name); });
  const out = [];
  [starts, nick, wordStarts, contains].forEach((group) => group.forEach((name) => { if (!out.includes(name)) out.push(name); }));
  return out.slice(0, n);
}
