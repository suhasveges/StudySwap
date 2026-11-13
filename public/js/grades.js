// Grade within each level of study, picked on sign-up step 3 (required for new accounts).
// The codes are saved in users/{uid}.grade and copied to profiles/{uid}.grade.
// firestore.rules (gradeFitsLevel) has the same lists: keep them in step.
export const GRADES = {
  middle: [['6', '6th grade'], ['7', '7th grade'], ['8', '8th grade']],
  high: [['9', '9th grade'], ['10', '10th grade'], ['11', '11th grade'], ['12', '12th grade']],
  college: [['fr', 'Freshman'], ['so', 'Sophomore'], ['jr', 'Junior'], ['sr', 'Senior'], ['grad', 'Graduate']]
};

// "10th grade", "Junior", or '' (older accounts with no grade, or a code that doesn't fit the level)
export function gradeLabel(level, code) {
  const found = (GRADES[level] || []).find(([c]) => c === code);
  return found ? found[1] : '';
}
