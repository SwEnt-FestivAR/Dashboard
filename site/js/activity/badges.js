// Fun titles of the Activity tab. Each badge goes to the person (or pair) with the highest value, or the lowest
// for the "lowest wins" ones; a badge nobody qualifies for is hidden. The definitions live by theme in
// badge-commits.js, badge-clock.js, badge-code.js, badge-prs.js, badge-titles.js and badge-firsts.js (the fixed ones):
// [icon, title, rule, { login: value }, format(value, login), lowest wins?]. A pair is written "loginA loginB".
// Badges are either live (a record anyone can still beat, so the winner may change at the next refresh) or fixed
// (a single past moment, such as the first commit or commit #500, which nobody can take away).
// A badge first shown less than NEW_DAYS ago (dates from badges.json, see scripts/badge-dates.mjs) wears a NEW sticker.

import { DAY } from '../core/utils.js';
import { NOW, P, nameOf } from '../core/store.js';
import { avatar } from '../core/ui.js';
import { clockBadges } from './badge-clock.js';
import { commitBadges } from './badge-commits.js';
import { firstBadges } from './badge-firsts.js';
import { codeBadges } from './badge-code.js';
import { prBadges } from './badge-prs.js';
import { titleBadges } from './badge-titles.js';

const NEW_DAYS = 3; // how long a badge stays marked as new after it first appeared

/** [key, value] of the best value; null, bots, and 0 (unless the lowest wins) never win. Null when nobody qualifies. */
function winner(values, lowest) {
  const human = (key) => key.split(' ').every((l) => l && !P(l).bot);
  const rows = Object.entries(values).filter(([key, v]) => human(key) && v != null && Number.isFinite(v) && (lowest || v));
  if (!rows.length) return null;
  return rows.sort((a, b) => (lowest ? a[1] - b[1] : b[1] - a[1]))[0];
}

/** A link to a person's profile, with their avatar. */
const who = (login) => `<a class="badge-who" href="#person/${encodeURIComponent(login)}">${avatar(login, 'sm')} ${nameOf(login)}</a>`;

/** Won badges among the definitions: [{ icon, title, rule, logins, value: text }]. */
const won = (definitions) => definitions.flatMap(([icon, title, rule, values, fmt, lowest]) => {
  const best = winner(values, lowest);
  return best ? [{ icon, title, rule, logins: best[0].split(' '), value: fmt(best[1], best[0]) }] : [];
});

/** Won badges, { live, fixed } (see the top of this file). `commits` are the human commits. */
export function badges(commits) {
  return {
    live: won([...commitBadges(commits), ...clockBadges(commits), ...codeBadges(), ...prBadges(), ...titleBadges()]),
    fixed: won(firstBadges()),
  };
}

/** HTML of the badge count of each of the logins, most badges first; a pair's badge counts for both. */
export function badgeTallyHtml({ live, fixed }, logins) {
  const count = (list, login) => list.filter((b) => b.logins.includes(login)).length;
  const rows = logins.map((l) => [l, count(live, l), count(fixed, l)]).sort((a, b) => b[1] + b[2] - a[1] - a[2] || b[1] - a[1]);
  return rows.map(([l, nLive, nFixed]) => `<div class="tally">
  ${who(l)}<b class="tally-n">${nLive + nFixed}</b>
  <div class="muted small">${nLive} live · ${nFixed} fixed</div>
</div>`).join('');
}

/**
 * HTML of the badge cards. `firstSeen` = { title: unix when the badge first appeared } (badges.json); a badge seen
 * for the first time less than NEW_DAYS before NOW gets a NEW sticker. Titles missing from it are never new.
 */
export const badgesHtml = (list, firstSeen) => list.map((b) => `<div class="badge">
  ${firstSeen[b.title] > NOW - NEW_DAYS * DAY ? '<span class="badge-new" title="New badge">NEW</span>' : ''}
  <div class="badge-icon">${b.icon}</div>
  <div><b>${b.title}</b><div class="muted small">${b.rule}</div>
    ${b.logins.map(who).join('')}<span class="pill info">${b.value}</span></div>
</div>`).join('');
