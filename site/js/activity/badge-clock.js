// Clock badges of the Activity tab: the exact moment commits were written (mirror times, midnight, lonely hours,
// short nights), in the viewer's local time. Returns badge definitions for badges() in ./badges.js.

import { DAY, countBy, dayStart, plural } from '../core/utils.js';
import { hourOf, perAuthor, weekdayOf } from './badge-commits.js';

/** True for a "mirror" time of the day: 11:11, 12:21 (palindrome) or 12:34 (four digits in a row). */
function isMirror(t) {
  const d = new Date(t * 1000);
  const [h, m] = [d.getHours(), d.getMinutes()];
  const digits = [...`${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}`].map(Number);
  const run = digits.every((x, i) => !i || x === digits[i - 1] + 1);
  return h === m || digits.join('') === [...digits].reverse().join('') || run;
}

/** Seconds between the time of day and midnight, before or after it. */
function fromMidnight(t) {
  const sec = t - dayStart(t);
  return Math.min(sec, DAY - sec);
}

/** { login: weekday × hour slots in which they are the only person who ever committed }. */
function lonelySlots(commits) {
  const slot = (t) => `${weekdayOf(t)} ${Math.floor(hourOf(t))}`;
  const authors = {};
  for (const c of commits) (authors[slot(c.t)] ||= new Set()).add(c.a);
  return countBy(Object.values(authors).filter((s) => s.size === 1).map((s) => [...s][0]));
}

/** Days on which the commits include one between 2:00 and 5:00 and another between 5:00 and 9:00: a short night. */
function shortNights(cs) {
  const days = (from, to) => new Set(cs.filter((c) => hourOf(c.t) >= from && hourOf(c.t) < to).map((c) => dayStart(c.t)));
  const morning = days(5, 9);
  return [...days(2, 5)].filter((day) => morning.has(day)).length;
}

/** "23:59:58" from a unix time, local. */
const timeOfDay = (t) => new Date(t * 1000).toLocaleTimeString('en-GB');

/** Badge definitions from the human commits: [icon, title, rule, { login: value }, format, lowest wins?]. */
export function clockBadges(commits) {
  const commitsText = (n) => plural(n, 'commit');
  return [
    ['🎰', 'Jackpot', 'most commits at a mirror time (11:11, 12:21, 12:34…)',
      perAuthor(commits, (cs) => cs.filter((c) => isMirror(c.t)).length), commitsText],
    ['🕛', 'Midnight strike', 'commit the closest to midnight, before or after',
      perAuthor(commits, (cs) => Math.min(...cs.map((c) => fromMidnight(c.t)))),
      (v, login) => timeOfDay(commits.find((c) => c.a === login && fromMidnight(c.t) === v).t), true],
    ['👻', 'Ghost', 'most weekday × hour slots where nobody else ever committed', lonelySlots(commits),
      (n) => plural(n, 'lonely hour')],
    ['😵‍💫', 'Insomniac', 'most days with a commit between 2:00 and 5:00 and another one before 9:00',
      perAuthor(commits, shortNights), (n) => plural(n, 'short night')],
  ];
}
