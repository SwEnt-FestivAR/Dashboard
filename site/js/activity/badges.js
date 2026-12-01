// Fun titles of the Activity tab. Each badge goes to the person (or pair) with the highest value, or the lowest
// for the "lowest wins" ones; a badge nobody qualifies for is hidden. The definitions live by theme in
// badge-commits.js, badge-code.js, badge-prs.js and badge-titles.js: [icon, title, rule, { login: value },
// format(value, login), lowest wins?]. A pair is written "loginA loginB".

import { P, nameOf } from '../core/store.js';
import { avatar } from '../core/ui.js';
import { commitBadges } from './badge-commits.js';
import { codeBadges } from './badge-code.js';
import { prBadges } from './badge-prs.js';
import { titleBadges } from './badge-titles.js';

/** [key, value] of the best value; null, bots, and 0 (unless the lowest wins) never win. Null when nobody qualifies. */
function winner(values, lowest) {
  const human = (key) => key.split(' ').every((l) => l && !P(l).bot);
  const rows = Object.entries(values).filter(([key, v]) => human(key) && v != null && Number.isFinite(v) && (lowest || v));
  if (!rows.length) return null;
  return rows.sort((a, b) => (lowest ? a[1] - b[1] : b[1] - a[1]))[0];
}

/** Won badges: [{ icon, title, rule, logins, value: text }]. `commits` are the human commits. */
export function badges(commits) {
  return [...commitBadges(commits), ...codeBadges(), ...prBadges(), ...titleBadges()].flatMap(([icon, title, rule, values, fmt, lowest]) => {
    const won = winner(values, lowest);
    return won ? [{ icon, title, rule, logins: won[0].split(' '), value: fmt(won[1], won[0]) }] : [];
  });
}

/** A link to a person's profile, with their avatar. */
const who = (login) => `<a class="badge-who" href="#person/${encodeURIComponent(login)}">${avatar(login, 'sm')} ${nameOf(login)}</a>`;

/** HTML of the badge cards. */
export const badgesHtml = (list) => list.map((b) => `<div class="badge">
  <div class="badge-icon">${b.icon}</div>
  <div><b>${b.title}</b><div class="muted small">${b.rule}</div>
    ${b.logins.map(who).join('')}<span class="pill info">${b.value}</span></div>
</div>`).join('');
