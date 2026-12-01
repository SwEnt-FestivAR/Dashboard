// Commit clocks of the Activity tab: radar charts over the 24 hours of the day, from the time each commit was
// written (viewer's local time). Values are shares of each person's own commits, so people who commit a lot
// and people who commit little can be compared.

import { css } from '../core/utils.js';
import { P, color, nameOf } from '../core/store.js';
import { avatar, chart } from '../core/ui.js';

const HOURS = Array.from({ length: 24 }, (_, h) => `${h}h`);

/** { login: [share (%) of their commits written in hour 0, 1, … 23] }. */
export function hourShares(commits, logins) {
  const out = Object.fromEntries(logins.map((l) => [l, Array(24).fill(0)]));
  for (const c of commits) if (out[c.a]) out[c.a][new Date(c.t * 1000).getHours()]++;
  for (const counts of Object.values(out)) {
    const total = counts.reduce((a, b) => a + b, 0) || 1;
    counts.forEach((n, h) => (counts[h] = Math.round((n / total) * 1000) / 10));
  }
  return out;
}

/** Radar options: hour labels around (every 3 hours when `small`), no tick numbers, theme colors. */
const radarOptions = (legend, small) => ({
  maintainAspectRatio: false,
  plugins: {
    legend: legend ? { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } } : { display: false },
    tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.raw}% of their commits` } },
  },
  scales: {
    r: {
      beginAtZero: true, ticks: { display: false }, angleLines: { color: css('--border') },
      pointLabels: { font: { size: small ? 9 : 11 }, callback: (label, i) => (small && i % 3 ? '' : label) },
    },
  },
});

/** A radar dataset of one person. */
const dataset = (login, values) => ({
  label: P(login).name, data: values, borderColor: color(login), backgroundColor: `${color(login)}33`,
  borderWidth: 2, pointRadius: 0, fill: true,
});

/** Everyone on one clock. */
export function drawTeamClock(id, shares) {
  chart(id, {
    type: 'radar',
    data: { labels: HOURS, datasets: Object.entries(shares).map(([login, values]) => dataset(login, values)) },
    options: radarOptions(true, false),
  });
}

/** HTML of one small clock per person (canvas ids `${prefix}-<index>`). */
export const personClocksHtml = (logins, prefix) => logins.map((l, i) => `<div class="clock">
  <div class="clock-head">${avatar(l, 'sm')} ${nameOf(l)}</div>
  <div class="chart-box clock-box"><canvas id="${prefix}-${i}"></canvas></div></div>`).join('');

/** Draws the clocks of personClocksHtml(). */
export function drawPersonClocks(shares, prefix) {
  Object.entries(shares).forEach(([login, values], i) => chart(`${prefix}-${i}`, {
    type: 'radar', data: { labels: HOURS, datasets: [dataset(login, values)] }, options: radarOptions(false, true),
  }));
}

