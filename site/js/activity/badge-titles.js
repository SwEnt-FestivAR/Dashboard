// Title badges of the Activity tab: what PR titles (and issue titles, for CAPS LOCK) and commit messages (D.fx,
// see lib/habits.mjs) say about their authors.
// Returns badge definitions for badges() in ./badges.js.

import { countBy, mean, plural } from '../core/utils.js';
import { D } from '../core/store.js';

const MIN_PRS = 3; // below this, an average title length says nothing
const SHOUTING = /\b[A-Z]{4,}\b/; // a word of 4+ capitals (3 would catch API, URL, FAQ…)
const BUG = /\b(fix\w*|bugs?)\b/i;
const REFACTOR = /\b(refactor\w*|clean\w*)\b/i;
const FEATURE = /\b(adds?|added|adding|feat|features?|implement\w*)\b/i;

/** { login: number of their PR titles matching the pattern }. */
const prTitles = (pattern) => countBy(D.prs.filter((p) => pattern.test(p.title)).map((p) => p.a));

/** { login: mean length of their PR titles }, for authors of at least MIN_PRS PRs. */
function titleLengths() {
  const lengths = {};
  for (const p of D.prs) (lengths[p.a] ||= []).push(p.title.length);
  return Object.fromEntries(Object.entries(lengths).map(([login, ls]) => [login, ls.length < MIN_PRS ? null : mean(ls)]));
}

/** { login: field of their commit-message habits (D.fx, see fileHabits() in scripts/lib/habits.mjs) }. */
const messageHabit = (field) => Object.fromEntries(Object.entries(D.fx || {}).map(([login, h]) => [login, h[field]]));

/** Badge definitions: [icon, title, rule, { login: value }, format, lowest wins?]. */
export function titleBadges() {
  const prsText = (n) => plural(n, 'PR');
  const chars = (v) => `${Math.round(v)} characters`;
  const lengths = titleLengths();
  const shouted = [...D.prs.map((p) => [p.a, p.title]), ...D.issues.map((i) => [i.by, i.title])]
    .filter(([login, title]) => login && SHOUTING.test(title)).map(([login]) => login);
  return [
    ['📏', 'Novelist', `longest PR titles on average (${MIN_PRS}+ PRs)`, lengths, chars],
    ['🤐', 'Laconic', `shortest PR titles on average (${MIN_PRS}+ PRs)`, lengths, chars, true],
    ['🔠', 'CAPS LOCK', 'most PR and issue titles with a word in CAPITALS', countBy(shouted), (n) => plural(n, 'title')],
    ['🐞', 'Bug hunter', 'most PRs with "fix" or "bug" in the title', prTitles(BUG), prsText],
    ['♻️', 'Refactorer', 'most PRs with "refactor" or "clean" in the title', prTitles(REFACTOR), prsText],
    ['📣', 'Storyteller', 'longest commit messages on average', messageHabit('msg'), chars],
    ['😅', 'Oops', 'most commit messages with "oops", "typo", "wip" or "fix fix"', messageHabit('oops'), (n) => plural(n, 'commit')],
    ['🦋', 'Shapeshifter', 'most different prefixes in their commit messages (feat:, fix:, refactor:, test:…)', messageHabit('pfx'),
      (n) => plural(n, 'prefix', 'prefixes')],
    ['👯', 'Pair programmer', 'most commits with a Co-authored-by trailer', messageHabit('pair'), (n) => plural(n, 'commit')],
    ['✨', 'Feature machine', 'most PRs with "add", "feat" or "implement" in the title', prTitles(FEATURE), prsText],
  ];
}
