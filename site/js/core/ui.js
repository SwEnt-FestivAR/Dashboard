// Reusable HTML pieces and chart helpers shared by several tabs.
// Each function returns an HTML string (or draws a chart); callers insert it with innerHTML.

import { $, css, esc, fmtNum, ts } from './utils.js';
import { P, ago, color, nameOf, repoUrl } from './store.js';

/** Round avatar. `hint` is prepended to the tooltip, e.g. "12 commits · ". Sizes: '' (34px), 'sm', 'xs'. */
export function avatar(login, size = '', hint = '') {
  const p = P(login);
  return `<img class="avatar ${size}" src="${esc(p.avatar)}" alt="" title="${esc(hint)}${esc(p.name)} (@${esc(login)})" loading="lazy">`;
}

/** Overlapping avatars of several logins. */
export const avatars = (logins, size = 'xs') => `<span class="avatars">${logins.map((l) => avatar(l, size)).join('')}</span>`;

/** Link opening in a new tab. `label` must already be safe HTML. */
export const extLink = (href, label, cls = '') => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;

/** Row of KPI tiles. items: [[label, value, subtitle?]]; value may contain HTML. */
export function kpis(items) {
  return items.map(([label, value, sub]) =>
    `<div class="kpi"><div class="l">${label}</div><div class="v">${value}</div>${sub ? `<div class="muted small">${sub}</div>` : ''}</div>`).join('');
}

/** A card with a title, an optional grey subtitle (HTML) and a body (HTML), for the tabs' static markup. */
export const card = (title, body, sub = '') => `<div class="card">
  <div class="card-head"><h3>${title}</h3>${sub ? `<span class="muted small">${sub}</span>` : ''}</div>
  ${body}
</div>`;

/** A card holding an empty <ul id> that the tab fills in render(). */
export const listCard = (title, listId, sub = '') => card(title, `<ul class="issue-list" id="${listId}"></ul>`, sub);

/** An empty <canvas id> for chart(), in a .chart-box that gives it its height; `tall` gives it more. */
export const chartBox = (canvasId, tall = false) => `<div class="chart-box${tall ? ' tall' : ''}"><canvas id="${canvasId}"></canvas></div>`;

/** A card holding a chartBox(). */
export const chartCard = (title, canvasId, sub = '', tall = false) => card(title, chartBox(canvasId, tall), sub);

/** <li> items of a list built with `row`, or a single "empty" item with the `empty` text. */
export const listItems = (items, row, empty) => items.map(row).join('') || `<li class="empty">${empty}</li>`;

/** "+120 −45" in green and red. */
export const linesHtml = (add, del) => `<span class="plus">+${fmtNum(add)}</span> <span class="minus">−${fmtNum(del)}</span>`;

/** Link to a PR showing "#12 Title", for cards. */
export const prLink = (p) => extLink(repoUrl(`/pull/${p.n}`), `<span class="muted">#${p.n}</span> ${esc(p.title)}`, 't');

/** One <li> of an .issue-list for a PR: number, title link, then `extra` HTML (avatar, status…). */
export const prRow = (p, extra = '') => `<li><span class="num">#${p.n}</span>${extLink(repoUrl(`/pull/${p.n}`), esc(p.title), 'title')}${extra}</li>`;

/** One <li> of an .issue-list: number, title, labels, assignees, age. */
export function issueRow(i) {
  const labels = i.labels.map((l) => `<span class="label" style="color:#${esc(l.color)};border-color:#${esc(l.color)}">${esc(l.name)}</span>`).join('');
  const when = i.s === 'closed' ? `closed ${ago(ts(i.cl))}` : `opened ${ago(ts(i.c))}`;
  return `<li><span class="num">#${i.n}</span>${extLink(repoUrl(`/issues/${i.n}`), esc(i.title), 'title')}
    ${labels}${avatars(i.as, 'sm')}<span class="muted small">${when}</span></li>`;
}

/** Appends <option>s for logins to a <select> that already has its "All …" option. */
export function fillPeopleSelect(sel, logins) {
  $(sel).insertAdjacentHTML('beforeend', logins.map((l) => `<option value="${esc(l)}">${nameOf(l)}</option>`).join(''));
}

const charts = {};

/**
 * Creates or recreates a Chart.js chart on <canvas id>. Always use this instead of `new Chart`: it destroys
 * the previous chart on that canvas and applies the current theme's grid and text colors. Returns the chart, for
 * the rare caller that animates it.
 */
export function chart(id, config) {
  charts[id]?.destroy();
  Chart.defaults.color = css('--muted');
  for (const axis of Object.values(config.options?.scales || {})) {
    axis.grid = { color: css('--border'), ...axis.grid };
    axis.border = { display: false };
  }
  charts[id] = new Chart(document.getElementById(id), config);
  return charts[id];
}

/** Removes the chart on a canvas (e.g. when there is nothing to show). */
export function clearChart(id) {
  charts[id]?.destroy();
  delete charts[id];
}

/** Legend of every chart that has one: at the bottom, small round markers. */
export const LEGEND = { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } };

/**
 * Shared options of the vertical charts: fill the .chart-box height, one tooltip for all series of a column,
 * legend at the bottom (or hidden), y axis from 0 with integer ticks (unless `integers` is false), no
 * vertical grid lines. `stacked` stacks the series; `tooltip` adds Chart.js tooltip options.
 */
export function chartOptions({ legend = false, stacked = false, integers = true, tooltip = {} } = {}) {
  return {
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: legend ? LEGEND : { display: false },
      tooltip,
    },
    scales: {
      x: { stacked, grid: { display: false } },
      y: { stacked, beginAtZero: true, ...(integers && { ticks: { precision: 0 } }) },
    },
  };
}

/** Horizontal bar chart with one bar per person, colored with their color. rows: [[login, value]]. */
export function peopleBarChart(id, rows) {
  chart(id, {
    type: 'bar',
    data: {
      labels: rows.map(([l]) => P(l).name),
      datasets: [{ data: rows.map(([, v]) => v), backgroundColor: rows.map(([l]) => color(l)), borderRadius: 6, maxBarThickness: 32 }],
    },
    options: {
      indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false } },
      scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false } } },
    },
  });
}
