// Radar charts of the Activity tab, over a "dial": commit clocks (the 24 hours of the day, the 60 minutes of the
// hour, or the 7 days of the week, from the time each commit was written, viewer's local time; values are shares
// of each person's own commits, so people who commit a lot and people who commit little can be compared), and
// the profiles of activity/profiles.js, which bring their own dial.

import { css } from '../core/utils.js';
import { P, color, nameOf } from '../core/store.js';
import { LEGEND, avatar, chart } from '../core/ui.js';

const SHARE = '% of their commits';
const range = (n, label) => Array.from({ length: n }, (_, i) => label(i));

/**
 * The dials: labels around the clock, the slot of a commit date, every how many labels are shown on the big
 * (team) clock and on the small (per person) ones, and what a value means (for the tooltip).
 */
export const DIALS = {
  hour: { labels: range(24, (h) => `${h}h`), slot: (d) => d.getHours(), big: 1, small: 3, unit: SHARE },
  minute: { labels: range(60, (m) => `:${String(m).padStart(2, '0')}`), slot: (d) => d.getMinutes(), big: 5, small: 15, unit: SHARE },
  day: { labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], slot: (d) => (d.getDay() + 6) % 7, big: 1, small: 1, unit: SHARE },
};

/** { login: [share (%) of their commits in each slot of the dial] }. */
export function clockShares(commits, logins, dial) {
  const out = Object.fromEntries(logins.map((l) => [l, Array(dial.labels.length).fill(0)]));
  for (const c of commits) if (out[c.a]) out[c.a][dial.slot(new Date(c.t * 1000))]++;
  for (const counts of Object.values(out)) {
    const total = counts.reduce((a, b) => a + b, 0) || 1;
    counts.forEach((n, i) => (counts[i] = Math.round((n / total) * 1000) / 10));
  }
  return out;
}

/** Radar options: the dial labels around (one every `every`), a legend on the team clock, no tick numbers. */
const radarOptions = (legend, small, every, unit) => ({
  maintainAspectRatio: false,
  plugins: {
    legend: legend ? LEGEND : { display: false },
    tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.raw}${unit}` } },
  },
  scales: {
    r: {
      beginAtZero: true, ticks: { display: false }, angleLines: { color: css('--border') },
      pointLabels: { font: { size: small ? 9 : 11 }, callback: (label, i) => (i % every ? '' : label) },
    },
  },
});

/** A radar dataset of one person. */
const dataset = (login, values) => ({
  label: P(login).name, data: values, borderColor: color(login), backgroundColor: `${color(login)}33`,
  borderWidth: 2, pointRadius: 0, fill: true,
});

/** Everyone on one clock. */
export function drawTeamClock(id, shares, dial) {
  chart(id, {
    type: 'radar',
    data: { labels: dial.labels, datasets: Object.entries(shares).map(([login, values]) => dataset(login, values)) },
    options: radarOptions(true, false, dial.big, dial.unit),
  });
}

/** HTML of one small clock per person (canvas ids `${prefix}-<index>`). */
export const personClocksHtml = (logins, prefix) => logins.map((l, i) => `<div class="clock">
  <div class="clock-head">${avatar(l, 'sm')} ${nameOf(l)}</div>
  <div class="chart-box clock-box"><canvas id="${prefix}-${i}"></canvas></div></div>`).join('');

/** Draws the clocks of personClocksHtml(). */
export function drawPersonClocks(shares, prefix, dial) {
  Object.entries(shares).forEach(([login, values], i) => chart(`${prefix}-${i}`, {
    type: 'radar',
    data: { labels: dial.labels, datasets: [dataset(login, values)] },
    options: radarOptions(false, true, dial.small, dial.unit),
  }));
}
