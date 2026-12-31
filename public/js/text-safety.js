// Checks for text other students will read: names, bios, swap posts and topics.
//   textProblem(text)  -> '' if fine, or a short reason (contact info, or a rude word)
//   nameProblem(name)  -> '' if fine, or a reason (rude word, or pretending to be StudySwap staff)
// Students at other schools can read bios and swap posts, so contact info stays out of them too,
// the same way chat with other schools works (js/chat-safety.js). Like that file, this runs in
// the browser: a strong nudge, not a lock. Report + admin review are the backstop.
import { contactProblem } from './chat-safety.js';

// Rude words, matched word by word so real school topics still work ("Emily Dickinson", "grapes",
// "Hancock", "Scunthorpe"). Numbers and symbols people use to sneak past filters count as letters
// ("sh1t" -> "shit"). Keep this list short and obvious: it's a first filter, not full moderation.
// STARTS: a word that STARTS with one of these is blocked ("fucking", "bitches").
// WHOLE: only the exact word (or + s), because it's part of normal words ("cocktail", "therapist").
const STARTS = ['fuck', 'shit', 'bitch', 'cunt', 'whore', 'slut', 'nigg', 'fagg', 'retard', 'motherf'];
// ("dick" isn't here: it's a real first name and in "Moby Dick".)
const WHOLE = ['cock', 'pussy', 'bastard', 'porn', 'rape', 'nude', 'sexy', 'horny', 'boob', 'fag', 'ass', 'asshole', 'dumbass', 'hoe'];
// Words that make a name look like StudySwap staff
const STAFF = ['studyswap', 'admin', 'moderator', 'staff', 'official', 'support', 'teacher'];

const squash = (t) => String(t || '').toLowerCase()
  .replace(/[0@]/g, 'o').replace(/1|!/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't')
  .replace(/[^a-z]/g, '');
// Each word, plus each space-separated chunk squashed whole (so "f.u.c.k" counts as one word)
const wordsOf = (t) => [...String(t || '').split(/[\s,;:.?!"()\[\]/-]+/), ...String(t || '').split(/\s+/)].map(squash).filter(Boolean);

export function rudeWord(text) {
  return wordsOf(text).some((w) => STARTS.some((s) => w.startsWith(s)) || WHOLE.includes(w) || WHOLE.includes(w.replace(/s$/, '')));
}

export function textProblem(text) {
  const contact = contactProblem(text);
  if (contact) return `Keep ${contact} out of this. Students you don’t know can read it. Share it in a chat with someone at your school if you need to.`;
  if (rudeWord(text)) return 'That has a word that isn’t allowed on StudySwap. Please change it.';
  return '';
}

export function nameProblem(name) {
  const t = squash(name);
  if (STAFF.some((w) => t.includes(w))) return 'Use your real name. Names can’t look like StudySwap staff.';
  if (rudeWord(name)) return 'That name has a word that isn’t allowed on StudySwap.';
  return '';
}
