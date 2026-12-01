// Activity profiles of the Activity tab (pure logic): for each person, six kinds of contribution, each as a share
// of the team's best on that axis, so a radar shows who is rather a coder, a reviewer or an organizer.

import { countBy } from '../core/utils.js';
import { D, isCompleted } from '../core/store.js';
import { peerReviews } from '../reviews/stats.js';

/** Dial of the profile radars for drawPersonClocks() in ./clocks.js. */
export const PROFILE_DIAL = {
  labels: ['Commits', 'Merged', 'Reviews', 'Comments', 'Issues', 'Lines'], // short, to fit the small radars
  small: 1, unit: '% of the team’s best',
};

/** { login: sum of value(item) } over the items, credited to login(item). */
function totalsBy(items, login, value) {
  const out = {};
  for (const item of items) out[login(item)] = (out[login(item)] || 0) + value(item);
  return out;
}

/**
 * { login: [6 values, each 0–100 = % of the best person on that axis] } for the logins, in PROFILE_DIAL order.
 * `commits` are the human commits; issues solved are credited to every assignee; reviews only exist with a token.
 */
export function profiles(commits, logins) {
  const reviews = D.prs.flatMap(peerReviews);
  const axes = [
    countBy(commits.map((c) => c.a)),
    countBy(D.prs.filter((p) => p.m).map((p) => p.a)),
    countBy(reviews.map((r) => r.login)),
    totalsBy(reviews, (r) => r.login, (r) => r.lc),
    countBy(D.issues.filter(isCompleted).flatMap((i) => i.as)),
    totalsBy(commits, (c) => c.a, (c) => c.add + c.del),
  ];
  const best = axes.map((axis) => Math.max(0, ...logins.map((l) => axis[l] || 0)));
  return Object.fromEntries(logins.map((l) => [l, axes.map((axis, i) => (best[i] ? Math.round(((axis[l] || 0) / best[i]) * 100) : 0))]));
}
