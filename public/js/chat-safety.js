// Chat safety with students from OTHER schools (js/connections.js uses this).
// Students from your own school can already meet at school. Someone from another school is
// someone you only know from StudySwap, so in those chats:
//   - a short safety notice shows the first time you open the chat
//   - messages with contact info (phone number, email, social media) don't send, so the
//     conversation stays on StudySwap, where Report and Block work.
// Normal links (Khan Academy, Desmos, a Google Doc...) are still fine: chat allows links.
// This runs in the browser, so it's a strong nudge, not a lock. Reports are the backstop.

// Social apps people use to move a chat somewhere else
const APPS = 'snapchat|instagram|insta|discord|tiktok|whatsapp|telegram|kik|facetime|signal app|venmo|cashapp|cash app|wechat|line app|threads|twitter';
const APP_SITES = /\b(snapchat\.com|instagram\.com|instagr\.am|discord\.gg|discord\.com\/invite|discordapp\.com|tiktok\.com|wa\.me|whatsapp\.com|t\.me|telegram\.me|kik\.me|venmo\.com|cash\.app|facebook\.com|fb\.com|m\.me|x\.com|twitter\.com)\b/;

// '' = fine to send. Otherwise, the reason (shown to the student).
export function contactProblem(text) {
  const t = String(text || '').toLowerCase();
  if (/[a-z0-9._%+-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9-]+\s*(\.|\(dot\)|\[dot\])\s*[a-z]{2,}/.test(t)) return 'an email address';
  // Phone numbers: 10+ digits (with or without spaces, dashes, dots, brackets), or "555-1234" style.
  // Plain math like 1000000 isn't caught, because it has fewer than 10 digits and no dash.
  if (/(\+?\d[\s().-]*){10,}/.test(t) || /\b\d{3}[\s.-]\d{4}\b/.test(t)) return 'a phone number';
  if (APP_SITES.test(t)) return 'a social media link';
  if (new RegExp(`\\b(${APPS})\\b`).test(t)) return 'social media';
  if (/\b(my|add me on|add me|hit me up on|dm me on|message me on)\s+(snap|sc|ig|insta)\b/.test(t) || /\bsnap me\b/.test(t)) return 'social media';
  if (/(^|\s)@[a-z0-9._]{3,}/.test(t)) return 'a social media handle';
  if (/\b(text|call) me at\b|\bmy (phone|cell|number) is\b/.test(t)) return 'a phone number';
  return '';
}

// The message a student sees when a message is held back.
export const contactMessage = (what) =>
  `For safety, keep ${what} out of chats with students from other schools. Keep studying here on StudySwap, where Report and Block always work.`;
