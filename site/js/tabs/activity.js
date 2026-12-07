// Activity tab: what each contributor does, one color per person (see color() in core/store.js), bots left out.
// Unlike most of the site, commits and lines are dated by when they were WRITTEN, not by when their PR was merged,
// so the charts show when people actually work. It holds fun badges (a count per person, then fixed and live ones),
// profile radars, stacked daily areas (commits, PRs opened and closed, line comments, lines changed), scatters of
// every commit, a cumulative race with a replay, who wrote today's Kotlin code (git blame), commit clocks (hours of
// the day, minutes of the hour, days of the week) and a weekday × hour heatmap per person. Line comments, reviews
// and review badges need the review data. The charts are drawn by activity/charts.js and activity/clocks.js.

import { $, seg, ts, uniq } from '../core/utils.js';
import { D, P, nameOf } from '../core/store.js';
import { avatar, card, chartBox, chartCard } from '../core/ui.js';
import { peerReviews } from '../reviews/stats.js';
import { dailyByPerson, runningTotals } from '../trends/series.js';
import { commitHeatmap } from '../trends/heatmap.js';
import { badgeTallyHtml, badges, badgesHtml, flipBadges, newTitles } from '../activity/badges.js';
import { drawBlame, drawCommitScatter, drawCommitSizes, peopleChart, replayRace } from '../activity/charts.js';
import { DIALS, clockShares, drawPersonClocks, drawTeamClock, personClocksHtml } from '../activity/clocks.js';
import { PROFILE_DIAL, profiles } from '../activity/profiles.js';

const state = {
  race: 'commits', // what the race chart adds up: 'commits' or 'lines'
  raceChart: null, // the race as last drawn, for the replay button
  firstSeen: null, // { badge title: unix when it first appeared } from badges.json, loaded on the first render
};

/** badges.json, written by scripts/badge-dates.mjs on the deployed site; {} when it is missing (locally). */
async function loadFirstSeen() {
  try {
    const res = await fetch('badges.json', { cache: 'no-cache' });
    return res.ok ? await res.json() : {};
  } catch {
    return {}; // no badge dates published: no badge is marked as new
  }
}

// Clock sections, in page order: [key of DIALS, what is favorite, per what].
const CLOCKS = [['hour', 'hours', 'hour of the day'], ['minute', 'minutes', 'minute of the hour'], ['day', 'days', 'day of the week']];

const clockSections = CLOCKS.map(([dial, name, of]) => `
  ${chartCard(`Favorite ${name}, everyone`, `actTeamClock-${dial}`, `share of each person’s commits per ${of}`, true)}
  ${card(`Favorite ${name}, per person`, `<div class="clocks" id="actClocks-${dial}"></div>`, `share of their commits per ${of}`)}`).join('');

const html = `
  <div class="card notice" id="actNotice" hidden>Line comments, reviews and review badges come from the review data, which
    needs a token: they only appear on the deployed site.</div>
  ${card('Badges per person', '<div class="tallies" id="actTally"></div>', 'live + fixed badges; a pair’s badge counts for both')}
  ${card('Badges set in stone', '<div class="badges" id="actFixedBadges"></div>', 'single moments of the repo, nobody can take them away')}
  ${card('Badges still up for grabs', '<div class="badges" id="actBadges"></div>',
    'records anyone can still beat: the winner may change at the next refresh. Click a card for the ranking. Commits at the time they '
    + 'were written, your local time')}
  ${card('Profiles', '<div class="clocks" id="actProfiles"></div>',
    'commits, PRs merged, reviews given, line comments, issues solved and lines changed, each as a % of the team’s best; hover for details')}
  <p class="muted small">Areas: one color per person, stacked, so the top of the pile is the whole team. Click a name in a
    legend to hide that person. Commits and lines are dated by when they were written.</p>
  ${chartCard('Commits per day', 'actCommits', 'by commit date', true)}
  ${chartCard('PRs opened per day', 'actOpened', 'by PR author', true)}
  ${chartCard('PRs closed per day', 'actClosed', 'merged or not, by PR author', true)}
  ${chartCard('Line comments per day', 'actComments', 'comments on a line of code, in reviews of other people’s PRs', true)}
  ${chartCard('Lines changed per day', 'actLines', 'lines added + lines deleted, every file, by commit date', true)}
  ${chartCard('Every commit', 'actScatter', 'one dot per commit: when it was written, and its lines changed (log scale)', true)}
  ${chartCard('Lines vs files', 'actSizes', 'one dot per commit: files touched and lines changed (both log scale)', true)}
  <div class="card">
    <div class="card-head"><h3>The race</h3>
      <div class="toolbar"><button class="btn" id="actReplay">▶ Replay</button>
        <div class="seg small" id="actRaceSeg"><button class="on" data-race="commits">Commits</button>
          <button data-race="lines">Lines changed</button></div></div></div>
    <p class="muted small explain">Running total since the first day: who is ahead, and who is catching up. Replay it day by day.</p>
    ${chartBox('actRace', true)}
  </div>
  ${chartCard('Who wrote the Kotlin code of today', 'actBlame', 'current lines of every Kotlin file of app/src, by git blame', true)}
  ${clockSections}
  ${card('When each person commits', '<div class="heatmaps" id="actHeatmaps"></div>', 'commits per weekday and hour, your local time')}`;

/** HTML of one weekday × hour heatmap per person. */
const heatmapsHtml = (commits, logins) => logins.map((l) => `<div class="clock">
  <div class="clock-head">${avatar(l, 'sm')} ${nameOf(l)}</div>${commitHeatmap(commits.filter((c) => c.a === l), true)}</div>`).join('');

function setup() {
  seg('#actRaceSeg', 'race', (race) => {
    state.race = race;
    render();
  });
  $('#actReplay').addEventListener('click', () => replayRace(state.raceChart));
  flipBadges($('#actBadges'));
}

async function render() {
  state.firstSeen ??= await loadFirstSeen();
  const human = (l) => l && !P(l).bot;
  const commits = D.commits.filter((c) => human(c.a));
  const prs = D.prs.filter((p) => human(p.a));
  const logins = uniq([...commits.map((c) => c.a), ...prs.map((p) => p.a)]).sort();
  const start = Math.min(...commits.map((c) => c.t), ...prs.map((p) => ts(p.c)));
  const daily = (events) => dailyByPerson(events, logins, start);
  const draw = (id, events) => peopleChart(id, daily(events), logins);
  const lineEvents = commits.map((c) => [c.t, c.a, c.add + c.del]);

  $('#actNotice').hidden = D.hasToken;
  const won = badges(commits);
  $('#actTally').innerHTML = badgeTallyHtml(won, logins);
  const isNew = newTitles([...won.live, ...won.fixed], state.firstSeen);
  $('#actBadges').innerHTML = badgesHtml(won.live, isNew);
  $('#actFixedBadges').innerHTML = badgesHtml(won.fixed, isNew);
  $('#actProfiles').innerHTML = personClocksHtml(logins, 'actProfile');
  drawPersonClocks(profiles(commits, logins), 'actProfile', PROFILE_DIAL);
  draw('actCommits', commits.map((c) => [c.t, c.a, 1]));
  draw('actOpened', prs.map((p) => [ts(p.c), p.a, 1]));
  draw('actClosed', prs.filter((p) => p.cl).map((p) => [ts(p.cl), p.a, 1]));
  draw('actComments', D.prs.flatMap(peerReviews).map((r) => [r.t, r.login, r.lc]));
  draw('actLines', lineEvents);
  drawCommitScatter('actScatter', commits, logins);
  drawCommitSizes('actSizes', commits, logins);
  const raceEvents = state.race === 'lines' ? lineEvents : commits.map((c) => [c.t, c.a, 1]);
  state.raceChart = peopleChart('actRace', runningTotals(daily(raceEvents)), logins, true);
  drawBlame('actBlame');
  for (const [dial] of CLOCKS) {
    const shares = clockShares(commits, logins, DIALS[dial]);
    drawTeamClock(`actTeamClock-${dial}`, shares, DIALS[dial]);
    $(`#actClocks-${dial}`).innerHTML = personClocksHtml(logins, `actClock-${dial}`);
    drawPersonClocks(shares, `actClock-${dial}`, DIALS[dial]);
  }
  $('#actHeatmaps').innerHTML = heatmapsHtml(commits, logins);
}

export default { id: 'activity', label: 'Activity', html, setup, render };
