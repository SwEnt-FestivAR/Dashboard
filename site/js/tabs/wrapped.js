// Wrapped tab: a retrospective per person of the whole project so far, from its first commit to NOW, told as a
// story of slides like the year-end recaps of music and video apps. The tab lists everyone who committed, in their
// order of arrival; the route "#wrapped/<login>" plays that person's story (see wrapped/player.js), and closing it
// goes back to "#wrapped". The facts come from wrapped/rhythm.js, wrapped/work.js and wrapped/personality.js, the
// slides from wrapped/slides.js.

import { $, esc, fmtDate, fmtNum, plural } from '../core/utils.js';
import { D, NOW, P, color, nameOf } from '../core/store.js';
import { avatar } from '../core/ui.js';
import { badges } from '../activity/badges.js';
import { rhythm } from '../wrapped/rhythm.js';
import { work } from '../wrapped/work.js';
import { personalities } from '../wrapped/personality.js';
import { storySlides } from '../wrapped/slides.js';
import { storyPlayer } from '../wrapped/player.js';

const ROUTE = '#wrapped';

const state = {
  player: null, // the story player of the dialog (see setup)
  won: null, // badges() of the human commits, computed on the first story played (it takes a moment)
  personas: null, // personalities() of everyone, computed with them: they are dealt out to the whole team at once
};

const html = `
  <div class="card wr-hero" id="wrHero"></div>
  <div class="wr-people" id="wrPeople"></div>
  <dialog class="story" id="wrStory" aria-label="Wrapped story">
    <div class="story-bars"></div>
    <button class="story-close" aria-label="Close" data-sound="none">×</button>
    <div class="story-slide"></div>
  </dialog>`;

/** The human commits, merges excluded, as the Activity tab counts them. */
const humanCommits = () => D.commits.filter((c) => !P(c.a).bot);

/** HTML of the tile of a person: their color, avatar, name, persona and a play button. */
const tile = ([login, r]) => `<a class="wr-tile" href="${ROUTE}/${encodeURIComponent(login)}" style="--c:${color(login)}" data-sound="none">
  ${avatar(login, 'lg')}<b>${nameOf(login)}</b>
  <span class="small">${r.personaIcon} ${r.persona} · ${plural(r.count, 'commit')}</span><span class="wr-play">▶ Play</span>
</a>`;

/** Plays the story of `login`, or does nothing when they never committed. */
function play(login, commits) {
  const r = rhythm(login, commits);
  if (!r) return;
  state.won ??= badges(commits);
  state.personas ??= personalities(commits, [...new Set(commits.map((c) => c.a))]);
  state.player.open(storySlides(login, r, work(login, state.won), state.personas[login]), color(login));
}

function setup() {
  state.player = storyPlayer($('#wrStory'), () => {
    if (location.hash.startsWith(`${ROUTE}/`)) location.hash = ROUTE;
  });
  // Leaving the route by any other way (back button, a link) closes the story too.
  window.addEventListener('hashchange', () => {
    if (!location.hash.startsWith(`${ROUTE}/`)) state.player.close();
  });
}

function render(login) {
  const commits = humanCommits();
  const people = [...new Set(commits.map((c) => c.a))].map((l) => [l, rhythm(l, commits)]).sort((a, b) => a[1].first - b[1].first);
  const weeks = people[0]?.[1].weeks.length || 0;
  $('#wrHero').innerHTML = `<div class="wr-kicker">FestivAR Wrapped</div>
    <h2>The whole project so far, one story per person</h2>
    <p class="muted">From the first commit, ${people.length ? fmtDate(people[0][1].start) : '—'}, to ${fmtDate(NOW)}:
      ${plural(weeks, 'week')}, ${fmtNum(commits.length)} commits, ${plural(people.length, 'person', 'people')}.
      Pick someone and press play. Tap the right of a slide to go on, the left to go back, hold to pause.</p>`;
  $('#wrPeople').innerHTML = people.map(tile).join('') || '<div class="empty">No commit yet.</div>';
  if (login && D.people[login]) play(login, commits);
  else if (login) $('#wrHero').insertAdjacentHTML('beforeend', `<p class="empty">Unknown person “${esc(login)}”.</p>`);
  else state.player.close();
}

export default { id: 'wrapped', label: 'Wrapped', html, setup, render };
