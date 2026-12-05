// First moments of the repo for the fixed badges of the Activity tab: the first test file, the first merge of the
// default branch into a feature branch (the first conflict to settle) and the first label put on an issue and on a PR.

import { git } from './env.mjs';
import { fromApiUser, resolve } from './people.mjs';
import { api, lastPage } from './github.mjs';

const isTest = (f) => /^app\/src\/(test|androidTest)\//.test(f) && f.endsWith('.kt');
const MAX_EVENT_PAGES = 5; // pages of issue events read from the oldest one, to find the first labels

/** [unix, login, path] of the oldest change to a Kotlin test file (its creation, renames followed), or null. */
export function firstTestFile(changes) {
  const first = changes.findLast(([, , file]) => isTest(file));
  return first ? first.slice(0, 3) : null;
}

/**
 * [unix, login] of the oldest merge of the default branch into another one ("Merge branch 'main' into …" or
 * "Merge remote-tracking branch 'origin/main' into …"), reachable from the default branch; null if none.
 */
export function firstMainMerge(branch) {
  const log = git('log', branch, '--merges', '--reverse', '--format=%H%x1f%an%x1f%ae%x1f%at%x1f%s');
  const re = new RegExp(`^Merge (remote-tracking )?branch '(origin/)?${branch}' into `);
  for (const line of log.split('\n').filter(Boolean)) {
    const [sha, name, email, at, subject] = line.split('\x1f');
    if (re.test(subject)) return [Number(at), resolve(name, email, sha)];
  }
  return null;
}

/**
 * { issue: [unix, login], pr: [unix, login] } of the first "labeled" event on an issue and on a PR (null when none),
 * read from the oldest pages of the repo's issue events (newest first, so the last page holds the oldest ones).
 * Costs 1 + up to MAX_EVENT_PAGES requests.
 */
export async function firstLabels() {
  const out = { issue: null, pr: null };
  const last = await lastPage('issues/events?per_page=100');
  for (let page = last; page > Math.max(0, last - MAX_EVENT_PAGES) && !(out.issue && out.pr); page--) {
    const events = await api(`issues/events?per_page=100&page=${page}`);
    for (const e of events.filter((x) => x.event === 'labeled').reverse()) {
      const kind = e.issue?.pull_request ? 'pr' : 'issue';
      out[kind] ||= [Date.parse(e.created_at) / 1000, fromApiUser(e.actor)];
    }
  }
  return out;
}
