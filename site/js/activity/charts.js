// Chart.js charts of the Activity tab, one color per person (color() in core/store.js): stacked daily areas and
// the race (with its day-by-day replay), the git blame doughnut, and the scatters of every commit (over time, and
// lines changed vs files touched).

import { css, fmtNum, fmtShortDate, fmtWeekDay, plural } from '../core/utils.js';
import { D, NOW, P, color } from '../core/store.js';
import { LEGEND, chart, chartOptions } from '../core/ui.js';
import { lineSeries } from '../trends/code-charts.js';

const REPLAY_MS = 60; // per day of the race replay
let replayTimer = null; // setInterval of the running replay, if any

/**
 * Draws dailyByPerson() rows, one series per login: stacked translucent areas, or plain unstacked lines if
 * `lines` (the race). Returns the chart.
 */
export function peopleChart(id, rows, logins, lines = false) {
  if (lines) clearInterval(replayTimer); // a redrawn race stops its replay
  return chart(id, {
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

/**
 * Replays a race drawn by peopleChart() day by day: every REPLAY_MS, one more day of every line appears, on axes
 * fixed to the final ones so the lines grow instead of the scale moving.
 */
export function replayRace(raceChart) {
  clearInterval(replayTimer);
  const full = raceChart.data.datasets.map((d) => d.data);
  raceChart.options.scales.y.max = raceChart.scales.y.max;
  let day = 0;
  replayTimer = setInterval(() => {
    day++;
    raceChart.data.datasets.forEach((d, i) => (d.data = full[i].slice(0, day)));
    raceChart.update('none');
    if (day >= full[0].length) clearInterval(replayTimer);
  }, REPLAY_MS);
}

/** Doughnut of the current Kotlin lines per author, summed over the git blame of every file (D.hotspots). */
export function drawBlame(id) {
  const lines = {};
  for (const f of D.hotspots) for (const { login, n } of f.authors) lines[login] = (lines[login] || 0) + n;
  const rows = Object.entries(lines).sort((a, b) => b[1] - a[1]);
  chart(id, {
    type: 'doughnut',
    data: {
      labels: rows.map(([l]) => P(l).name),
      datasets: [{
        data: rows.map(([, n]) => n), backgroundColor: rows.map(([l]) => color(l)), borderColor: css('--surface'), borderWidth: 2,
      }],
    },
    options: { maintainAspectRatio: false, cutout: '55%', plugins: { legend: LEGEND } },
  });
}

/**
 * Scatter of the commits, one dot each, one color per author: x from `point.x(c)`, on the `x` axis options, and
 * y = lines changed (added + deleted, log scale, at least 1 so empty commits still show). `tip(c)` ends the tooltip.
 */
function commitScatter(id, commits, logins, { x, axis, tip }) {
  const lines = (c) => Math.max(1, c.add + c.del);
  chart(id, {
    type: 'scatter',
    data: {
      datasets: logins.map((l) => ({
        label: P(l).name, backgroundColor: `${color(l)}aa`, borderColor: color(l), pointRadius: 2.5, pointHoverRadius: 5,
        data: commits.filter((c) => c.a === l).map((c) => ({ x: x(c), y: lines(c), c })),
      })),
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: LEGEND,
        tooltip: { callbacks: { label: (p) => `${p.dataset.label}: ${fmtNum(p.raw.y)} lines, ${tip(p.raw.c)}` } },
      },
      scales: { x: { grid: { display: false }, ...axis }, y: { type: 'logarithmic', title: { display: true, text: 'lines changed' } } },
    },
  });
}

/** Every commit by when it was written (from the first commit to NOW) and its lines changed. */
export function drawCommitScatter(id, commits, logins) {
  commitScatter(id, commits, logins, {
    x: (c) => c.t,
    axis: { type: 'linear', min: Math.min(...commits.map((c) => c.t)), max: NOW, ticks: { maxTicksLimit: 10, callback: fmtShortDate } },
    tip: (c) => fmtWeekDay(c.t),
  });
}

/** Every commit by the files it touched (log scale, at least 1) and its lines changed: wide or deep commits. */
export function drawCommitSizes(id, commits, logins) {
  commitScatter(id, commits, logins, {
    x: (c) => Math.max(1, c.files),
    axis: { type: 'logarithmic', title: { display: true, text: 'files touched' } },
    tip: (c) => plural(c.files, 'file'),
  });
}
