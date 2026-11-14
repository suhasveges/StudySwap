// Related topics: reads the hand-written list in topic-list.js (RELATED_LINES).
// Used by matching (requests.js: Factoring matches Quadratics) and by topic
// suggestions (topic-input.js: add Quadratics -> "You might also know Factoring").
// No AI, no database: the list is plain text in the code.
import { RELATED_LINES } from './topic-list.js';

// "AP Calculus BC" -> "ap calculus bc" (same rules everywhere, so names line up)
export const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

const SAME = new Map();    // "honors geometry" -> "geometry"
const PARTS = new Map();   // "quadratics" -> Set { "factoring", "graphing", ... } (in list order)
const NAME = new Map();    // "factoring" -> "Factoring" (the name to show)
for (const line of RELATED_LINES) {
  const named = (t) => { const k = norm(t); if (k && !NAME.has(k)) NAME.set(k, t.trim()); return k; };
  if (line.includes('=')) {
    const [a, b] = line.split('=');
    SAME.set(named(a), named(b));
  } else if (line.includes(':')) {
    const cut = line.lastIndexOf(':');   // last colon: "AP Physics C: Mechanics: Kinematics, ..."
    const big = line.slice(0, cut);
    const parts = line.slice(cut + 1);
    PARTS.set(named(big), new Set(parts.split(',').map(named).filter(Boolean)));
  }
}
const NONE = new Set();

// Same topic under another name: "honors geometry" -> "geometry"
export const base = (t) => SAME.get(t) || t;
// The parts listed right under a big topic
export const partsOf = (t) => PARTS.get(t) || NONE;

// Everything inside a big topic, parts of parts too (Algebra II -> Quadratics -> Factoring).
const inside = new Map();
export function allParts(t, seen = new Set()) {
  if (inside.has(t)) return inside.get(t);
  const out = new Set();
  seen.add(t);
  for (const p of partsOf(t)) {
    out.add(p);
    if (!seen.has(p)) for (const q of allParts(p, seen)) out.add(q);
  }
  inside.set(t, out);
  return out;
}

// Topics to suggest after someone adds `topic`, so they don't forget related ones.
// Closest first (the screen shows the first few, then "Show more" for the rest):
//   A big topic (Algebra II) -> its parts, then parts of parts (Quadratics, ..., then Graphing, ...)
//                               { about: 'Algebra II', kind: 'parts', items: [...] }
//   A part (Factoring)       -> the other parts of every big topic it's in, first-listed first
//                               (Quadratics' parts, then Algebra I's, ...)
//                               { about: 'Quadratics', kind: 'siblings', items: [...] }
// Never suggests a bigger topic that includes it: knowing Factoring doesn't mean you know Quadratics.
// `have` = topics already on the list (skipped). Returns null when there's nothing to suggest.
export function suggestionsFor(topic, have = [], max = 40) {
  const t = base(norm(topic));
  if (!t) return null;
  const skip = new Set(have.map((h) => base(norm(h))));
  skip.add(t);
  const items = [];
  const push = (p) => {
    const b = base(p);
    if (skip.has(b) || allParts(b).has(t)) return;   // already listed, or a bigger topic
    skip.add(b);
    items.push(NAME.get(p));
  };
  let about = topic;
  let kind = 'parts';
  if (partsOf(t).size) {
    partsOf(t).forEach(push);
    allParts(t).forEach(push);
  } else {
    kind = 'siblings';
    for (const [big, parts] of PARTS) {
      if (!parts.has(t)) continue;
      if (about === topic) about = NAME.get(big);
      parts.forEach(push);
    }
  }
  return items.length ? { about, kind, items: items.slice(0, max) } : null;
}
