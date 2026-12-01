// Fun titles of the Activity tab: each badge goes to the person with the highest value (the lowest for the
// speed reviewer). Commits are taken at the time they were written, in the viewer's local time; review
// badges need the review data (D.hasToken).

import { DAY, addDays, addWeeks, dayStart, fmtDuration, fmtNum, plural, weekStart } from '../core/utils.js';
import { nameOf } from '../core/store.js';
import { avatar } from '../core/ui.js';
import { reviewerStats } from '../reviews/stats.js';

const hourOf = (t) => new Date(t * 1000).getHours();
const weekdayOf = (t) => new Date(t * 1000).getDay(); // 0 = Sunday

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

/** { login: value(commits of that login) } over every author of the commits. */
function perAuthor(commits, value) {
  const groups = {};
  for (const c of commits) (groups[c.a] ||= []).push(c);
  return Object.fromEntries(Object.entries(groups).map(([login, cs]) => [login, value(cs)]));
}

/** [login, value] of the highest value (lowest if `lowest`); zeros and nulls never win. Null when nobody qualifies. */
function winner(values, lowest = false) {
  const rows = Object.entries(values).filter(([, v]) => v);
  if (!rows.length) return null;
  return rows.sort((a, b) => (lowest ? a[1] - b[1] : b[1] - a[1]))[0];
}

/** Won badges: [{ icon, title, rule, login, value: text }]. `commits` are the human commits. */
export function badges(commits) {
  const count = (keep) => perAuthor(commits, (cs) => cs.filter((c) => keep(c.t)).length);
  const commitsText = (n) => plural(n, 'commit');
  const beforeDeadline = (t) => addWeeks(weekStart(t), 1) - t < DAY;
  const reviews = reviewerStats();
  const defs = [
    ['🦉', 'Night owl', 'most commits between midnight and 5:00', count((t) => hourOf(t) < 5), commitsText],
    ['🐦', 'Early bird', 'most commits between 5:00 and 9:00', count((t) => hourOf(t) >= 5 && hourOf(t) < 9), commitsText],
    ['🏖️', 'Weekend warrior', 'most commits on Saturdays and Sundays', count((t) => [0, 6].includes(weekdayOf(t))), commitsText],
    ['⏰', 'Last-minute hero', 'most commits in the 24 hours before the Friday 12:00 deadline', count(beforeDeadline), commitsText],
    ['🔥', 'Longest streak', 'most days in a row with at least one commit',
      perAuthor(commits, (cs) => longestStreak(cs.map((c) => c.t))), (n) => `${n} days`],
    ['🧹', 'The cleaner', 'most lines deleted', perAuthor(commits, (cs) => cs.reduce((s, c) => s + c.del, 0)),
      (n) => `−${fmtNum(n)} lines`],
    ['💥', 'Big bang', 'biggest single commit (lines added + deleted)',
      perAuthor(commits, (cs) => Math.max(...cs.map((c) => c.add + c.del))), (n) => `${fmtNum(n)} lines`],
    ['💬', 'Chatterbox', 'most line comments written in reviews',
      Object.fromEntries(reviews.map((s) => [s.login, s.lineComments])), (n) => plural(n, 'line comment')],
    ['⚡', 'Speed reviewer', 'fastest median answer to a review request',
      Object.fromEntries(reviews.map((s) => [s.login, s.medianAnswer])), fmtDuration, true],
  ];
  return defs.flatMap(([icon, title, rule, values, fmt, lowest]) => {
    const won = winner(values, lowest);
    return won ? [{ icon, title, rule, login: won[0], value: fmt(won[1]) }] : [];
  });
}

/** HTML of the badge cards. */
export const badgesHtml = (list) => list.map((b) => `<div class="badge">
  <div class="badge-icon">${b.icon}</div>
  <div><b>${b.title}</b><div class="muted small">${b.rule}</div>
    <a class="badge-who" href="#person/${encodeURIComponent(b.login)}">${avatar(b.login, 'sm')} ${nameOf(b.login)}</a>
    <span class="pill info">${b.value}</span></div>
</div>`).join('');
