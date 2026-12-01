// Activity tab: what each contributor does, one color per person (see color() in core/store.js), bots left out.
// Unlike the rest of the site, commits and lines are dated by when they were WRITTEN, not by when their PR was
// merged, so the charts show when people actually work. It holds fun badges, stacked daily areas (commits, PRs
// opened and closed, line comments, lines changed), a cumulative race, who wrote today's Kotlin code
// (git blame), and commit clocks (hours of the day, minutes of the hour, days of the week). Line comments and
// review badges need the review data.

import { $, css, fmtShortDate, seg, ts, uniq } from '../core/utils.js';
import { D, P, color } from '../core/store.js';
import { card, chart, chartBox, chartCard, chartOptions } from '../core/ui.js';
import { peerReviews } from '../reviews/stats.js';
import { dailyByPerson, runningTotals } from '../trends/series.js';
import { lineSeries } from '../trends/code-charts.js';
import { badges, badgesHtml } from '../activity/badges.js';
import { DIALS, clockShares, drawPersonClocks, drawTeamClock, personClocksHtml } from '../activity/clocks.js';

const state = {
  race: 'commits', // what the race chart adds up: 'commits' or 'lines'
};

// Clock sections, in page order: [key of DIALS, what is favorite, per what].
const CLOCKS = [['hour', 'hours', 'hour of the day'], ['minute', 'minutes', 'minute of the hour'], ['day', 'days', 'day of the week']];

const html = `
  <div class="card notice" id="actNotice" hidden>Line comments and review badges come from the review data, which needs a
    token: they only appear on the deployed site.</div>
  ${card('Badges', '<div class="badges" id="actBadges"></div>', 'commits at the time they were written, your local time')}
  <p class="muted small">Areas: one color per person, stacked, so the top of the pile is the whole team. Click a name in a
    legend to hide that person. Commits and lines are dated by when they were written.</p>
  ${chartCard('Commits per day', 'actCommits', 'by commit date', true)}
  ${chartCard('PRs opened per day', 'actOpened', 'by PR author', true)}
  ${chartCard('PRs closed per day', 'actClosed', 'merged or not, by PR author', true)}
  ${chartCard('Line comments per day', 'actComments', 'comments on a line of code, in reviews of other people’s PRs', true)}
  ${chartCard('Lines changed per day', 'actLines', 'lines added + lines deleted, every file, by commit date', true)}
  <div class="card">
    <div class="card-head"><h3>The race</h3>
      <div class="seg small" id="actRaceSeg"><button class="on" data-race="commits">Commits</button>
        <button data-race="lines">Lines changed</button></div></div>
    <p class="muted small explain">Running total since the first day: who is ahead, and who is catching up.</p>
    ${chartBox('actRace', true)}
  </div>
  ${chartCard('Who wrote the Kotlin code of today', 'actBlame', 'current lines of every Kotlin file of app/src, by git blame', true)}
  ${CLOCKS.map(([dial, name, of]) => `
    ${chartCard(`Favorite ${name}, everyone`, `actTeamClock-${dial}`, `share of each person’s commits per ${of}`, true)}
    ${card(`Favorite ${name}, per person`, `<div class="clocks" id="actClocks-${dial}"></div>`, `share of their commits per ${of}`)}`).join('')}`;

/** Draws a stacked area chart of dailyByPerson() rows (or a line chart, unstacked, if `lines`), one series per login. */
function peopleChart(id, rows, logins, lines = false) {
  chart(id, {
    type: 'line',
    data: {
      labels: rows.map(([day]) => fmtShortDate(day)),
      datasets: logins.map((l, i) => ({
        ...lineSeries(P(l).name, rows.map((r) => r[i + 1]), color(l)), pointRadius: 0, borderWidth: lines ? 2.5 : 1.5,
        ...(!lines && { backgroundColor: `${color(l)}99`, fill: 'stack' }),
      })),
    },
    options: chartOptions({ legend: true, stacked: !lines }),
  });
}

/** Doughnut of the current Kotlin lines per author, summed over the git blame of every file (D.hotspots). */
function drawBlame() {
  const lines = {};
  for (const f of D.hotspots) for (const { login, n } of f.authors) lines[login] = (lines[login] || 0) + n;
  const rows = Object.entries(lines).sort((a, b) => b[1] - a[1]);
  chart('actBlame', {
    type: 'doughnut',
    data: {
      labels: rows.map(([l]) => P(l).name),
      datasets: [{ data: rows.map(([, n]) => n), backgroundColor: rows.map(([l]) => color(l)), borderColor: css('--surface'), borderWidth: 2 }],
    },
    options: { maintainAspectRatio: false, cutout: '55%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } } } },
  });
}

function setup() {
  seg('#actRaceSeg', 'race', (race) => {
    state.race = race;
    render();
  });
}

function render() {
  const human = (l) => l && !P(l).bot;
  const commits = D.commits.filter((c) => human(c.a));
  const prs = D.prs.filter((p) => human(p.a));
  const logins = uniq([...commits.map((c) => c.a), ...prs.map((p) => p.a)]).sort();
  const start = Math.min(...commits.map((c) => c.t), ...prs.map((p) => ts(p.c)));
  const daily = (events) => dailyByPerson(events, logins, start);
  const draw = (id, events) => peopleChart(id, daily(events), logins);
  const lineEvents = commits.map((c) => [c.t, c.a, c.add + c.del]);

  $('#actNotice').hidden = D.hasToken;
  $('#actBadges').innerHTML = badgesHtml(badges(commits));
  draw('actCommits', commits.map((c) => [c.t, c.a, 1]));
  draw('actOpened', prs.map((p) => [ts(p.c), p.a, 1]));
  draw('actClosed', prs.filter((p) => p.cl).map((p) => [ts(p.cl), p.a, 1]));
  draw('actComments', D.prs.flatMap(peerReviews).map((r) => [r.t, r.login, r.lc]));
  draw('actLines', lineEvents);
  const raceEvents = state.race === 'lines' ? lineEvents : commits.map((c) => [c.t, c.a, 1]);
  peopleChart('actRace', runningTotals(daily(raceEvents)), logins, true);
  drawBlame();
  for (const [dial] of CLOCKS) {
    const shares = clockShares(commits, logins, DIALS[dial]);
    drawTeamClock(`actTeamClock-${dial}`, shares, DIALS[dial]);
    $(`#actClocks-${dial}`).innerHTML = personClocksHtml(logins, `actClock-${dial}`);
    drawPersonClocks(shares, `actClock-${dial}`, DIALS[dial]);
  }
}

export default { id: 'activity', label: 'Activity', html, setup, render };
