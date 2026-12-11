// Wrapped tab, what a person built (pure logic): their PRs, reviews, issues, screens, their share of today's code
// (git blame of every Kotlin file, D.hotspots), the people they share files with, their word of the year (in PR
// titles), their badges and their archetype (the strongest axis of their Activity profile).

import { countBy, ts } from '../core/utils.js';
import { D, isCompleted } from '../core/store.js';
import { isHuman, peerReviews, readyAt, reviewMatrix } from '../reviews/stats.js';
import { PROFILE_DIAL, profiles } from '../activity/profiles.js';
import { isTest } from '../code/files.js';
import { top } from './rhythm.js';

const TOP_FILES = 5; // "your top tracks"
const TOP_PEOPLE = 3; // "your top artists"
const MIN_WORD = 4; // shorter words of PR titles are left out (and, the, fix…)
const STOP_WORDS = new Set(['feature', 'feat', 'with', 'from', 'into', 'when', 'that', 'this', 'should', 'merge', 'branch', 'main',
  'update', 'updated', 'adds', 'added', 'improvement', 'bugfix', 'hotfix', 'chore', 'more', 'some', 'have', 'make', 'also', 'them', 'their', 'than', 'then', 'only']);

// Archetype per axis of the Activity profile (PROFILE_DIAL order): [name, emoji, one line about it].
const ARCHETYPES = [
  ['The Machine', '🤖', 'You commit like other people breathe.'],
  ['The Shipper', '🚢', 'Your code does not stay in branches: it lands.'],
  ['The Guardian', '🛡️', 'Nothing reaches main without going past you.'],
  ['The Mentor', '🧑‍🏫', 'Your line comments made everyone’s code better.'],
  ['The Problem Solver', '🧩', 'Issues come in, solutions come out.'],
  ['The Architect', '🏗️', 'Whole walls of FestivAR are made of your lines.'],
];

/** Lines changed by a PR, or null without the review data (add and del come with it). */
const prLines = (p) => (p.add == null ? null : p.add + p.del);

/** Their PRs: opened, merged, the first one merged, the fastest from ready to merged (seconds) and the biggest. */
function prFacts(login) {
  const mine = D.prs.filter((p) => p.a === login);
  const merged = mine.filter((p) => p.m).sort((a, b) => ts(a.m) - ts(b.m));
  const timed = merged.filter((p) => readyAt(p) != null).map((p) => [p, ts(p.m) - readyAt(p)]);
  const sized = merged.filter((p) => prLines(p) != null);
  return {
    opened: mine.length, merged: merged.length, firstMerged: merged[0] || null,
    fastest: timed.reduce((a, b) => (!a || b[1] < a[1] ? b : a), null),
    biggest: sized.reduce((a, b) => (!a || prLines(b) > prLines(a) ? b : a), null),
  };
}

/** Their reviews of other people's PRs: count, line comments, who they review most and who reviews them most. */
function reviewFacts(login) {
  const given = D.prs.flatMap(peerReviews).filter((r) => r.login === login);
  const m = reviewMatrix();
  const reviewers = Object.fromEntries(Object.entries(m).map(([r, authors]) => [r, authors[login] || 0]).filter(([, n]) => n));
  return {
    reviews: given.length, comments: given.reduce((s, r) => s + r.lc, 0),
    favoriteAuthor: top(m[login] || {})?.[0] || null, favoriteReviewer: top(reviewers)?.[0] || null,
  };
}

/** { login: lines of the file they wrote } for every Kotlin file, from git blame. */
const blameOf = (h) => Object.fromEntries(h.authors.map((a) => [a.login, a.n]));

/**
 * Their share of today's Kotlin code: lines, share of all lines, their TOP_FILES files by lines ([[path, lines]], test files
 * left out: the app's own code, not the tests around it),
 * their favorite folder (most of their lines), and the TOP_PEOPLE people who wrote lines in the most of their files.
 */
function codeFacts(login) {
  const files = D.hotspots.map((h) => [h.f, blameOf(h)]).filter(([, blame]) => blame[login]);
  const total = D.hotspots.reduce((s, h) => s + h.authors.reduce((n, a) => n + a.n, 0), 0);
  const lines = files.reduce((s, [, blame]) => s + blame[login], 0);
  const folders = {};
  for (const [f, blame] of files) {
    const folder = f.split('/').slice(-3, -1).join('/');
    folders[folder] = (folders[folder] || 0) + blame[login];
  }
  const mates = countBy(files.flatMap(([, blame]) => Object.keys(blame).filter((l) => l !== login && isHuman(l))));
  return {
    lines, codeShare: total ? lines / total : 0, folder: top(folders)?.[0] || null,
    topFiles: files.filter(([f]) => !isTest(f)).map(([f, blame]) => [f, blame[login]]).sort((a, b) => b[1] - a[1]).slice(0, TOP_FILES),
    mates: Object.entries(mates).sort((a, b) => b[1] - a[1]).slice(0, TOP_PEOPLE),
  };
}

/** Their most used word in their PR titles ([word, times]), or null when no word comes back twice. */
function wordOfTheYear(login) {
  const words = D.prs.filter((p) => p.a === login)
    .flatMap((p) => p.title.toLowerCase().split(/[^a-zà-ÿ]+/))
    .filter((w) => w.length >= MIN_WORD && !STOP_WORDS.has(w));
  const best = top(countBy(words));
  return best && best[1] > 1 ? best : null;
}

/** Their archetype from their Activity profile: the axis where they are closest to the team's best. */
function archetype(login, commits) {
  const axes = profiles(commits, [...new Set(commits.map((c) => c.a))])[login] || [];
  const i = axes.indexOf(Math.max(...axes));
  const [name, icon, line] = ARCHETYPES[i] || ARCHETYPES[0];
  return { name, icon, line, axis: PROFILE_DIAL.labels[i], score: axes[i] || 0 };
}

/**
 * Everything `login` built: PRs (see prFacts), reviews (reviewFacts, zero without the review data), issues solved
 * (credited to every assignee) and opened, screens they created on main, their share of today's code (codeFacts),
 * word of the year, archetype, and the badges they hold among `won` (from badges() of activity/badges.js).
 */
export function work(login, commits, won) {
  const holds = (list) => list.filter((b) => b.logins.includes(login));
  return {
    prs: prFacts(login), review: reviewFacts(login), code: codeFacts(login),
    solved: D.issues.filter((i) => isCompleted(i) && i.as.includes(login)).length,
    reported: D.issues.filter((i) => i.by === login).length,
    screens: D.units.filter((u) => [u.screen, u.viewModel].some((f) => f && !f.inPR && !f.inBranch && f.author === login)).map((u) => u.key),
    word: wordOfTheYear(login), archetype: archetype(login, commits),
    badges: { live: holds(won.live), fixed: holds(won.fixed) },
  };
}
