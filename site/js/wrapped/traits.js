// Wrapped tab, the traits behind the personalities (pure logic): about 25 measures of how each person works (when
// they commit, how big, where in the code, tests, UI, PRs, issues, reviews…), each turned into a percentile within
// the team, so a trait says where someone stands among their teammates rather than a raw number. Most traits are
// rates (a share of their commits or changes), so they describe a style, not just how much someone did.

import { DAY, addWeeks, countBy, median, weekStart } from '../core/utils.js';
import { D, isCompleted } from '../core/store.js';
import { peerReviews } from '../reviews/stats.js';
import { hourOf, longestStreak, weekdayOf } from '../activity/badge-commits.js';

const pct = (v) => `${Math.round(v * 100)}%`;
/** Share of the commits kept by `keep(commit)`, or null without commits. */
const share = (cs, keep) => (cs.length ? cs.filter(keep).length / cs.length : null);
const lines = (c) => c.add + c.del;
/** A value of a person's file habits (D.fx), or null when they have none. */
const fx = (login, value) => (D.fx?.[login] ? value(D.fx[login]) : null);
const reviewsBy = (login) => (D.hasToken ? D.prs.flatMap(peerReviews).filter((r) => r.login === login) : null);

/** Lines of today's Kotlin code written by each person (git blame), and the total. */
function blame() {
  const by = {};
  for (const h of D.hotspots) for (const a of h.authors) by[a.login] = (by[a.login] || 0) + a.n;
  return { by, total: Object.values(by).reduce((a, b) => a + b, 0) || 1 };
}

/**
 * The traits: { key: [value(login, their commits, ctx) → number or null, text(value) said to the person] }.
 * A null value means "nothing to measure" (no review data, no file habits).
 */
const TRAITS = {
  commits: [(l, cs) => cs.length, (v) => `${v} commits`],
  streak: [(l, cs) => longestStreak(cs.map((c) => c.t)), (v) => `${v} days in a row with a commit`],
  night: [(l, cs) => share(cs, (c) => hourOf(c.t) < 5), (v) => `${pct(v)} of your commits between midnight and 5:00`],
  early: [(l, cs) => share(cs, (c) => hourOf(c.t) >= 5 && hourOf(c.t) < 9), (v) => `${pct(v)} of your commits before 9:00`],
  weekend: [(l, cs) => share(cs, (c) => [0, 6].includes(weekdayOf(c.t))), (v) => `${pct(v)} of your commits on weekends`],
  deadline: [(l, cs) => share(cs, (c) => addWeeks(weekStart(c.t), 1) - c.t < DAY),
    (v) => `${pct(v)} of your commits in the last 24 h before the Friday deadline`],
  sprint: [(l, cs) => Math.max(...Object.values(countBy(cs.map((c) => weekStart(c.t))))) / cs.length,
    (v) => `${pct(v)} of your commits in your busiest week`],
  size: [(l, cs) => median(cs.map(lines)), (v) => `${Math.round(v)} lines per commit (median)`],
  small: [(l, cs) => share(cs, (c) => lines(c) < 10), (v) => `${pct(v)} of your commits under 10 lines`],
  carve: [(l, cs) => cs.reduce((s, c) => s + c.del, 0) / Math.max(1, cs.reduce((s, c) => s + c.add, 0)),
    (v) => `${v.toFixed(2)} lines deleted per line added`],
  tests: [(l) => fx(l, (f) => f.test / Math.max(1, f.prod + f.test)), (v) => `${pct(v)} of your file changes in tests`],
  ui: [(l) => fx(l, (f) => f.cmp), (v) => `${v} @Composable functions in today’s code`],
  screens: [(l, cs, ctx) => ctx.screens[l] || 0, (v) => `${v} screens created`],
  explore: [(l) => fx(l, (f) => f.dirs / Math.max(1, f.n)), (v) => `a different folder every ${Math.round(1 / v)} file changes`],
  focus: [(l) => fx(l, (f) => f.top / Math.max(1, f.n)), (v) => `${pct(v)} of your changes in one single folder`],
  moves: [(l) => fx(l, (f) => f.mv), (v) => `${v} files moved or renamed`],
  rework: [(l, cs) => fx(l, (f) => f.boom / Math.max(1, cs.reduce((s, c) => s + c.add, 0))),
    (v) => `${pct(v)} of your lines rewritten within a week`],
  fire: [(l) => fx(l, (f) => f.ff), (v) => `${v} commits less than an hour after a teammate changed the file`],
  pair: [(l, cs) => fx(l, (f) => f.pair / Math.max(1, cs.length)), (v) => `${pct(v)} of your commits co-authored`],
  story: [(l) => fx(l, (f) => f.msg), (v) => `${Math.round(v)} characters per commit message`],
  old: [(l) => fx(l, (f) => f.old), (v) => `${v} changes to files nobody had touched for a month`],
  legacy: [(l, cs, ctx) => (ctx.blame.by[l] || 0) / ctx.blame.total, (v) => `${pct(v)} of today’s Kotlin code`],
  merged: [(l) => D.prs.filter((p) => p.a === l && p.m).length, (v) => `${v} PRs merged`],
  solved: [(l) => D.issues.filter((i) => isCompleted(i) && i.as.includes(l)).length, (v) => `${v} issues solved`],
  opened: [(l) => D.issues.filter((i) => i.by === l).length, (v) => `${v} issues opened`],
  reviews: [(l) => reviewsBy(l)?.length ?? null, (v) => `${v} reviews of other people’s PRs`],
  comments: [(l) => reviewsBy(l)?.reduce((s, r) => s + r.lc, 0) ?? null, (v) => `${v} line comments in reviews`],
};

/** Mid-rank percentile of each value among the non-null ones, 0 (lowest) to 1 (highest); null when they are all equal. */
function percentiles(values) {
  const known = Object.values(values).filter((v) => v != null);
  if (new Set(known).size < 2) return {};
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v != null).map(([l, v]) => {
    const below = known.filter((x) => x < v).length, equal = known.filter((x) => x === v).length;
    return [l, (below + (equal - 1) / 2) / (known.length - 1)];
  }));
}

/**
 * Every trait of the `logins` from their human `commits`: { key: { values: { login: value }, p: { login: percentile },
 * text(value) } }. A trait on which everyone is equal has an empty `p`: it says nothing.
 */
export function teamTraits(commits, logins) {
  const ctx = { blame: blame(), screens: {} };
  for (const u of D.units) {
    const author = [u.screen, u.viewModel].find((f) => f && !f.inPR && !f.inBranch)?.author;
    if (author) ctx.screens[author] = (ctx.screens[author] || 0) + 1;
  }
  const mine = Object.fromEntries(logins.map((l) => [l, commits.filter((c) => c.a === l)]));
  return Object.fromEntries(Object.entries(TRAITS).map(([key, [value, text]]) => {
    const values = Object.fromEntries(logins.map((l) => [l, value(l, mine[l], ctx)]));
    return [key, { values, p: percentiles(values), text }];
  }));
}
