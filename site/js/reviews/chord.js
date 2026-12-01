// Chord diagram of the Reviews tab: who reviews whom, as hand-made SVG (no library). Each person is an arc of the
// circle, as long as the PRs they reviewed plus the PRs of theirs that others reviewed; a ribbon joins two
// people, as wide as the PRs they reviewed for each other, in the color of the one who reviewed more.
// Same counts as the who-reviews-whom table (reviewMatrix()), so self-reviews and bots are left out.

import { esc } from '../core/utils.js';
import { P, color } from '../core/store.js';
import { reviewMatrix } from './stats.js';

const R = 190; // radius of the ribbons' ends
const ARC = 14; // thickness of a person's arc
const GAP = 0.05; // radians between two people
const LABEL = R + ARC + 10; // radius of the names

/** [x, y] of an angle on a circle, 0 at the top, clockwise. */
const xy = (r, a) => [r * Math.sin(a), -r * Math.cos(a)].map((v) => +v.toFixed(1));
/** The same point as "x y", for path commands. */
const at = (r, a) => xy(r, a).join(' ');

/** SVG arc command along the circle of radius r, from wherever the path is to angle `to` (from angle `from`). */
const arcTo = (r, from, to, sweep = 1) => `A ${r} ${r} 0 ${Math.abs(to - from) > Math.PI ? 1 : 0} ${sweep} ${at(r, to)}`;

/** The chord diagram of the logins as an SVG string, or an empty message when fewer than two people review. */
export function chordSvg(logins) {
  const m = reviewMatrix();
  const n = (a, b) => m[a]?.[b] || 0;
  const both = (a, b) => n(a, b) + n(b, a);
  const people = logins.filter((a) => logins.some((b) => b !== a && both(a, b)));
  if (people.length < 2) return '<p class="empty">No reviews between two people yet.</p>';

  const all = people.reduce((s, a) => s + people.reduce((t, b) => t + (a === b ? 0 : both(a, b)), 0), 0);
  const scale = (2 * Math.PI - GAP * people.length) / all;
  const ends = {}; // ends[a][b] = [from, to]: where the ribbon between a and b ends on a's arc
  let angle = 0;
  const arcs = people.map((a) => {
    const from = angle;
    ends[a] = {};
    for (const b of people) {
      if (b === a || !both(a, b)) continue;
      ends[a][b] = [angle, angle + both(a, b) * scale];
      angle += both(a, b) * scale;
    }
    const arc = { a, from, to: angle };
    angle += GAP;
    return arc;
  });

  const ribbons = people.flatMap((a, i) => people.slice(i + 1).filter((b) => both(a, b)).map((b) => {
    const [a0, a1] = ends[a][b], [b0, b1] = ends[b][a];
    const d = `M ${at(R, a0)} ${arcTo(R, a0, a1)} Q 0 0 ${at(R, b0)} ${arcTo(R, b0, b1)} Q 0 0 ${at(R, a0)} Z`;
    const lead = n(a, b) >= n(b, a) ? a : b;
    const title = `${P(a).name} reviewed ${n(a, b)} PRs of ${P(b).name} · ${P(b).name} reviewed ${n(b, a)} PRs of ${P(a).name}`;
    return `<path class="rib" style="--c:${color(lead)}" d="${d}"><title>${esc(title)}</title></path>`;
  }));

  const outer = R + 2 + ARC, inner = R + 2;
  const arcPaths = arcs.map(({ a, from, to }) => {
    const d = `M ${at(outer, from)} ${arcTo(outer, from, to)} L ${at(inner, to)} ${arcTo(inner, to, from, 0)} Z`;
    const given = people.reduce((s, b) => s + n(a, b), 0), received = people.reduce((s, b) => s + n(b, a), 0);
    const mid = (from + to) / 2;
    const [x, y] = xy(LABEL, mid);
    const anchor = mid > Math.PI ? 'end' : 'start';
    return `<path class="arc" style="--c:${color(a)}" d="${d}"><title>${esc(`${P(a).name}: reviewed ${given} PRs of others, `
      + `had ${received} of their PRs reviewed`)}</title></path>
      <text x="${x}" y="${y}" text-anchor="${anchor}" dominant-baseline="middle">${esc(P(a).name)}</text>`;
  });

  const w = LABEL + 150, h = LABEL + 30;
  return `<svg class="chord" viewBox="${-w} ${-h} ${2 * w} ${2 * h}" role="img" aria-label="Who reviews whom">
    ${ribbons.join('')}${arcPaths.join('')}</svg>`;
}
