// Open PRs tab: KPIs and a kanban of open PRs. The last column holds the PRs approved during the current
// week (Friday 12:00 → Friday 12:00), merged ones included; older approvals go back to "Needs review".
// The review columns need review data, which only exists when the fetch had a token (D.hasToken).
// Above the kanban, a "who can review" card lists who is not a reviewer of a PR still in review, and a foldable
// card shows the lines each person reviewed, and got merged, this week.

import { $, DAY, addWeeks, countBy, esc, fmtWeekDay, plural, sumBy, ts, uniq, weekStart } from '../core/utils.js';
import { D, NOW, P, ago, nameOf } from '../core/store.js';
import { avatar, fillPeopleSelect, kpis, linesHtml, prLink } from '../core/ui.js';
import { approvalTimes, reviewersOf } from '../reviews/stats.js';
import { mergedLines, reviewedLines } from '../reviews/week-lines.js';

const STALE_DAYS = 3;

const html = `
  <div class="kpis" id="prKpis"></div>
  <div class="card review-card">
    <div class="card-head"><h3>👀 Who can review?</h3>
      <span class="muted small">free = not a reviewer of a PR waiting for review or with changes requested (drafts not counted)</span></div>
    <div class="review-load" id="prLoad"></div>
  </div>
  <details class="card week-lines" open>
    <summary class="card-head"><h3>Reviewed and merged this week</h3><span class="muted small" id="prWeekSince"></span></summary>
    <div class="review-load" id="prWeek"></div>
  </details>
  <div class="toolbar">
    <select id="prAuthor"><option value="">All authors</option></select>
    <select id="prReviewer"><option value="">All reviewers</option></select>
    <label class="check"><input type="checkbox" id="staleOnly"> Stale only (&gt; ${STALE_DAYS} days without activity)</label>
  </div>
  <div class="kanban" id="kanban"></div>`;

/** Columns for the open PRs that were not approved this week: [title, predicate]. */
const columns = () => (D.hasToken
  ? [
    ['Draft', (p) => p.d],
    ['Needs review', (p) => !p.d && p.review !== 'changes'],
    ['Changes requested', (p) => !p.d && p.review === 'changes'],
  ]
  : [['Draft', (p) => p.d], ['Ready for review', (p) => !p.d]]);

const isStale = (p) => NOW - ts(p.u) > STALE_DAYS * DAY;

/** PRs (open or merged) with a peer approval during the current week, latest approval first, with `approvedAt`. */
function approvedThisWeek() {
  const from = weekStart(NOW), to = addWeeks(from, 1);
  return D.prs
    .filter((p) => p.s === 'open' || p.m)
    .map((p) => ({ ...p, approvedAt: Math.max(0, ...approvalTimes(p).filter((t) => t >= from && t < to)) }))
    .filter((p) => p.approvedAt)
    .sort((a, b) => b.approvedAt - a.approvedAt);
}

/** A person as a big pill linking to their profile, with a line under the name (HTML). */
const tile = (login, hint) => `<a class="rl-person" href="#person/${encodeURIComponent(login)}">${avatar(login)}
  <span><b>${nameOf(login)}</b><span class="muted small">${hint}</span></span></a>`;

/** A titled group of tiles with their count; cls is a pill color (ok, warn, info). */
const group = (cls, title, tiles) => `<div class="rl-group ${cls}">
  <div class="rl-title">${title} <span class="pill ${cls}">${tiles.length}</span></div>
  <div class="rl-people">${tiles.join('') || '<span class="muted">nobody</span>'}</div></div>`;

/** Lines of the PRs each person reviewed, and of their own PRs merged, during the current week. */
function weekLines() {
  if (!D.hasToken) return '<p class="muted small">PR sizes and reviews need the review data of the deployed site.</p>';
  const from = weekStart(NOW), to = addWeeks(from, 1);
  const tiles = (rows) => rows.map((r) => tile(r.login, `${plural(r.n, 'PR')} · ${linesHtml(r.add, r.del)}`));
  return group('info', 'Reviewed this week', tiles(reviewedLines(from, to)))
    + group('ok', 'Merged this week', tiles(mergedLines(from, to)));
}

/**
 * People who can take a review: the team (everyone who opened a PR, bots excluded) split into those who are not
 * a reviewer (requested, or already reviewed) of any PR of the "Needs review" / "Changes requested" columns, and
 * the others, with how many of those PRs they review. Drafts and PRs approved this week (`approved`) don't count.
 */
function reviewLoad(approved) {
  const active = D.openPRs.filter((p) => !p.d && !approved.has(p.n));
  const pending = countBy(active.flatMap((p) => reviewersOf(p.n).map((r) => r.login)));
  const team = uniq(D.prs.map((p) => p.a)).filter((l) => l && !P(l).bot);
  const free = team.filter((l) => !pending[l]).sort().map((l) => tile(l, 'free to review'));
  const busy = Object.entries(pending).sort((a, b) => b[1] - a[1])
    .map(([login, n]) => tile(login, `reviewing ${plural(n, 'PR')}`));
  return group('ok', 'Free to review', free) + group('warn', 'Already reviewing', busy);
}

const column = (title, cards, sub = '') => `<div class="col">
  <div class="col-head"><span>${title}${sub ? `<br><span class="muted small">${sub}</span>` : ''}</span>
    <span class="pill">${cards.length}</span></div>
  ${cards.join('') || '<div class="empty small">Nothing here</div>'}</div>`;

function setup() {
  fillPeopleSelect('#prAuthor', uniq(D.openPRs.map((p) => p.a)).sort());
  const shown = [...D.openPRs, ...(D.hasToken ? approvedThisWeek() : [])];
  fillPeopleSelect('#prReviewer', uniq(shown.flatMap((p) => reviewersOf(p.n).map((r) => r.login))).sort());
  for (const sel of ['#prAuthor', '#prReviewer', '#staleOnly']) $(sel).addEventListener('input', () => render());
}

function render() {
  const all = D.openPRs;
  const approved = D.hasToken ? approvedThisWeek() : [];
  const avgAgeDays = all.length ? sumBy(all, (p) => NOW - ts(p.c)) / all.length / DAY : 0;
  $('#prKpis').innerHTML = kpis([
    ['Open PRs', all.length],
    ['Drafts', all.filter((p) => p.d).length],
    ['Ready for review', all.filter((p) => !p.d).length],
    [`Stale (> ${STALE_DAYS} days)`, all.filter(isStale).length],
    ...(D.hasToken ? [['Approved this week', approved.length]] : []),
    ['Average age', `${avgAgeDays.toFixed(1)} d`],
  ]);

  const author = $('#prAuthor').value, reviewer = $('#prReviewer').value, staleOnly = $('#staleOnly').checked;
  const keep = (p) => (!author || p.a === author)
    && (!reviewer || reviewersOf(p.n).some((r) => r.login === reviewer))
    && (!staleOnly || (p.s === 'open' && isStale(p)));
  const approvedNumbers = new Set(approved.map((p) => p.n));
  $('#prLoad').innerHTML = reviewLoad(approvedNumbers);
  $('#prWeekSince').textContent = `since ${fmtWeekDay(weekStart(NOW))}`;
  $('#prWeek').innerHTML = weekLines();
  const open = all.filter((p) => keep(p) && !approvedNumbers.has(p.n));
  const cols = columns().map(([title, inColumn]) =>
    column(title, open.filter(inColumn).sort((a, b) => ts(a.u) - ts(b.u)).map((p) => prCard(p)))); // least recently updated first
  if (D.hasToken) cols.push(column('Approved this week', approved.filter(keep).map(approvedCard), `since ${fmtWeekDay(weekStart(NOW))}`));
  $('#kanban').style.gridTemplateColumns = `repeat(${cols.length}, minmax(240px, 1fr))`;
  $('#kanban').innerHTML = cols.join('');
}

const CI_PILLS = {
  success: '<span class="pill ok">CI ✓</span>',
  failure: '<span class="pill bad">CI ✗</span>',
  pending: '<span class="pill warn">CI …</span>',
};

// How each review state is shown: [pill class, icon, words for the tooltip]
const REVIEW_STATES = {
  A: ['ok', '✓', 'approved'],
  C: ['bad', '✗', 'requested changes'],
  R: ['', '💬', 'commented'],
  requested: ['warn', '⏳', 'review requested, not done yet'],
};

/** Last row of every card: one pill per reviewer, with their avatar and the state of their review. */
function reviewersRow(n) {
  const reviewers = reviewersOf(n);
  const pills = reviewers.map(({ login, state }) => {
    const [cls, icon, words] = REVIEW_STATES[state];
    return `<span class="pill ${cls}" title="${nameOf(login)}: ${words}">${avatar(login, 'xs')}${icon}</span>`;
  }).join('');
  return `<div class="row reviewers">Reviewers: ${pills || '<span class="muted">none yet</span>'}</div>`;
}

/** Card of a PR approved this week: the full open-PR card, or a short card once merged (lines from GraphQL). */
function approvedCard(p) {
  const approval = `<div class="row">Approved ${ago(p.approvedAt)}</div>`;
  const openPR = D.openPRs.find((o) => o.n === p.n);
  if (openPR) return prCard(openPR, approval);
  return `<div class="pr">
    ${prLink(p)}
    <div class="row">${avatar(p.a, 'xs')} ${nameOf(p.a)} · <span class="pill ok">merged ${ago(ts(p.m))}</span></div>
    <div class="row">${linesHtml(p.add, p.del)}</div>
    ${approval}
    ${reviewersRow(p.n)}
  </div>`;
}

/** Pills of the screens a PR touches ("feature/Key"), each opening that screen's card in the Screens tab. */
function screenPills(p) {
  if (!p.screens?.length) return '';
  const pill = (id) => {
    const key = id.split('/')[1];
    return `<a class="pill" href="#screens/${encodeURIComponent(key)}">${esc(key)}</a>`;
  };
  return `<div class="row">${p.screens.map(pill).join('')}</div>`;
}

/** Card of an open PR; `extra` is HTML added just above the reviewers row (e.g. the approval date). */
function prCard(p, extra = '') {
  const stale = isStale(p);
  const add = sumBy(p.files, (f) => f.add), del = sumBy(p.files, (f) => f.del);
  const activity = stale ? `<span class="pill warn">⏰ idle ${ago(ts(p.u)).replace(' ago', '')}</span>` : `<span>updated ${ago(ts(p.u))}</span>`;
  return `<div class="pr ${stale ? 'stale' : ''}">
    ${prLink(p)}
    <div class="row">${avatar(p.a, 'xs')} ${nameOf(p.a)} · opened ${ago(ts(p.c))}</div>
    <div class="row">${activity} ${CI_PILLS[p.ci] || ''}
      <span>${linesHtml(add, del)} · ${p.files.length} files</span></div>
    ${screenPills(p)}
    ${extra}
    ${reviewersRow(p.n)}
  </div>`;
}

export default { id: 'prs', label: 'Open PRs', html, setup, render };
