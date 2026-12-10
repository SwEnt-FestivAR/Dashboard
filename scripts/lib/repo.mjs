// Data read from the FestivAR clone with git and the file system: commits (with when they landed on the default
// branch), hotspots with their line owners, and git blame counts per author (composables, oldest line).

import fs from 'node:fs';
import path from 'node:path';
import { MERGE_SUBJECT, SRC, git } from './env.mjs';
import { resolve } from './people.mjs';

/** Text of a file of the FestivAR clone (path relative to its root). */
export const readFile = (file) => fs.readFileSync(path.join(SRC, file), 'utf8');
/** Number of lines of a text. */
export const countLines = (text) => text.split('\n').length;

/** [{ login, n }] sorted by n, from { login: n }. */
export const ranked = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([login, n]) => ({ login, n }));

const HALF_LIFE_DAYS = 14; // a change counts half as much after two weeks (two sprints)

/**
 * Commits of the default branch with their line stats, plus, per file, what the
 * hotspots need: commits touching it, when last, and its recent activity `heat`.
 * heat = Σ over its commits of 0.5^(age / HALF_LIFE_DAYS) × log2(1 + lines changed in the file), where the
 * age is measured from the newest commit (so the score does not depend on when the script runs).
 * Renames are followed: changes made under an older path count for the file's current path (see renamedPath()).
 * Each commit also gets `landed`, when it reached the branch (see landingTimes()). Merge commits are kept, flagged and
 * with no lines or files (git log prints no stats for them), so commit counts match GitHub's; file stats skip them.
 * A single-parent commit with a merge subject (MERGE_SUBJECT in lib/env.mjs) is flagged the same way, so the
 * other people's work it brings in is not credited to the person who merged.
 * `changes` lists every file change, newest first, for fileHabits() in lib/habits.mjs.
 * Returns { commits: [[unix, login, added, deleted, landed, files touched, 1 for a merge commit]],
 *           fileChanges: { path: { n, heat, last } },
 *           changes: [[unix, login, current path of the file, renamed or moved in this commit, lines added, deleted]] }.
 */
export function readCommits(branch) {
  const log = git('log', branch, '-M', '--format=%x1e%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%s', '--numstat');
  const landed = landingTimes(branch);
  const commits = [];
  const fileChanges = {};
  const changes = [];
  const current = {}; // older path -> path it has now, filled while walking back in time
  let newest = null;
  for (const chunk of log.split('\x1e').slice(1)) {
    const [head, ...stats] = chunk.split('\n');
    const [sha, parents, name, email, at, subject] = head.split('\x1f');
    const t = Number(at);
    const login = resolve(name, email, sha);
    if (parents.split(' ').length > 1 || MERGE_SUBJECT.test(subject)) {
      commits.push([t, login, 0, 0, landed.get(sha), 0, 1]);
      continue;
    }
    newest ??= t; // git log lists the newest commit first
    const decay = 0.5 ** ((newest - t) / 86400 / HALF_LIFE_DAYS);
    let add = 0, del = 0, files = 0;
    for (const line of stats) {
      const [a, d, entry] = line.split('\t');
      if (!entry) continue;
      const [from, to] = renamedPath(entry);
      const file = current[to] || to;
      if (from !== to) current[from] = file;
      const changed = /^\d+$/.test(a) ? Number(a) + Number(d) : 0; // binary files show "-"
      files++;
      add += changed && Number(a);
      del += changed && Number(d);
      const fc = (fileChanges[file] ||= { n: 0, heat: 0, last: t });
      fc.n++;
      fc.heat += decay * Math.log2(1 + changed);
      changes.push([t, login, file, from !== to, changed && Number(a), changed && Number(d)]);
    }
    commits.push([t, login, add, del, landed.get(sha), files]);
  }
  return { commits, fileChanges, changes };
}

/**
 * [old path, new path] of a --numstat entry: "a/{Old.kt => New.kt}", "a/{ => b}/X.kt" or "old => new" for a
 * rename, otherwise the same path twice.
 */
export function renamedPath(entry) {
  const braces = entry.match(/^(.*)\{(.*) => (.*)\}(.*)$/);
  if (braces) {
    const [, pre, from, to, post] = braces;
    const join = (mid) => `${pre}${mid}${post}`.replace('//', '/');
    return [join(from), join(to)];
  }
  const plain = entry.split(' => ');
  return plain.length === 2 ? plain : [entry, entry];
}

/**
 * Map sha -> unix when the commit reached the branch: the committer date of the first-parent commit of the
 * branch that brought it in, i.e. the merge commit of its PR (or the commit itself when pushed directly).
 * Walks the first-parent chain from oldest to newest: everything reachable from a merge that is not yet
 * claimed was brought in by that merge, since older merges already claimed all of their ancestors.
 */
function landingTimes(branch) {
  const parents = new Map(), committed = new Map();
  for (const line of git('log', branch, '--format=%H %ct %P').split('\n').filter(Boolean)) {
    const [sha, ct, ...ps] = line.split(' ');
    parents.set(sha, ps);
    committed.set(sha, Number(ct));
  }
  const chain = [];
  for (let sha = git('rev-parse', branch).trim(); sha; sha = parents.get(sha)?.[0]) chain.push(sha);
  const landed = new Map();
  for (const merge of chain.reverse()) {
    const stack = [merge];
    while (stack.length) {
      const sha = stack.pop();
      if (landed.has(sha) || !parents.has(sha)) continue;
      landed.set(sha, committed.get(merge));
      stack.push(...parents.get(sha));
    }
  }
  return landed;
}

// Weights of the hotspot criteria (they sum to 1): how widely the file is used matters most, then how much
// it changes lately, then its size.
const WEIGHTS = { uses: 0.5, heat: 0.3, lines: 0.2 };

const blames = new Map(); // file -> blameLines(), so each file is blamed once per run

/**
 * Current lines of a file at the tip of the branch with who wrote each one, by `git blame` (whitespace-only
 * changes ignored, renames of the whole file followed): [{ login, t: unix when they wrote it, text }].
 */
export function blameLines(branch, file) {
  if (blames.has(file)) return blames.get(file);
  const out = [];
  let sha = '', name = '', login = '', t = 0;
  for (const line of git('blame', '--line-porcelain', '-w', branch, '--', file).split('\n')) {
    if (/^[0-9a-f]{40} /.test(line)) sha = line.slice(0, 40);
    else if (line.startsWith('author ')) name = line.slice(7);
    else if (line.startsWith('author-mail ')) login = resolve(name, line.slice(13, -1), sha); // "author-mail <email>"
    else if (line.startsWith('author-time ')) t = Number(line.slice(12));
    else if (line.startsWith('\t')) out.push({ login, t, text: line.slice(1) });
  }
  blames.set(file, out);
  return out;
}

/** { login: lines } of a file at the tip of the branch: who wrote each of its current lines (blameLines()). */
function lineOwners(branch, file) {
  const owners = {};
  for (const { login } of blameLines(branch, file)) owners[login] = (owners[login] || 0) + 1;
  return owners;
}

/** { login: unix of the oldest non-blank line they wrote that is still in the files (git blame) }. */
export function oldestLines(branch, files) {
  const out = {};
  for (const file of files) {
    for (const { login, t, text } of blameLines(branch, file)) if (text.trim() && !(out[login] <= t)) out[login] = t;
  }
  return out;
}

/** { login: @Composable functions they wrote } in the files: lines starting with the annotation, by git blame. */
export function composableAuthors(branch, files) {
  const out = {};
  for (const file of files) {
    for (const { login, text } of blameLines(branch, file)) {
      if (text.trim().startsWith('@Composable')) out[login] = (out[login] || 0) + 1;
    }
  }
  return out;
}

/**
 * Usages of each file of the file graph: how many OTHER production files (app/src/main) mention its class
 * (see fileGraph() in files.mjs). Returns (index) => count.
 */
function usageCounter(p, e) {
  const users = p.map(() => new Set());
  for (const [a, b] of e) if (p[a].startsWith('app/src/main/')) users[b].add(a);
  return (i) => users[i].size;
}

/**
 * Percentile function over the values: (x) => 0–100, using mid-ranks so that ties share the same middle
 * position (otherwise, when most files have 0 usages, a single usage would already rank near the top).
 */
function percentile(values) {
  return (x) => {
    const below = values.filter((v) => v < x).length, equal = values.filter((v) => v === x).length;
    return (100 * (below + equal / 2)) / values.length;
  };
}

/**
 * Every Kotlin file of app/src (the file graph of files.mjs) ranked by a score out of 100: each criterion becomes a percentile
 * (robust to extreme values), then score = 50% usages + 30% recent activity (heat) + 20% lines.
 * Percentiles are measured among production files (app/src/main): test files are never used elsewhere and
 * would skew them; tests are still scored, against that same scale. `authors` are the owners of the file's
 * current lines (lineOwners()), so the main owner is who wrote most of the code as it is today.
 */
export function hotspots({ p, l, e }, fileChanges, branch) {
  const usesOf = usageCounter(p, e);
  const files = p.flatMap((f, i) => (fileChanges[f] ? [{ f, fc: fileChanges[f], lines: l[i], uses: usesOf(i) }] : []));
  const production = files.filter((x) => x.f.startsWith('app/src/main/'));
  const pct = {
    uses: percentile(production.map((x) => x.uses)),
    heat: percentile(production.map((x) => x.fc.heat)),
    lines: percentile(production.map((x) => x.lines)),
  };
  return files
    .map(({ f, fc, lines, uses }) => ({
      f, n: fc.n, heat: Math.round(fc.heat * 10) / 10, lines, uses, last: fc.last, authors: ranked(lineOwners(branch, f)),
      score: Math.round(WEIGHTS.uses * pct.uses(uses) + WEIGHTS.heat * pct.heat(fc.heat) + WEIGHTS.lines * pct.lines(lines)),
    }))
    .sort((a, b) => b.score - a.score);
}

