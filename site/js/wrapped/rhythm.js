// Wrapped tab, the rhythm of a person (pure logic): their commits from the first commit of the project to NOW,
// dated by when they were written (like the Activity tab), in the viewer's local time. Weeks are the sprints of
// weekStart() (Friday 12:00 → Friday 12:00). Every fact is relative to NOW, never to Date.now().

import { DAY, addWeeks, countBy, dayStart, weekStart } from '../core/utils.js';
import { NOW } from '../core/store.js';
import { hourOf, longestStreak, weekdayOf } from '../activity/badge-commits.js';

const SESSION_GAP = 2 * 3600; // commits closer than this belong to the same coding session
const SESSION_WARMUP = 1800; // time counted before the first commit of a session (the work it took to write it)
const LINES_PER_PAGE = 50; // a printed page of a book, roughly
const LINE_HEIGHT_M = 0.0042; // a printed line of 12 pt text, in meters

// Persona of the favorite hour of the day: [hour it starts at, name, emoji], in hour order.
const HOUR_PERSONAS = [
  [0, 'Night owl', '🦉'], [5, 'Early bird', '🐦'], [9, 'Morning person', '☕'], [12, 'Lunch-break coder', '🍝'],
  [14, 'Afternoon grinder', '⚙️'], [18, 'Evening coder', '🌆'], [21, 'Midnight oil burner', '🕯️'],
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** [key, count] of the most frequent key (the first one on a tie), or null when there is none. */
export const top = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || null;

/** Competition rank of `login` in { login: value }, highest first: 1 + the number of people strictly above. */
const rankOf = (values, login) => 1 + Object.values(values).filter((v) => v > (values[login] || 0)).length;

/** Commits per sprint week, from the week of `start` to the week of NOW: [{ week: unix, n }]. */
function weekly(commits, start) {
  const counts = countBy(commits.map((c) => weekStart(c.t)));
  const weeks = [];
  for (let w = weekStart(start); w <= weekStart(NOW); w = addWeeks(w, 1)) weeks.push({ week: w, n: counts[w] || 0 });
  return weeks;
}

/** Coding sessions: runs of commits less than SESSION_GAP apart. Returns { hours: total, longest: hours }. */
function sessions(times) {
  const lengths = [];
  let first = times[0], last = times[0];
  for (const t of [...times.slice(1), Infinity]) {
    if (t - last <= SESSION_GAP) {
      last = t;
      continue;
    }
    lengths.push(last - first + SESSION_WARMUP);
    first = last = t;
  }
  return { hours: lengths.reduce((a, b) => a + b, 0) / 3600, longest: Math.max(...lengths) / 3600 };
}

/** The persona of an hour of the day (0–23), from HOUR_PERSONAS. */
const personaOf = (hour) => HOUR_PERSONAS.findLast(([from]) => hour >= from);

/**
 * The rhythm of `login` among the human `commits` (merges excluded), or null when they never committed:
 * first commit and how many people committed before them, count, rank and share of the team, one commit every
 * `every` hours since their first, weeks (see weekly) with the busiest one, lines with book and paper equivalents,
 * favorite hour (with its persona) and weekday, busiest day, longest streak, and the time spent in coding sessions
 * (an estimate: SESSION_WARMUP before each run of commits).
 */
export function rhythm(login, commits) {
  const mine = commits.filter((c) => c.a === login).sort((a, b) => a.t - b.t);
  if (!mine.length) return null;
  const start = Math.min(...commits.map((c) => c.t));
  const firstOf = {};
  for (const c of commits) firstOf[c.a] = Math.min(firstOf[c.a] ?? Infinity, c.t);
  const perPerson = countBy(commits.map((c) => c.a));
  const times = mine.map((c) => c.t);
  const weeks = weekly(mine, start);
  const add = mine.reduce((s, c) => s + c.add, 0);
  const [hour, inHour] = top(countBy(times.map((t) => Math.floor(hourOf(t)))));
  const [weekday] = top(countBy(times.map(weekdayOf)));
  const [day, onDay] = top(countBy(times.map(dayStart)));
  const [, persona, personaIcon] = personaOf(Number(hour));
  return {
    start, first: mine[0].t, dayOfProject: Math.floor((mine[0].t - start) / DAY) + 1,
    joinedAs: Object.values(firstOf).filter((t) => t < mine[0].t).length + 1, people: Object.keys(perPerson).length,
    count: mine.length, rank: rankOf(perPerson, login), share: mine.length / commits.length,
    every: (NOW - mine[0].t) / 3600 / mine.length,
    weeks, peak: weeks.reduce((a, b) => (b.n > a.n ? b : a)), activeWeeks: weeks.filter((w) => w.n).length,
    add, del: mine.reduce((s, c) => s + c.del, 0), pages: Math.round(add / LINES_PER_PAGE), meters: Math.round(add * LINE_HEIGHT_M),
    hour: Number(hour), hourShare: inHour / mine.length, persona, personaIcon, weekday: WEEKDAYS[weekday],
    bestDay: Number(day), bestDayCount: onDay, streak: longestStreak(times), ...sessions(times),
  };
}
