// GitHub API access: REST (paginated, optionally cached) and GraphQL (PR reviews and sizes, issue reopenings).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CACHE, REPO, TOKEN } from './env.mjs';
import { fromApiUser, person } from './people.mjs';

let calls = 0;
/** Number of real HTTP requests made so far (cache hits excluded). */
export const apiCalls = () => calls;

const HEADERS = { 'User-Agent': 'festivar-dashboard', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) };

const RETRIES = 3; // attempts after the first one, for GitHub's transient errors

/**
 * fetch() that retries, after 5 s, 10 s then 15 s, when GitHub has a transient failure: a network error or a 5xx
 * status (502/504 come as an HTML page, typically when a heavy GraphQL query times out). Returns { res, text }:
 * the body is read as text so that callers can report a non-JSON answer instead of crashing on JSON.parse.
 */
async function request(url, init, attempt = 0) {
  try {
    const res = await fetch(url, init);
    if (res.status < 500 || attempt === RETRIES) return { res, text: await res.text() };
    console.warn(`${res.status} on ${url}, retrying`);
  } catch (e) {
    if (attempt === RETRIES) throw e;
    console.warn(`${e.message} on ${url}, retrying`);
  }
  await new Promise((done) => setTimeout(done, 5000 * (attempt + 1)));
  return request(url, init, attempt + 1);
}

/**
 * GET a REST endpoint. `url` is relative to /repos/{REPO}/ unless it is absolute.
 * With { all: true }, follows the `Link: rel="next"` header and returns every page concatenated.
 * Responses are cached in CACHE_DIR when it is set.
 */
export async function api(url, { all = false } = {}) {
  if (!url.startsWith('http')) url = `https://api.github.com/repos/${REPO}/${url}`;
  const out = [];
  while (url) {
    let body, next = null;
    const cacheFile = CACHE && path.join(CACHE, `${crypto.createHash('md5').update(url).digest('hex')}.json`);
    if (cacheFile && fs.existsSync(cacheFile)) {
      ({ body, next } = JSON.parse(fs.readFileSync(cacheFile, 'utf8')));
    } else {
      calls++;
      const { res, text } = await request(url, { headers: { Accept: 'application/vnd.github+json', ...HEADERS } });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText} on ${url}: ${text.slice(0, 200)}`);
      body = JSON.parse(text);
      next = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get('link') || '')?.[1] || null;
      if (cacheFile) {
        fs.mkdirSync(CACHE, { recursive: true });
        fs.writeFileSync(cacheFile, JSON.stringify({ body, next }));
      }
    }
    if (!all) return body;
    out.push(...body);
    url = next;
  }
  return out;
}

/** Number of the last page of a paginated REST endpoint (relative to /repos/{REPO}/), from its Link header; 1 if one page. */
export async function lastPage(url) {
  calls++;
  const headers = { Accept: 'application/vnd.github+json', ...HEADERS };
  const { res } = await request(`https://api.github.com/repos/${REPO}/${url}`, { headers });
  return Number(/[?&]page=(\d+)>;\s*rel="last"/.exec(res.headers.get('link') || '')?.[1] || 1);
}

const REVIEW_STATES = { APPROVED: 'A', CHANGES_REQUESTED: 'C', COMMENTED: 'R', DISMISSED: 'D' };
const REVIEWS_QUERY = `query($owner: String!, $name: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(first: 100, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number additions deletions
        reviews(first: 50) { nodes { author { login __typename } state submittedAt comments { totalCount } } }
        timelineItems(itemTypes: [REVIEW_REQUESTED_EVENT, READY_FOR_REVIEW_EVENT], first: 50) {
          nodes {
            __typename
            ... on ReviewRequestedEvent { createdAt requestedReviewer { ... on User { login } } }
            ... on ReadyForReviewEvent { createdAt }
          }
        }
      }
    }
  }
}`;

/**
 * Every node of a paginated GraphQL connection of the repo, 100 per call: `query` takes $owner, $name and $cursor,
 * and `connection(repository)` picks the connection out of `data.repository`. Needs GITHUB_TOKEN: GraphQL has no
 * anonymous access.
 */
async function graphqlNodes(query, connection) {
  const [owner, name] = REPO.split('/');
  const nodes = [];
  let cursor = null;
  do {
    calls++;
    const { res, text } = await request('https://api.github.com/graphql', {
      method: 'POST',
      headers: { ...HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { owner, name, cursor } }),
    });
    if (!res.ok) throw new Error(`GraphQL: ${res.status} ${text.slice(0, 300)}`);
    const json = JSON.parse(text);
    if (json.errors) throw new Error(`GraphQL: ${JSON.stringify(json.errors).slice(0, 300)}`);
    const page = connection(json.data.repository);
    nodes.push(...page.nodes);
    cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (cursor);
  return nodes;
}

/**
 * Lines changed, reviews and review requests of every PR through GraphQL (100 PRs per call), which REST would
 * need several calls per PR for. Needs GITHUB_TOKEN.
 * Returns { number: { add, del, rv: [[login, state, unix, line comments]], rq: [[login, unix]], rdy?: unix } }.
 * Line comments are the inline comments submitted with a review; requests to a team are skipped (no person).
 * rdy = first time a PR opened as a draft was marked ready for review (absent when it never was a draft).
 */
export async function prReviews() {
  const out = {};
  for (const pr of await graphqlNodes(REVIEWS_QUERY, (repo) => repo.pullRequests)) {
    out[pr.number] = {
      add: pr.additions, del: pr.deletions,
      rv: pr.reviews.nodes.filter((r) => r.author && r.submittedAt).map((r) => [
        person(r.author.login, null, r.author.__typename === 'Bot'), REVIEW_STATES[r.state] || 'R', Date.parse(r.submittedAt) / 1000,
        r.comments.totalCount,
      ]),
      rq: pr.timelineItems.nodes.filter((e) => e.requestedReviewer?.login)
        .map((e) => [person(e.requestedReviewer.login), Date.parse(e.createdAt) / 1000]),
      ...readyAt(pr.timelineItems.nodes),
    };
  }
  return out;
}

const REOPENS_QUERY = `query($owner: String!, $name: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    issues(first: 100, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        timelineItems(itemTypes: [REOPENED_EVENT], first: 20) { nodes { ... on ReopenedEvent { actor { login __typename } } } }
      }
    }
  }
}`;

/**
 * { number: [login of whoever reopened it, once per reopening] } of the issues reopened at least once, through
 * GraphQL (100 issues per call). Needs GITHUB_TOKEN. Reopenings by a deleted account (no actor) are skipped.
 */
export async function issueReopens() {
  const out = {};
  for (const issue of await graphqlNodes(REOPENS_QUERY, (repo) => repo.issues)) {
    const actors = issue.timelineItems.nodes.map((e) => e.actor).filter(Boolean);
    if (actors.length) out[issue.number] = actors.map((a) => person(a.login, null, a.__typename === 'Bot'));
  }
  return out;
}

/** { rdy: unix } of the first "ready for review" event, or {} when the PR never left draft mode that way. */
function readyAt(events) {
  const ready = events.find((e) => e.__typename === 'ReadyForReviewEvent');
  return ready ? { rdy: Date.parse(ready.createdAt) / 1000 } : {};
}

/** Review state of an open PR from its latest non-comment review per reviewer. */
function reviewState(reviews) {
  const latest = {};
  for (const r of reviews) if (r.state !== 'COMMENTED' && r.user) latest[r.user.login] = r.state;
  const states = Object.values(latest);
  if (states.includes('CHANGES_REQUESTED')) return 'changes';
  if (states.includes('APPROVED')) return 'approved';
  return reviews.length ? 'commented' : 'none';
}

/** CI state of a commit from its check runs. */
function ciState(runs) {
  if (!runs.length) return 'none';
  if (runs.some((r) => ['failure', 'timed_out', 'cancelled', 'action_required'].includes(r.conclusion))) return 'failure';
  return runs.some((r) => r.status !== 'completed') ? 'pending' : 'success';
}

/**
 * Details of the open PRs (data.json `openPRs`): changed files always; review and CI state only with a
 * token (2 more calls per PR). Per-PR calls are made for open PRs only, to stay within the API budget.
 */
export async function openPRDetails(pulls) {
  const out = [];
  for (const p of pulls.filter((x) => x.state === 'open')) {
    const files = await api(`pulls/${p.number}/files?per_page=100`, { all: true });
    const review = TOKEN ? reviewState(await api(`pulls/${p.number}/reviews?per_page=100`, { all: true })) : null;
    const ci = TOKEN ? ciState((await api(`commits/${p.head.sha}/check-runs?per_page=100`)).check_runs || []) : null;
    out.push({
      n: p.number, title: p.title, a: fromApiUser(p.user), d: !!p.draft, c: p.created_at, u: p.updated_at,
      branch: p.head.ref, reviewers: (p.requested_reviewers || []).map(fromApiUser), review, ci,
      files: files.map((f) => ({ f: f.filename, s: f.status, add: f.additions, del: f.deletions })),
    });
  }
  return out;
}
