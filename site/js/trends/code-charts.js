// Daily charts of the Trends tab (code and PRs), from data.json rather than history.json, so they cover the whole semester
// even before any snapshot exists. Every point is a day; commits are dated by when they reached the default
// branch (their PR merge), PRs by when they were opened, merged or closed.

import { css, fmtShortDate, ts } from '../core/utils.js';
import { D } from '../core/store.js';
import { chart, chartCard, chartOptions } from '../core/ui.js';
import { dailySums, runningTotals } from './series.js';

export const codeChartsHtml = `
  ${chartCard('Lines added and deleted per day', 'linesChart', 'whole team, every file of the default branch', true)}
  ${chartCard('Size of the code', 'codeSizeChart', 'lines added minus lines deleted since the first commit, every file', true)}
  ${chartCard('Kotlin files', 'ktFilesChart', 'files of app/src: production code and tests', true)}
  ${chartCard('Average size of a Kotlin file', 'ktSizeChart', 'lines per file: growing files, or split into smaller ones?', true)}
  ${chartCard('Commits per day', 'teamCommitsChart', 'whole team, dated by when they reached the default branch', true)}
  ${chartCard('PRs opened and merged per day', 'teamPRsChart', 'whole team', true)}
  ${chartCard('PRs open at the same time', 'openPRsChart', 'drafts included, at the end of each day', true)}`;

/** A Chart.js line dataset in the look of the Trends tab. */
export const lineSeries = (label, values, color, dashed = false) => ({
  label, data: values, borderColor: color, backgroundColor: color, borderDash: dashed ? [5, 4] : [], tension: 0.3, pointRadius: 2,
});

/** Draws a line chart of days: [[day, ...values]], with one dataset per [label, value index, color]; `fill` = area. */
function dayChart(id, days, series, fill = false) {
  chart(id, {
    type: 'line',
    data: {
      labels: days.map(([day]) => fmtShortDate(day)),
      datasets: series.map(([label, i, color]) => ({ ...lineSeries(label, days.map((d) => d[i]), color), pointRadius: 0, fill,
        ...(fill && { backgroundColor: `${color}55` }) })),
    },
    options: chartOptions({ legend: true }),
  });
}

/** Draws the code charts. */
export function renderCodeCharts() {
  const lines = dailySums(D.commits.map((c) => [c.landed ?? c.t, c.add, c.del]));
  dayChart('linesChart', lines, [['Added', 1, css('--ok')], ['Deleted', 2, css('--bad')]]);
  const size = runningTotals(lines).map(([day, add, del]) => [day, add - del]);
  dayChart('codeSizeChart', size, [['Lines', 1, css('--accent')]]);
  const kotlin = runningTotals(dailySums(D.kt));
  const files = kotlin.map(([day, main, test]) => [day, main, test, main + test]);
  dayChart('ktFilesChart', files, [['Production', 1, css('--accent')], ['Tests', 2, css('--ok')], ['Total', 3, css('--muted')]]);
  const perFile = (lines, count) => (count ? Math.round(lines / count) : null);
  const sizes = kotlin.map(([day, main, test, mainLines, testLines]) => [day, perFile(mainLines, main), perFile(testLines, test)]);
  dayChart('ktSizeChart', sizes, [['Production', 1, css('--accent')], ['Tests', 2, css('--ok')]]);
  dayChart('teamCommitsChart', dailySums(D.commits.map((c) => [c.landed ?? c.t, 1])), [['Commits', 1, css('--accent')]]);
  const prEvents = [
    ...D.prs.map((p) => [ts(p.c), 1, 0]),
    ...D.prs.filter((p) => p.m).map((p) => [ts(p.m), 0, 1]),
  ];
  dayChart('teamPRsChart', dailySums(prEvents), [['Opened', 1, css('--info')], ['Merged', 2, css('--ok')]]);
  const openClose = [...D.prs.map((p) => [ts(p.c), 1]), ...D.prs.filter((p) => p.cl).map((p) => [ts(p.cl), -1])];
  dayChart('openPRsChart', runningTotals(dailySums(openClose)), [['Open PRs', 1, css('--accent')]], true);
}
