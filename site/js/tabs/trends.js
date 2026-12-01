// Trends tab: curves over the semester from history.json, the daily snapshots that the workflow keeps on
// the `data` branch (see scripts/snapshot.mjs), loaded the first time the tab is shown; plus team-wide daily
// curves and a commit heatmap derived from data.json (see trends/code-charts.js and trends/heatmap.js).

import { $, css, fmtDate, fmtShortDate, ts } from '../core/utils.js';
import { D, P } from '../core/store.js';
import { card, chart, chartCard, chartOptions, kpis } from '../core/ui.js';
import { STATUSES } from '../screens/units.js';
import { codeChartsHtml, lineSeries, renderCodeCharts } from '../trends/code-charts.js';
import { commitHeatmap } from '../trends/heatmap.js';

let history = null; // null = not loaded yet, [] = missing or empty

const html = `
  <div class="card notice" id="trendsNotice" hidden></div>
  <div class="kpis" id="trendsKpis"></div>
  ${chartCard('Open PRs and issues', 'flowChart', 'one point per day', true)}
  ${chartCard('Screens per status', 'screensChart', '', true)}
  ${codeChartsHtml}
  ${card('When the team commits', '<div class="matrix-box" id="trendsHeatmap"></div>',
    'commits per weekday and hour, at the time they were written (your local time)')}`;

async function load() {
  try {
    const res = await fetch('history.json', { cache: 'no-cache' });
    history = res.ok ? await res.json() : [];
  } catch {
    history = []; // no history published yet
  }
}

/** "+3" / "−2" / "±0" between the first and the last snapshot. */
const delta = (key, pick = (h) => h[key]) => {
  const n = pick(history.at(-1)) - pick(history[0]);
  if (n > 0) return `+${n}`;
  return n < 0 ? `−${-n}` : '±0';
};

async function render() {
  renderCodeCharts(); // from data.json: drawn even before any history exists
  $('#trendsHeatmap').innerHTML = commitHeatmap(D.commits.filter((c) => !P(c.a).bot));
  if (!history) await load();
  const notice = $('#trendsNotice');
  notice.hidden = history.length >= 2;
  notice.textContent = history.length
    ? `History started on ${fmtDate(ts(history[0].d))}: the curves fill in with one snapshot per daily run.`
    : 'No history yet: the deployed workflow saves one snapshot per day on the data branch.';
  if (!history.length) return;

  const since = `since ${fmtDate(ts(history[0].d))}`;
  const done = (h) => h.screens.finalized || 0;
  $('#trendsKpis').innerHTML = kpis([
    ['Open PRs', history.at(-1).prsOpen, `${delta('prsOpen')} ${since}`],
    ['Open issues', history.at(-1).issuesOpen, `${delta('issuesOpen')} ${since}`],
    ['Issues closed', history.at(-1).issuesClosed, `${delta('issuesClosed')} ${since}`],
    ['Screens finalized', done(history.at(-1)), `${delta(null, done)} ${since}`],
  ]);

  const labels = history.map((h) => fmtShortDate(ts(h.d)));
  const series = (key) => history.map((h) => h[key]);
  chart('flowChart', {
    type: 'line',
    data: {
      labels,
      datasets: [
        lineSeries('Open PRs', series('prsOpen'), css('--accent')),
        lineSeries('Draft PRs', series('prsDraft'), css('--accent'), true),
        lineSeries('Open issues', series('issuesOpen'), css('--warn')),
        lineSeries('Unassigned issues', series('issuesUnassigned'), css('--warn'), true),
      ],
    },
    options: chartOptions({ legend: true }),
  });
  chart('screensChart', {
    type: 'line',
    data: {
      labels,
      datasets: STATUSES.map((s) => ({
        ...lineSeries(s.label, history.map((h) => h.screens[s.id] || 0), css(s.css)), fill: true, pointRadius: 0,
      })),
    },
    options: chartOptions({ legend: true, stacked: true }),
  });
}

export default { id: 'trends', label: 'Trends', html, setup() {}, render };
