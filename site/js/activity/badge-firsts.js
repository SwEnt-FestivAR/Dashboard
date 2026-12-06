// Fixed badges of the Activity tab: single past moments of the repo (the first commit, PR, review, issue, test,
// screen, label, merge of main, revert and abandoned PR, the opener of each week, and the jubilees of commits, lines,
// PRs and issues; D.first holds the ones read with git or from issue events), which nobody can take away. The value
// is the moment, shown as a date.
// Returns badge definitions for badges() in ./badges.js.

import { addWeeks, fmtDate, fmtNum, ts, weekStart } from '../core/utils.js';
import { D } from '../core/store.js';
import { peerReviews } from '../reviews/stats.js';

const JUBILEE_EVERY = 100; // one PR and one issue jubilee per hundred

/** Badge definition of one moment: `login` did it at unix `t`; none (hidden) without a login. */
const moment = (icon, title, rule, login, t) => [icon, title, rule, login ? { [login]: t } : {}, fmtDate];

/** The item with the smallest time(item), or undefined. */
const earliest = (items, time) => items.reduce((a, x) => (a === undefined || time(x) < time(a) ? x : a), undefined);

/** "1st", "2nd", "3rd", "10,000th"… */
function ordinal(n) {
  const suffix = { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10];
  return fmtNum(n) + (suffix && Math.floor(n / 10) % 10 !== 1 ? suffix : 'th');
}

/** Commit milestones reached: 100, 500, 1000, then every 1000. */
function commitMilestones(count) {
  const milestones = [100, 500];
  for (let n = 1000; n <= count; n += 1000) milestones.push(n);
  return milestones.filter((n) => n <= count);
}

/** Line milestones reached: 1, 10, 100, 1000, 10,000, 50,000, 100,000, then every 100,000. */
function lineMilestones(count) {
  const milestones = [1, 10, 100, 1000, 10000, 50000];
  for (let n = 100000; n <= count; n += 100000) milestones.push(n);
  return milestones.filter((n) => n <= count);
}

/** Badges "Line #n": the commit (sorted oldest first) whose added lines took the running total of added lines past n. */
function lineJubilees(commits) {
  const out = [];
  const milestones = lineMilestones(commits.reduce((s, c) => s + c.add, 0));
  let total = 0;
  for (const c of commits) {
    total += c.add;
    while (milestones.length && milestones[0] <= total) {
      const n = milestones.shift();
      out.push(moment('✍️', `Line #${fmtNum(n)}`, `wrote the ${ordinal(n)} line added to the repo`, c.a, c.t));
    }
  }
  return out;
}

/** Badges "Week n opener": the first commit (sorted oldest first) of each week, weeks numbered from the first commit's. */
function weekOpeners(commits) {
  const firsts = new Map(); // week start -> its first commit
  for (const c of commits) if (!firsts.has(weekStart(c.t))) firsts.set(weekStart(c.t), c);
  if (!firsts.size) return [];
  const out = [];
  const last = Math.max(...firsts.keys());
  let n = 1;
  for (let week = weekStart(commits[0].t); week <= last; week = addWeeks(week, 1), n++) {
    const c = firsts.get(week);
    if (c) out.push(moment('🔔', `Week ${n} opener`, `wrote the first commit of week ${n}, right after Friday 12:00`, c.a, c.t));
  }
  return out;
}

/** Jubilee badges "<title> #n" of `items` (each a `noun`) sorted oldest first: one per JUBILEE_EVERY, to author(item). */
function jubilees(icon, title, noun, items, author, time) {
  const out = [];
  for (let n = JUBILEE_EVERY; n <= items.length; n += JUBILEE_EVERY) {
    const item = items[n - 1];
    const rule = `opened the ${ordinal(n)} ${noun} of the repo`;
    out.push(moment(icon, `${title} #${fmtNum(n)}`, rule, author(item), time(item)));
  }
  return out;
}

/** The first Screen file that reached main: [author, created] or []. */
function firstScreen() {
  const onMain = D.units.map((u) => u.screen).filter((f) => f && !f.inPR && !f.inBranch);
  const first = earliest(onMain, (f) => f.created);
  return first ? [first.author, first.created] : [];
}

/** Badge definitions: [icon, title, rule, { login: value }, format]. All commits count, bots' too (a bot hides the badge). */
export function firstBadges() {
  const commits = [...D.commits].sort((a, b) => a.t - b.t);
  const prs = [...D.prs].sort((a, b) => ts(a.c) - ts(b.c));
  const issues = [...D.issues].sort((a, b) => ts(a.c) - ts(b.c));
  const firstMerge = earliest(prs.filter((p) => p.m), (p) => ts(p.m));
  const firstReview = earliest(D.prs.flatMap(peerReviews), (r) => r.t);
  const firstClose = earliest(prs.filter((p) => p.cl && !p.m), (p) => ts(p.cl));
  const first = (key) => [...(D.first?.[key] || [])].slice(0, 2).reverse(); // [login, unix]
  return [
    moment('🐣', 'Founder', 'wrote the very first commit of the repo', commits[0]?.a, commits[0]?.t),
    moment('🩸', 'First blood', 'author of the first merged PR', firstMerge?.a, ts(firstMerge?.m)),
    moment('🧐', 'First critic', 'gave the very first review of a teammate’s PR', firstReview?.login, firstReview?.t),
    moment('📜', 'Genesis', 'opened the very first issue', issues[0]?.by, ts(issues[0]?.c)),
    moment('🧪', 'Patient zero', 'wrote the first test file of the repo', ...first('test')),
    moment('🔀', 'First conflict', 'first to merge main into their branch to catch up', ...first('merge')),
    moment('💧', 'Baptism', 'put the very first label on an issue', ...first('issue')),
    moment('🔖', 'PR baptism', 'put the very first label on a PR', ...first('pr')),
    moment('⏪', 'First revert', 'wrote the first commit reverting another one ("Revert …")', ...first('revert')),
    moment('⚰️', 'First funeral', 'author of the first PR closed without being merged', firstClose?.a, ts(firstClose?.cl)),
    moment('🖼️', 'First screen', 'created the first Screen file that reached main', ...firstScreen()),
    ...commitMilestones(commits.length).map((n) =>
      moment('🎉', `Commit #${fmtNum(n)}`, `wrote the ${ordinal(n)} commit of the repo`, commits[n - 1].a, commits[n - 1].t)),
    ...lineJubilees(commits),
    ...weekOpeners(commits),
    ...jubilees('🎂', 'PR', 'PR', prs, (p) => p.a, (p) => ts(p.c)),
    ...jubilees('🎈', 'Issue', 'issue', issues, (i) => i.by, (i) => ts(i.c)),
  ];
}
