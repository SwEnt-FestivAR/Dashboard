// Wrapped tab, the slides of a person's story, in order: HTML only, from the facts of ./rhythm.js and ./work.js.
// A slide with nothing to say (no PR, no review data…) is left out. Numbers marked data-count count up when their
// slide shows (see ./player.js), and data-slide-sound picks the sound a slide plays instead of its note. Every value from GitHub (titles, names, paths) goes through esc() or nameOf().

import { esc, fmtDate, fmtNum, fmtPreciseDuration, fmtShortDate, plural, ts } from '../core/utils.js';
import { P, nameOf } from '../core/store.js';
import { avatar } from '../core/ui.js';

const MAX_BADGE_ICONS = 30;

/** A big number that counts up from 0 when its slide shows; `before` / `after` are text around it. */
const big = (n, before = '', after = '') => `<div class="wr-big wr-pop">${before}<span data-count="${n}">${fmtNum(n)}</span>${after}</div>`;
/** A line of text that pops in after the ones before it. */
const line = (htmlText, cls = '') => `<p class="wr-pop ${cls}">${htmlText}</p>`;
const kicker = (text) => `<div class="wr-kicker wr-pop">${text}</div>`;
const pct = (share) => `${Math.round(share * 100)}%`;
const ordinal = (n) => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
const hours = (h) => (h < 48 ? `${Math.round(h)} hours` : `${(h / 24).toFixed(1)} days`);
const fileName = (path) => esc(path.split('/').pop().replace(/\.kt$/, ''));
/** "a" or "an" before a word. */
const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
const prTitle = (p) => `<b>#${p.n}</b> ${esc(p.title)}`;

function intro(login, r) {
  return `${kicker('FestivAR Wrapped')}<div class="wr-pop">${avatar(login, 'xl')}</div>
    <h2 class="wr-pop">Hey ${esc(P(login).name.split(' ')[0])}!</h2>
    ${line(`${plural(r.weeks.length, 'week')} of FestivAR are behind us. Let’s look back at yours.`)}`;
}

const dayOne = (r) => `${kicker('📅 Where it all started')}${big(r.dayOfProject, 'Day ')}
  ${line(`Your first commit landed on <b>${fmtDate(r.first)}</b>.`)}
  ${line(`You were the <b>${ordinal(r.joinedAs)}</b> of ${r.people} people to commit.`, 'muted')}`;

const commits = (r) => `${kicker('💾 You wrote')}${big(r.count)}${line('commits')}
  ${line(`<b>#${r.rank}</b> of the team · <b>${pct(r.share)}</b> of all commits`)}
  ${line(`That’s one commit every <b>${hours(r.every)}</b> since your first one.`, 'muted')}`;

function season(r) {
  const max = Math.max(1, ...r.weeks.map((w) => w.n));
  const bars = r.weeks.map((w) => `<i class="${w === r.peak ? 'peak' : ''}" style="height:${Math.max(3, (w.n / max) * 100)}%"
    title="Week of ${fmtShortDate(w.week)}: ${plural(w.n, 'commit')}"></i>`).join('');
  return `${kicker('📈 Your season, week by week')}<div class="wr-bars wr-pop">${bars}</div>
    ${line(`Your biggest week started on <b>${fmtShortDate(r.peak.week)}</b>: <b>${plural(r.peak.n, 'commit')}</b>.`)}
    ${line(`You committed in ${r.activeWeeks} of the ${r.weeks.length} weeks.`, 'muted')}`;
}

const lines = (r) => `${kicker('✍️ Lines you added')}${big(r.add, '+')}
  ${line(`About <b>${fmtNum(r.pages)} pages</b> of a novel. Printed, a scroll <b>${fmtNum(r.meters)} m</b> long.`)}
  ${line(`And you deleted <b>${fmtNum(r.del)}</b>: ${r.del > r.add / 3 ? 'Marie Kondo would be proud.' : 'you build more than you break.'}`,
    'muted')}`;

const clock = (r) => `${kicker('⏰ Your coding clock')}<div class="wr-emoji wr-pop">${r.personaIcon}</div>
  <h2 class="wr-pop">You’re ${article(r.persona)} ${r.persona.toLowerCase()}</h2>
  ${line(`Golden hour: <b>${r.hour}:00</b>, ${pct(r.hourShare)} of your commits.`)}
  ${line(`Favorite day: <b>${r.weekday}</b>.`, 'muted')}`;

const marathon = (r) => `${kicker('🏃 The marathon')}${big(Math.round(r.hours), '≈ ', ' h')}${line('spent in the code')}
  ${line(`Record day: <b>${fmtDate(r.bestDay)}</b>, ${plural(r.bestDayCount, 'commit')}. Longest streak: <b>${r.streak} days</b> in a row.`)}
  ${line(`Estimated from your commit sessions; the longest one lasted ${hours(r.longest)}.`, 'muted small')}`;

function topFiles(c) {
  if (!c.topFiles.length) return null;
  const rows = c.topFiles.map(([f, n], i) => `<li class="wr-pop"><span class="wr-rank">${i + 1}</span>
    <span><b>${fileName(f)}</b><small>${esc(f.split('/').slice(-3, -1).join('/'))}</small></span><span>${fmtNum(n)} lines</span></li>`);
  return `${kicker('🎧 Your top files')}<ol class="wr-top">${rows.join('')}</ol>${line('the files of the app (tests left out) with the most of your lines', 'muted small')}`;
}

function topMates(c) {
  if (!c.mates.length) return null;
  const rows = c.mates.map(([l, n], i) => `<li class="wr-pop"><span class="wr-rank">${i + 1}</span>
    <span>${avatar(l, 'sm')} <b>${nameOf(l)}</b></span><span>${plural(n, 'file')}</span></li>`);
  return `${kicker('🎤 Your top collaborators')}<ol class="wr-top">${rows.join('')}</ol>
    ${line('the people who wrote lines in the most files where you did too', 'muted small')}`;
}

const legacy = (c) => (c.lines ? `${kicker('🏛️ Your legacy')}${big(Math.round(c.codeShare * 100), '', '%')}
  ${line(`of today’s Kotlin code is yours: <b>${fmtNum(c.lines)} lines</b> still standing.`)}
  ${c.folder ? line(`Your home: <b>${esc(c.folder)}</b>`, 'muted') : ''}` : null);

function prs({ prs: p }) {
  if (!p.merged) return null;
  return `${kicker('🚢 Shipped')}${big(p.merged)}${line(`PRs merged, out of ${p.opened} opened`)}
    ${line(`The first one: ${prTitle(p.firstMerged)}, ${fmtDate(ts(p.firstMerged.m))}.`, 'small')}
    ${p.fastest ? line(`Fastest: ${prTitle(p.fastest[0])}, merged ${fmtPreciseDuration(p.fastest[1])} after being ready.`, 'small') : ''}
    ${p.biggest ? line(`Biggest: ${prTitle(p.biggest)}, ${fmtNum(p.biggest.add + p.biggest.del)} lines.`, 'muted small') : ''}`;
}

function reviews({ review: v }) {
  if (!v.reviews) return null;
  return `${kicker('👀 The reviewer in you')}${big(v.reviews)}${line(`reviews of other people’s PRs, ${plural(v.comments, 'line comment')}`)}
    ${v.favoriteAuthor ? line(`You reviewed ${avatar(v.favoriteAuthor, 'sm')} <b>${nameOf(v.favoriteAuthor)}</b> the most.`) : ''}
    ${v.favoriteReviewer ? line(`${avatar(v.favoriteReviewer, 'sm')} <b>${nameOf(v.favoriteReviewer)}</b> reviewed you the most.`, 'muted') : ''}`;
}

function issues(w) {
  if (!w.solved && !w.screens.length) return null;
  const screens = w.screens.map((s) => `<span class="pill">${esc(s)}</span>`).join(' ');
  return `${kicker('🧩 Problems solved')}${big(w.solved)}${line(`issues solved · ${plural(w.reported, 'issue')} opened`)}
    ${screens ? `${line('Screens you brought to life:')}<div class="wr-pills wr-pop">${screens}</div>` : ''}`;
}

const word = ({ word: wd }) => (wd ? `${kicker('🗣️ Your word of the year')}<div class="wr-word wr-pop">“${esc(wd[0])}”</div>
  ${line(`in ${plural(wd[1], 'PR title')}`, 'muted')}` : null);

function badges({ badges: b }) {
  const all = [...b.fixed, ...b.live];
  if (!all.length) return `${kicker('🏅 Badges')}<div class="wr-emoji wr-pop">🌱</div>${line('No badge yet… the next refresh is yours.')}`;
  const icons = all.slice(0, MAX_BADGE_ICONS).map((x) => `<span title="${esc(x.title)}">${x.icon}</span>`).join('');
  return `${kicker('🏅 Your trophy shelf')}${big(all.length)}${line(all.length === 1 ? 'badge' : 'badges')}
    <div class="wr-shelf wr-pop">${icons}</div>
    ${line(`${b.live.length} still yours to defend · ${b.fixed.length} set in stone`, 'muted small')}`;
}

/** The reveal of their personality (see ./personality.js), with the one that came second. */
const personality = (pe) => `${kicker('🔮 Your FestivAR personality')}<div class="wr-emoji wr-pop" data-slide-sound="reveal">${pe.icon}</div>
  <h2 class="wr-pop">${pe.name}</h2>${line(pe.line)}
  ${pe.second ? line(`Close second: ${pe.second}`, 'muted small') : ''}`;

/** Why that personality: their rank on its traits, then the other traits where they stand out in the team. */
function analysis(pe) {
  const list = (items) => `<ul class="wr-reasons">${items.map((t) => `<li class="wr-pop">${esc(t)}</li>`).join('')}</ul>`;
  return `${kicker(`${pe.icon} Why ${pe.name}`)}${list(pe.reasons)}
    ${pe.standouts.length ? `${line('Where else you stand out:', 'muted')}${list(pe.standouts)}` : ''}
    ${line('ranks among everyone who committed; no two people share a personality', 'muted small')}`;
}

function summary(login, r, w, pe) {
  const tiles = [['Commits', fmtNum(r.count)], ['Lines added', `+${fmtNum(r.add)}`], ['PRs merged', w.prs.merged],
    ['Golden hour', `${r.hour}:00`], ['Top file', w.code.topFiles[0] ? fileName(w.code.topFiles[0][0]) : '—'],
    ['Badges', w.badges.live.length + w.badges.fixed.length]];
  return `<div class="wr-card wr-pop" data-slide-sound="finale">${avatar(login, 'lg')}<div><b>${nameOf(login)}</b>
      <div class="small">${pe.icon} ${pe.name} · ${r.personaIcon} ${r.persona}</div></div>
    <dl>${tiles.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>
    ${line('Thanks for building FestivAR 💜')}`;
}

/**
 * The HTML of each slide of `login`'s story, in order, from rhythm(), work() and their personality (see
 * personalities()); the empty ones are left out.
 */
export function storySlides(login, r, w, pe) {
  return [intro(login, r), dayOne(r), commits(r), season(r), lines(r), clock(r), marathon(r), topFiles(w.code),
    topMates(w.code), legacy(w.code), prs(w), reviews(w), issues(w), word(w), badges(w), personality(pe), analysis(pe), summary(login, r, w, pe)]
    .filter(Boolean);
}
