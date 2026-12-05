// Commit badges of the Activity tab: when and how people commit. Commits are taken at the time they were
// written, in the viewer's local time. Each function returns badge definitions for badges() in ./badges.js.

import { DAY, addDays, addWeeks, countBy, dayStart, fmtDate, fmtNum, mean, plural, weekStart } from '../core/utils.js';
import { D, NOW } from '../core/store.js';

const MIN_COMMITS = 20; // below this, shares and regularity say nothing about a person
const MIN_LINES = 1000; // below this, the balance of added and deleted lines says nothing
const DAY_START = 5; // hour when a working day starts, for the late riser
const hourOf = (t) => new Date(t * 1000).getHours() + new Date(t * 1000).getMinutes() / 60;
const weekdayOf = (t) => new Date(t * 1000).getDay(); // 0 = Sunday

/** { login: value(commits of that login) } over every author of the commits. */
function perAuthor(commits, value) {
  const groups = {};
  for (const c of commits) (groups[c.a] ||= []).push(c);
  return Object.fromEntries(Object.entries(groups).map(([login, cs]) => [login, value(cs)]));
}

/** Longest run of consecutive local days with at least one of the unix times. */
function longestStreak(times) {
  const days = [...new Set(times.map(dayStart))].sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  for (const day of days) {
    run = prev != null && addDays(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

/**
 * { login: number of weeks (Friday 12:00 → Friday 12:00) in which they wrote the first commit of the week, or the
 * `last` one before the deadline }. The current week has no last commit yet, so it only counts for the first.
 */
function edgeOfWeek(commits, last = false) {
  const edge = {};
  for (const c of commits) {
    const week = weekStart(c.t);
    if (last && week === weekStart(NOW)) continue;
    if (!edge[week] || (last ? c.t > edge[week].t : c.t < edge[week].t)) edge[week] = c;
  }
  return countBy(Object.values(edge).map((c) => c.a));
}

/** Most of the unix times (sorted) that fit in a window of `seconds`. */
function burst(times, seconds) {
  let best = 0;
  for (let i = 0, j = 0; j < times.length; j++) {
    while (times[j] - times[i] > seconds) i++;
    best = Math.max(best, j - i + 1);
  }
  return best;
}

/** Circular standard deviation, in hours, of the hours of the day of the times (null under MIN_COMMITS). */
function hourSpread(times) {
  if (times.length < MIN_COMMITS) return null;
  const angles = times.map((t) => (hourOf(t) / 24) * 2 * Math.PI);
  const r = Math.hypot(mean(angles.map(Math.cos)), mean(angles.map(Math.sin)));
  return (Math.sqrt(-2 * Math.log(r)) * 24) / (2 * Math.PI);
}

/** Mean hour of a person's first commit of the day, days starting at 5:00 (night commits belong to the evening). */
function firstCommitHour(cs) {
  if (cs.length < MIN_COMMITS) return null;
  const first = new Map();
  for (const c of cs) {
    const day = dayStart(c.t - DAY_START * 3600);
    first.set(day, Math.min(first.get(day) ?? Infinity, c.t));
  }
  return mean([...first.values()].map((t) => (hourOf(t) - DAY_START + 24) % 24 + DAY_START));
}

/** "13:45" from a number of hours. */
const clock = (hours) => `${Math.floor(hours) % 24}:${String(Math.round((hours % 1) * 60) % 60).padStart(2, '0')}`;

/** Coefficient of variation of the commits per week, from their first to their last week (null under 4 weeks). */
function weeklyVariation(cs) {
  const counts = countBy(cs.map((c) => weekStart(c.t)));
  const weeks = [];
  for (let w = weekStart(Math.min(...cs.map((c) => c.t))); w <= weekStart(NOW); w = addWeeks(w, 1)) weeks.push(counts[w] || 0);
  if (weeks.length < 4 || cs.length < MIN_COMMITS) return null;
  const avg = mean(weeks);
  return Math.sqrt(mean(weeks.map((n) => (n - avg) ** 2))) / avg;
}

/** Map of day start -> sum of value(commit) over the commits of that day. */
const perDay = (cs, value) => cs.reduce((days, c) => days.set(dayStart(c.t), (days.get(dayStart(c.t)) || 0) + value(c)), new Map());

/** Share of added lines among the lines changed by the commits (null under MIN_LINES lines). */
function lineShare(cs) {
  const add = cs.reduce((s, c) => s + c.add, 0), del = cs.reduce((s, c) => s + c.del, 0);
  return add + del < MIN_LINES ? null : add / (add + del);
}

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

/** "23:59:58" from a unix time, local. */
const timeOfDay = (t) => new Date(t * 1000).toLocaleTimeString('en-GB');

/** { author: time } of the latest commit of the repo, bots included (a bot's commit hides the badge); {} if none. */
function lastWord(all) {
  const last = all.reduce((a, c) => (!a || c.t > a.t ? c : a), null);
  return last ? { [last.a]: last.t } : {};
}

/** Badge definitions from the human commits: [icon, title, rule, { login: value }, format, lowest wins?]. */
export function commitBadges(commits) {
  const times = (cs) => cs.map((c) => c.t).sort((a, b) => a - b);
  const count = (keep) => perAuthor(commits, (cs) => cs.filter((c) => keep(c.t)).length);
  const commitsText = (n) => plural(n, 'commit');
  const between = (from, to) => count((t) => hourOf(t) >= from && hourOf(t) < to);
  const beforeDeadline = (t) => addWeeks(weekStart(t), 1) - t < DAY;
  const mondayShare = (cs) => (cs.length < MIN_COMMITS ? null : cs.filter((c) => weekdayOf(c.t) === 1).length / cs.length);
  return [
    ['🦉', 'Night owl', 'most commits between midnight and 5:00', between(0, 5), commitsText],
    ['🧛', 'Vampire', 'most commits between 2:00 and 4:00', between(2, 4), commitsText],
    ['🐦', 'Early bird', 'most commits between 5:00 and 9:00', between(5, 9), commitsText],
    ['🍝', 'Lunch break', 'most commits between 12:00 and 13:30', between(12, 13.5), commitsText],
    ['🥱', 'Monday blues', `smallest share of commits on Mondays (${MIN_COMMITS}+ commits)`, perAuthor(commits, mondayShare),
      (v) => `${Math.round(v * 100)}% on Mondays`, true],
    ['🏖️', 'Weekend shift', 'most commits on Saturdays and Sundays', count((t) => [0, 6].includes(weekdayOf(t))), commitsText],
    ['⏰', 'Last-minute hero', 'most commits in the 24 hours before the Friday 12:00 deadline', count(beforeDeadline), commitsText],
    ['🥇', 'First one in', 'most weeks opened with their commit, right after Friday 12:00', edgeOfWeek(commits),
      (n) => plural(n, 'week')],
    ['🌅', 'Sunset', 'most weeks closed with their commit, the last one before Friday 12:00', edgeOfWeek(commits, true),
      (n) => plural(n, 'week')],
    ['🕰️', 'Swiss clock', `always commits at the same time of day (${MIN_COMMITS}+ commits)`,
      perAuthor(commits, (cs) => hourSpread(cs.map((c) => c.t))), (v) => `±${v.toFixed(1)}h`, true],
    ['🔫', 'Machine gun', 'most commits within 10 minutes', perAuthor(commits, (cs) => burst(times(cs), 600)), commitsText],
    ['🔥', 'Longest streak', 'most days in a row with at least one commit',
      perAuthor(commits, (cs) => longestStreak(cs.map((c) => c.t))), (n) => `${n} days`],
    ['📅', 'Metronome', `most regular number of commits from week to week (${MIN_COMMITS}+ commits)`,
      perAuthor(commits, weeklyVariation), (v) => `±${Math.round(v * 100)}% per week`, true],
    ['🧹', 'The cleaner', 'most lines deleted', perAuthor(commits, (cs) => cs.reduce((s, c) => s + c.del, 0)),
      (n) => `−${fmtNum(n)} lines`],
    ['💥', 'Big bang', 'biggest single commit (lines added + deleted)',
      perAuthor(commits, (cs) => Math.max(...cs.map((c) => c.add + c.del))), (n) => `${fmtNum(n)} lines`],
    ['🌋', 'Volcano', 'most lines changed in a single day',
      perAuthor(commits, (cs) => Math.max(...perDay(cs, (c) => c.add + c.del).values())), (n) => `${fmtNum(n)} lines`],
    ['🤏', 'Baby steps', 'most commits of fewer than 10 lines', perAuthor(commits, (cs) => cs.filter((c) => c.add + c.del < 10).length),
      commitsText],
    ['🪀', 'Yo-yo', 'most days with more lines deleted than added',
      perAuthor(commits, (cs) => [...perDay(cs, (c) => c.del - c.add).values()].filter((n) => n > 0).length), (n) => plural(n, 'day')],
    ['😴', 'Late riser', `latest first commit of the day on average, days starting at ${DAY_START}:00 (${MIN_COMMITS}+ commits)`,
      perAuthor(commits, firstCommitHour), (v) => `first commit at ${clock(v)}`],
    ['⚖️', 'Tightrope walker', `lines added and deleted the closest to 50/50 (${fmtNum(MIN_LINES)}+ lines)`,
      perAuthor(commits, (cs) => (lineShare(cs) == null ? null : Math.abs(lineShare(cs) - 0.5))),
      (v, login) => `${Math.round(lineShare(commits.filter((c) => c.a === login)) * 100)}% added`, true],
    ['🎰', 'Jackpot', 'most commits at a mirror time (11:11, 12:21, 12:34…)', count(isMirror), commitsText],
    ['🕛', 'Midnight strike', 'commit the closest to midnight, before or after',
      perAuthor(commits, (cs) => Math.min(...cs.map((c) => fromMidnight(c.t)))),
      (v, login) => timeOfDay(commits.find((c) => c.a === login && fromMidnight(c.t) === v).t), true],
    ['👻', 'Ghost', 'most weekday × hour slots where nobody else ever committed', lonelySlots(commits),
      (n) => plural(n, 'lonely hour')],
    ['🏁', 'Last word', 'wrote the latest commit of the repo', lastWord(D.commits), fmtDate],
  ];
}
