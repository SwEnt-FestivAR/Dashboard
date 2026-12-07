// Absurd badges of the Activity tab: lucky, palindromic or clock-matching numbers of lines, the full moon, repeated commit
// messages, odd things typed in Kotlin (letters "a", hisses, bananas, blank lines), forgotten branches and issues closed
// before anyone could blink. Returns badge definitions for badges() in ./badges.js.

import { DAY, countBy, fmtNum, plural, ts } from '../core/utils.js';
import { D, isCompleted } from '../core/store.js';
import { isHuman } from '../reviews/stats.js';
import { perAuthor } from './badge-commits.js';

const LUCKY = new Set([7, 77, 777]); // lines changed that bring luck
const SYNODIC_MONTH = 29.530588853 * DAY; // from one full moon to the next
const FULL_MOON = 948_429_660; // unix of a known full moon (21 Jan 2000, 04:41 UTC)
const MOON_SLACK = DAY; // a commit this close to the exact full moon counts as "under the full moon"
const FORTUNE_SECONDS = 3600; // an issue solved this soon after being opened was foreseen

/** True when the unix time is within MOON_SLACK of a full moon (mean lunar cycle, good to a few hours). */
function underFullMoon(t) {
  const phase = (((t - FULL_MOON) % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  return Math.min(phase, SYNODIC_MONTH - phase) <= MOON_SLACK;
}

/** True for a number of 2+ digits that reads the same both ways (11, 121, 1331…). */
const isPalindrome = (n) => n >= 10 && String(n) === [...String(n)].reverse().join('');

/** { login: D.fx[login][field] }, the per-person counts of scripts/lib/quirks.mjs. */
const quirk = (field) => Object.fromEntries(Object.entries(D.fx || {}).map(([login, h]) => [login, h[field]]));

/** Badge definitions from the human commits: [icon, title, rule, { login: value }, format, lowest wins?]. */
export function absurdBadges(commits) {
  const commitsText = (n) => plural(n, 'commit');
  const foreseen = D.issues.filter((i) => isCompleted(i) && isHuman(i.by) && ts(i.cl) - ts(i.c) < FORTUNE_SECONDS);
  return [
    ['🎲', 'Lucky 7', 'most commits with exactly 7, 77 or 777 lines changed',
      perAuthor(commits, (cs) => cs.filter((c) => LUCKY.has(c.add + c.del)).length), commitsText],
    ['🌕', 'Dark side', 'most commits within a day of a full moon', perAuthor(commits, (cs) => cs.filter((c) => underFullMoon(c.t)).length),
      commitsText],
    ['🧂', 'Salt of the earth', 'most commits with as many lines changed as the hour they were written at (14 lines at 14:xx)',
      perAuthor(commits, (cs) => cs.filter((c) => c.add + c.del === new Date(c.t * 1000).getHours()).length), commitsText],
    ['🪞', 'Palindrome', 'most commits with a palindromic number of lines changed (11, 121, 1331…)',
      perAuthor(commits, (cs) => cs.filter((c) => isPalindrome(c.add + c.del)).length), commitsText],
    ['🦜', 'Parrot', 'most commits reusing, word for word, one of their earlier commit messages', quirk('par'), commitsText],
    ['🅰️', 'Aaaaaaah', 'most letters "a" typed in the Kotlin lines they added', quirk('aaa'), (n) => `${fmtNum(n)} a's`],
    ['🐍', 'Hissss', 'longest run of the letter "s" in a Kotlin line they added', quirk('sss'), (n) => `${'s'.repeat(Math.min(n, 12))} (${n})`],
    ['🍌', 'Banana', 'longest run of "ba" and "na" in a Kotlin line they added (banana = 3)', quirk('bana'),
      (n) => `ba${'na'.repeat(Math.min(n, 8) - 1)} (${n})`],
    ['🫥', 'Invisible man', 'most blank lines added to Kotlin files', quirk('blank'), (n) => `${fmtNum(n)} blank lines`],
    ['🧦', 'Lost sock', 'most branches left behind: never merged, and no merged or open PR', quirk('sock'), (n) => plural(n, 'branch', 'branches')],
    ['🔮', 'Fortune teller', 'most issues they opened that were solved less than an hour later', countBy(foreseen.map((i) => i.by)),
      (n) => plural(n, 'issue')],
  ];
}
