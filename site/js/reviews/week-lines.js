// Lines reviewed and merged per person during a week, for the Open PRs tab (pure logic). PR sizes (add, del)
// come from GraphQL, so this only has data when the fetch had a token (D.hasToken).

import { ts } from '../core/utils.js';
import { D } from '../core/store.js';
import { isHuman, peerReviews } from './stats.js';

/** [{ login, n: PRs, add, del }], most lines first, from [[login, pr]] pairs (each PR once per login). */
function linesBy(pairs) {
  const out = {};
  for (const [login, pr] of pairs) {
    const s = (out[login] ||= { login, n: 0, add: 0, del: 0 });
    s.n++;
    s.add += pr.add;
    s.del += pr.del;
  }
  return Object.values(out).sort((a, b) => b.add + b.del - a.add - a.del);
}

const sized = () => D.prs.filter((p) => p.add != null);

/** Per reviewer: the PRs of others they reviewed in [from, to), however many times, and their lines. */
export const reviewedLines = (from, to) => linesBy(sized().flatMap((pr) =>
  [...new Set(peerReviews(pr).filter((r) => r.t >= from && r.t < to).map((r) => r.login))].map((login) => [login, pr])));

/** Per author: their PRs merged in [from, to) and their lines. */
export const mergedLines = (from, to) => linesBy(sized()
  .filter((p) => p.m && isHuman(p.a) && ts(p.m) >= from && ts(p.m) < to).map((pr) => [pr.a, pr]));
