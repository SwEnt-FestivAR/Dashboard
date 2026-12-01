// Commit heatmap: commits per weekday and hour, at the time they were written (viewer's local time), so a rhythm
// shows, e.g. the rush before the Friday 12:00 deadline. Trends draws it for the whole team, Activity per person.

import { plural } from '../core/utils.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * HTML table of the commits: one row per weekday (Monday first), one cell per hour, shaded by its share of the
 * busiest cell. `small` = the compact version, hours labeled every 6 instead of every 3.
 */
export function commitHeatmap(commits, small = false) {
  const grid = DAYS.map(() => Array(24).fill(0));
  for (const c of commits) {
    const d = new Date(c.t * 1000);
    grid[(d.getDay() + 6) % 7][d.getHours()]++;
  }
  const max = Math.max(1, ...grid.flat());
  const head = Array.from({ length: 24 }, (_, h) => `<th>${h % (small ? 6 : 3) ? '' : h}</th>`).join('');
  const rows = grid.map((counts, i) => `<tr><th>${DAYS[i]}</th>${counts.map((n, h) =>
    `<td style="--k:${(n / max).toFixed(2)}" title="${DAYS[i]} ${h}:00–${h + 1}:00: ${plural(n, 'commit')}"></td>`).join('')}</tr>`);
  return `<table class="heatmap${small ? ' small' : ''}"><thead><tr><th></th>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}
