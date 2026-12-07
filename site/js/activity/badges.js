// Fun titles of the Activity tab. Each badge goes to the person (or pair) with the highest value, or the lowest
// for the "lowest wins" ones; a badge nobody qualifies for is hidden. The definitions live by theme in
// badge-commits.js, badge-clock.js, badge-code.js, badge-prs.js, badge-titles.js, badge-absurd.js and badge-firsts.js (the fixed ones):
// [icon, title, rule, { login: value }, format(value, login), lowest wins?]. A pair is written "loginA loginB".
// Badges are either live (a record anyone can still beat, so the winner may change at the next refresh) or fixed
// (a single past moment, such as the first commit or commit #500, which nobody can take away). A live badge card
// flips on click to show the ranking of everyone on its record, so people see how far they are from stealing it.
// The badges first shown less than a day ago, plus the NEW_BEFORE latest ones before them (dates from badges.json,
// see scripts/badge-dates.mjs), wear a NEW sticker.

import { DAY } from '../core/utils.js';
import { NOW, P, color, nameOf } from '../core/store.js';
import { avatar } from '../core/ui.js';
import { absurdBadges } from './badge-absurd.js';
import { clockBadges } from './badge-clock.js';
import { commitBadges } from './badge-commits.js';
import { firstBadges } from './badge-firsts.js';
import { codeBadges } from './badge-code.js';
import { prBadges } from './badge-prs.js';
import { titleBadges } from './badge-titles.js';

const NEW_BEFORE = 3; // badges still marked as new once older than a day: the latest ones before the last day's
const RANKING_ROWS = 10; // rows shown on the back of a live badge

/** [[key, value]] best first; null, bots, and 0 (unless the lowest wins) never rank. Empty when nobody qualifies. */
function ranking(values, lowest) {
  const human = (key) => key.split(' ').every((l) => l && !P(l).bot);
  const rows = Object.entries(values).filter(([key, v]) => human(key) && v != null && Number.isFinite(v) && (lowest || v));
  return rows.sort((a, b) => (lowest ? a[1] - b[1] : b[1] - a[1]));
}

/** A link to a person's profile, with their avatar. */
const who = (login) => `<a class="badge-who" href="#person/${encodeURIComponent(login)}">${avatar(login, 'sm')} ${nameOf(login)}</a>`;

/**
 * Won badges among the definitions: [{ icon, title, rule, logins, value: text }]. With `ranked`, each also gets
 * `ranking`: [{ logins, value: text, share: 0..1 of the winner's record }], best first, for the back of the card.
 */
const won = (definitions, ranked) => definitions.flatMap(([icon, title, rule, values, fmt, lowest]) => {
  const rows = ranking(values, lowest);
  if (!rows.length) return [];
  const [key, best] = rows[0];
  const badge = { icon, title, rule, logins: key.split(' '), value: fmt(best, key) };
  if (ranked) {
    const share = (v) => (lowest ? (v ? best / v : 1) : v / best);
    badge.ranking = rows.map(([k, v]) => ({ logins: k.split(' '), value: fmt(v, k), share: Math.max(0, Math.min(1, share(v))) }));
  }
  return [badge];
});

/** Won badges, { live, fixed } (see the top of this file). `commits` are the human commits. */
export function badges(commits) {
  return {
    live: won([...commitBadges(commits), ...clockBadges(commits), ...codeBadges(), ...prBadges(), ...titleBadges(),
      ...absurdBadges(commits)], true),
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
 * Titles of the badges to mark as new among `list`: the ones first seen less than a day before NOW, plus the
 * NEW_BEFORE latest ones before them. `firstSeen` = { title: unix when the badge first appeared } (badges.json);
 * titles missing from it, or dated 0 (there before tracking started), are never new.
 */
export function newTitles(list, firstSeen) {
  const dated = list.map((b) => [b.title, firstSeen[b.title]]).filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1]);
  const lastDay = dated.filter(([, t]) => t > NOW - DAY).length;
  return new Set(dated.slice(0, lastDay + NEW_BEFORE).map(([title]) => title));
}

/** HTML of the back of a live badge: everyone's value, best first, with a bar as a share of the record. */
function rankingHtml(b) {
  const rows = b.ranking.slice(0, RANKING_ROWS).map((r, i) => `<li>
  <span class="rank-n">${i + 1}</span><span class="rank-who">${r.logins.map((l) => `${avatar(l, 'sm')} ${nameOf(l)}`).join(' + ')}</span>
  <span class="rank-v">${r.value}</span>
  <span class="rank-bar"><i style="width:${(r.share * 100).toFixed(1)}%;--c:${color(r.logins[0])}"></i></span>
</li>`).join('');
  const more = b.ranking.length - RANKING_ROWS;
  return `<b>${b.icon} ${b.title}</b><ol class="ranking">${rows}</ol>${more > 0 ? `<div class="muted small">+${more} more</div>` : ''}`;
}

/** HTML of the front of a badge card. */
const frontHtml = (b) => `<div class="badge-icon">${b.icon}</div>
  <div><b>${b.title}</b><div class="muted small">${b.rule}</div>
    ${b.logins.map(who).join('')}<span class="pill info">${b.value}</span></div>`;

/**
 * HTML of the badge cards; the titles in `isNew` (see newTitles) get a NEW sticker. A badge with a `ranking`
 * (the live ones) is a card that flips on click (see flipBadges) to show it.
 */
export const badgesHtml = (list, isNew) => list.map((b) => {
  const sticker = isNew.has(b.title) ? '<span class="badge-new" title="New badge">NEW</span>' : '';
  if (!b.ranking) return `<div class="badge">${sticker}<div class="badge-face">${frontHtml(b)}</div></div>`;
  return `<div class="badge flip" tabindex="0" role="button" aria-label="${b.title}: show the ranking">${sticker}
  <div class="badge-face">${frontHtml(b)}</div>
  <div class="badge-face badge-back">${rankingHtml(b)}</div>
</div>`;
}).join('');

/** Makes the flippable badge cards inside `box` turn on click, Enter or Space (links on them still open). */
export function flipBadges(box) {
  const flip = (e) => {
    const badge = e.target.closest('.badge.flip');
    if (!badge || e.target.closest('a')) return;
    if (e.type === 'keydown') {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
    }
    badge.classList.toggle('flipped');
  };
  box.addEventListener('click', flip);
  box.addEventListener('keydown', flip);
}
