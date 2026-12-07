// PR, review and issue badges of the Activity tab. PR sizes, drafts' ready dates and reviews come from
// GraphQL, so most of them only appear when the fetch had a token (D.hasToken); badges with no data are hidden.
// Returns badge definitions for badges() in ./badges.js.

import { DAY, countBy, fmtDuration, fmtNum, mean, plural, ts } from '../core/utils.js';
import { D, NOW, isCompleted } from '../core/store.js';
import { firstReviewWait, isHuman, peerReviews, reviewMatrix, reviewerStats } from '../reviews/stats.js';

const MIN_PRS = 3; // below this, an average per PR says nothing
const SAVE_AFTER = 2 * DAY; // a first review after this long "saves" the PR

/** { login: value(their PRs) } over the authors of human PRs kept by `keep`; value may return null. */
function perAuthor(keep, value) {
  const groups = {};
  for (const pr of D.prs.filter((p) => isHuman(p.a) && keep(p))) (groups[pr.a] ||= []).push(pr);
  return Object.fromEntries(Object.entries(groups).map(([login, prs]) => [login, value(prs)]));
}

/** fmtDuration(), with minutes under an hour (fast merges and answers would all read "0h"). */
const duration = (sec) => (sec < 3600 ? `${Math.round(sec / 60)} min` : fmtDuration(sec));

const openToMerge = (p) => ts(p.m) - ts(p.c);
const lines = (p) => p.add + p.del;

/** Seconds a PR spent as a draft: until marked ready, or until now / its closing if it never was. */
function draftTime(p) {
  if (p.rdy) return p.rdy - ts(p.c);
  return p.d ? (ts(p.cl) || NOW) - ts(p.c) : 0;
}

/** { "a b": reviews a gave b + reviews b gave a } for the pairs who both review each other. */
function buddies() {
  const m = reviewMatrix();
  const out = {};
  for (const a of Object.keys(m)) {
    for (const b of Object.keys(m[a])) if (a < b && m[b]?.[a]) out[`${a} ${b}`] = m[a][b] + m[b][a];
  }
  return out;
}

/** { login: comments they left on their own PRs (answers to reviews: each of their "reviews" counts at least once) }. */
function ownComments() {
  const out = {};
  for (const pr of D.prs) {
    for (const [login, , , lc = 0] of pr.rv || []) if (login === pr.a) out[login] = (out[login] || 0) + Math.max(1, lc);
  }
  return out;
}

/** { login: distinct labels on the issues assigned to them }. */
function labelsByAssignee() {
  const labels = {};
  for (const i of D.issues) for (const login of i.as) for (const l of i.labels) (labels[login] ||= new Set()).add(l.name);
  return Object.fromEntries(Object.entries(labels).map(([login, set]) => [login, set.size]));
}

/** { login: longest run of their reviews on one PR requesting changes or commenting, with no approval in between }. */
function pushBackRuns() {
  const best = {};
  for (const pr of D.prs) {
    const runs = {};
    for (const r of peerReviews(pr)) {
      runs[r.login] = ['C', 'R'].includes(r.state) ? (runs[r.login] || 0) + 1 : 0;
      best[r.login] = Math.max(best[r.login] || 0, runs[r.login]);
    }
  }
  return best;
}

const LANDING_SLACK = 60; // seconds between a PR's merged_at and the time of its merge commit
const MIN_WIZARD_LINES = 100; // below this, a ratio of deleted to added lines says nothing
const BUG = /\bbugs?\b/i;

/**
 * (PR) => the commits it brought to main, merge commits left out: those whose `landed` time is its merge commit's.
 * [] when not found, e.g. a PR whose commits were all already on main.
 */
function commitsOfPR() {
  const byLanding = new Map();
  for (const c of D.commits.filter((x) => x.landed && !x.merge)) {
    if (!byLanding.has(c.landed)) byLanding.set(c.landed, []);
    byLanding.get(c.landed).push(c);
  }
  const times = [...byLanding.keys()];
  return (p) => {
    const merge = ts(p.m);
    const near = times.find((t) => Math.abs(t - merge) <= LANDING_SLACK);
    return near ? byLanding.get(near) : [];
  };
}

/** { login: longest time an issue assigned to them stayed open before being closed as completed }. */
function coldCases() {
  const out = {};
  for (const i of D.issues.filter(isCompleted)) {
    for (const login of i.as) out[login] = Math.max(out[login] || 0, ts(i.cl) - ts(i.c));
  }
  return out;
}

/** Bug issues: a "bug" label or the word bug in the title. */
const isBug = (i) => BUG.test(i.title) || i.labels.some((l) => BUG.test(l.name));

/** Badge definitions: [icon, title, rule, { login: value }, format, lowest wins?]. */
export function prBadges() {
  const merged = (p) => p.m;
  const sized = (p) => p.m && p.add != null;
  const prsText = (n) => plural(n, 'PR');
  const reviews = reviewerStats();
  const fromReviews = (value) => Object.fromEntries(reviews.map((s) => [s.login, value(s)]));
  const commitsOf = commitsOfPR();
  const burn = (p) => ts(p.m) - Math.min(ts(p.m), ...commitsOf(p).map((c) => c.t)); // 0 without commits of its own
  const saviors = D.prs.filter((p) => firstReviewWait(p) > SAVE_AFTER).map((p) => peerReviews(p)[0].login);
  return [
    ['🏰', 'King under the Mountain', 'most of their PRs merged', perAuthor(merged, (ps) => ps.length), prsText],
    ['👁️', 'Eye of Sauron', 'most reviews given on the PRs of others: nothing gets past it', fromReviews((s) => s.reviews),
      (n) => plural(n, 'review')],
    ['🚀', 'Speedrun', 'PR merged the fastest after being opened', perAuthor(merged, (ps) => Math.min(...ps.map(openToMerge))),
      duration, true],
    ['🐌', 'Snail', 'PR that stayed open the longest before being merged', perAuthor(merged, (ps) => Math.max(...ps.map(openToMerge))),
      fmtDuration],
    ['🦣', 'Mammoth', 'biggest merged PR (lines added + deleted)', perAuthor(sized, (ps) => Math.max(...ps.map(lines))),
      (n) => `${fmtNum(n)} lines`],
    ['🪶', 'Feather', `fewest lines per merged PR on average (${MIN_PRS}+ PRs): well-cut PRs`,
      perAuthor(sized, (ps) => (ps.length < MIN_PRS ? null : mean(ps.map(lines)))), (v) => `${Math.round(v)} lines per PR`, true],
    ['📝', 'Eternal draft', 'most time spent in draft, all PRs together', perAuthor(() => true, (ps) => ps.reduce((s, p) => s + draftTime(p), 0)),
      fmtDuration],
    ['🥃', 'One-shot', 'most merged PRs made of a single commit',
      perAuthor(merged, (ps) => ps.filter((p) => commitsOf(p).length === 1).length), prsText],
    ['🕯️', 'Slow burn', 'longest time between the first commit of a merged PR and its merge',
      perAuthor(merged, (ps) => Math.max(...ps.map(burn))), fmtDuration],
    ['🧙', 'Wizard', `most lines deleted per line added in one merged PR (${MIN_WIZARD_LINES}+ lines)`,
      perAuthor((p) => sized(p) && lines(p) >= MIN_WIZARD_LINES, (ps) => Math.max(...ps.map((p) => p.del / Math.max(1, p.add)))),
      (v) => `${v.toFixed(1)} deleted per line added`],
    ['🎯', 'Flawless', 'most PRs approved by their very first review', perAuthor((p) => peerReviews(p)[0]?.state === 'A', (ps) => ps.length),
      prsText],
    ['🪦', 'Graveyard', 'most PRs closed without being merged', perAuthor((p) => p.cl && !p.m, (ps) => ps.length), prsText],
    ['🧲', 'Review magnet', 'most reviews received on their PRs',
      perAuthor(() => true, (ps) => ps.reduce((s, p) => s + peerReviews(p).length, 0)), (n) => plural(n, 'review')],
    ['🙋', 'Always volunteered', 'most review requests received',
      countBy(D.prs.flatMap((p) => (p.rq || []).filter(([login]) => login !== p.a).map(([login]) => login))), (n) => plural(n, 'request')],
    ['🤝', 'Best buddies', 'the pair who review each other the most', buddies(), (n) => plural(n, 'review')],
    ['🦸', 'Savior', 'most first reviews on PRs that had been waiting for over 2 days', countBy(saviors), prsText],
    ['🔍', 'Magnifier', `most line comments per review on average (${MIN_PRS}+ reviews)`,
      fromReviews((s) => (s.reviews < MIN_PRS ? null : s.lcPerReview)), (v) => `${v.toFixed(1)} per review`],
    ['💬', 'Chatterbox', 'most line comments written in reviews', fromReviews((s) => s.lineComments), (n) => plural(n, 'line comment')],
    ['⚔️', 'The warrior', 'most reviews in a row on one PR requesting changes or commenting, without approving',
      pushBackRuns(), (n) => `${plural(n, 'review')} in a row`],
    ['🪞', 'Narcissus', 'most comments on their own PRs', ownComments(), (n) => plural(n, 'comment')],
    ['🧊', 'Ice cube', 'slowest average answer to a review request', fromReviews((s) => s.meanAnswer), duration],
    ['⚡', 'Flash', 'fastest median answer to a review request', fromReviews((s) => s.medianAnswer), duration, true],
    ['🐛', 'Exterminator', 'most issues closed as completed, credited to every assignee',
      countBy(D.issues.filter(isCompleted).flatMap((i) => i.as)), (n) => plural(n, 'issue')],
    ['🗄️', 'Cold case', 'solved the issue that stayed open the longest, credited to every assignee', coldCases(), fmtDuration],
    ['🔁', 'Déjà vu', 'reopened the most issues', countBy(D.issues.flatMap((i) => i.ro || [])), (n) => plural(n, 'reopening')],
    ['🏷️', 'Labeler', 'most different labels on the issues assigned to them', labelsByAssignee(), (n) => plural(n, 'label')],
    ['🕵️', 'Detective', 'most bug issues they opened that someone else solved',
      countBy(D.issues.filter((i) => isBug(i) && isCompleted(i) && i.as.length && !i.as.includes(i.by)).map((i) => i.by).filter(isHuman)),
      (n) => plural(n, 'bug')],
    ['📋', 'Product owner', 'most issues opened', countBy(D.issues.map((i) => i.by).filter(isHuman)), (n) => plural(n, 'issue')],
  ];
}
