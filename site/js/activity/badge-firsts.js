// Fixed badges of the Activity tab: single past moments of the repo (the first commit, PR, review, issue, test,
// screen, label, merge of main and abandoned PR, and the jubilees; D.first holds the ones read with git or from
// issue events), which nobody can take away. The value is the moment, shown as a date.
// Returns badge definitions for badges() in ./badges.js.

import { fmtDate, fmtNum, ts } from '../core/utils.js';
import { D } from '../core/store.js';
import { peerReviews } from '../reviews/stats.js';

const JUBILEE_EVERY = 100; // one PR and one issue jubilee per hundred

/** Badge definition of one moment: `login` did it at unix `t`; none (hidden) without a login. */
const moment = (icon, title, rule, login, t) => [icon, title, rule, login ? { [login]: t } : {}, fmtDate];

/** The item with the smallest time(item), or undefined. */
const earliest = (items, time) => items.reduce((a, x) => (a === undefined || time(x) < time(a) ? x : a), undefined);

/** Commit milestones reached: 100, 500, 1000, then every 1000. */
function commitMilestones(count) {
  const milestones = [100, 500];
  for (let n = 1000; n <= count; n += 1000) milestones.push(n);
  return milestones.filter((n) => n <= count);
}

/** Jubilee badges "<title> #n" of `items` (each a `noun`) sorted oldest first: one per JUBILEE_EVERY, to author(item). */
function jubilees(icon, title, noun, items, author, time) {
  const out = [];
  for (let n = JUBILEE_EVERY; n <= items.length; n += JUBILEE_EVERY) {
    const item = items[n - 1];
    const rule = `opened the ${fmtNum(n)}th ${noun} of the repo`;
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
    moment('⚰️', 'First funeral', 'author of the first PR closed without being merged', firstClose?.a, ts(firstClose?.cl)),
    moment('🖼️', 'First screen', 'created the first Screen file that reached main', ...firstScreen()),
    ...commitMilestones(commits.length).map((n) =>
      moment('🎉', `Commit #${fmtNum(n)}`, `wrote the ${fmtNum(n)}th commit of the repo`, commits[n - 1].a, commits[n - 1].t)),
    ...jubilees('🎂', 'PR', 'PR', prs, (p) => p.a, (p) => ts(p.c)),
    ...jubilees('🎈', 'Issue', 'issue', issues, (i) => i.by, (i) => ts(i.c)),
  ];
}
