// Wrapped tab, the FestivAR personalities (pure logic). Each personality is defined by one or two traits of
// ./traits.js, some of them reversed ("-sprint" = the lowest share of commits in one week). A person's score for a
// personality is the mean of their team percentiles on those traits. Personalities are then dealt out so that no two
// people share one: the best (person, personality) score of the whole team first, then the best of what is left, and so
// on. Each person also gets the reasons (their rank on the traits of their personality), the other traits where they
// stand out, and the personality that came second for them.

import { teamTraits } from './traits.js';

const STANDOUT = 0.75; // percentile from which a trait counts as one where someone stands out
const MAX_STANDOUTS = 3;

// [name, emoji, one line about it, traits ("-key" = reversed: the lowest wins)].
const PERSONALITIES = [
  ['The Machine', '🤖', 'You commit like other people breathe.', ['commits', 'streak']],
  ['The Night Owl', '🦉', 'FestivAR was built while the city slept, and you were the one awake.', ['night']],
  ['The Early Bird', '🌅', 'Your code was on main before most people had their coffee.', ['early']],
  ['The Deadline Surfer', '🏄', 'Friday noon is a wave, and you ride it every single week.', ['deadline', 'sprint']],
  ['The Weekend Warrior', '🏖️', 'Saturdays and Sundays are just weekdays with fewer reviews.', ['weekend']],
  ['The Marathoner', '🐢', 'Slow and steady, every week, never a gap: you never stopped.', ['streak', '-sprint']],
  ['The Sculptor', '🗿', 'You carve more than you pile up: the code is better for what you removed.', ['carve']],
  ['The Bulldozer', '🚜', 'Your commits arrive like freight trains: whole features at once.', ['size', '-small']],
  ['The Watchmaker', '⌚', 'Tiny, precise commits, one gear at a time.', ['small', '-size']],
  ['The Tester', '🧪', 'If it is not tested, it does not exist. You made sure it exists.', ['tests']],
  ['The Designer', '🎨', 'The screens people tap on came out of your hands.', ['ui', 'screens']],
  ['The Explorer', '🧭', 'No folder of the app is a stranger to you.', ['explore', '-focus']],
  ['The Specialist', '🎯', 'You picked your corner of the app and made it yours.', ['focus', '-explore']],
  ['The Organizer', '🗂️', 'You moved, renamed and tidied until everything had its place.', ['moves']],
  ['The Perfectionist', '💎', 'Good was never enough: you rewrote it until it shone.', ['rework']],
  ['The Firefighter', '🚒', 'A teammate pushes, something breaks, you are already there.', ['fire']],
  ['The Pair Programmer', '👯', 'Your best code was written with someone next to you.', ['pair']],
  ['The Storyteller', '📜', 'Your commit messages are worth reading on their own.', ['story']],
  ['The Archaeologist', '🏺', 'You dig up the old files nobody dares to touch, and bring them back.', ['old']],
  ['The Architect', '🏗️', 'Whole walls of today’s FestivAR are made of your lines.', ['legacy']],
  ['The Shipper', '🚢', 'Your code does not stay in branches: it lands.', ['merged']],
  ['The Problem Solver', '🧩', 'Issues come in, solutions come out.', ['solved']],
  ['The Product Owner', '📋', 'You saw what was missing and wrote it down for everyone.', ['opened']],
  ['The Guardian', '🛡️', 'Nothing reaches main without going past you.', ['reviews']],
  ['The Mentor', '🧑‍🏫', 'Your line comments made everyone’s code better.', ['comments']],
];

/** [key, reversed?] of a trait reference such as "-sprint". */
const parse = (ref) => [ref.replace(/^-/, ''), ref.startsWith('-')];

/** Score of `login` for a personality (mean of their percentiles), or null when one of its traits says nothing. */
function score(traits, login, refs) {
  const ps = refs.map(parse).map(([key, reversed]) => {
    const p = traits[key].p[login];
    if (p == null) return null;
    return reversed ? 1 - p : p;
  });
  return ps.includes(null) ? null : ps.reduce((a, b) => a + b, 0) / ps.length;
}

/** "#2 of 7 · 32% of your commits at night"; on a reversed trait, "#1 lowest of 7 · …". */
function reason(traits, login, ref, people) {
  const [key, reversed] = parse(ref);
  const { values, text } = traits[key];
  const better = people.filter((o) => values[o] != null && (reversed ? values[o] < values[login] : values[o] > values[login]));
  return `#${better.length + 1}${reversed ? ' lowest' : ''} of ${people.length} · ${text(values[login])}`;
}

/** Deals the personalities out, one per person and never twice: best scores of the whole team first. */
function deal(scores) {
  const taken = new Set(), out = {};
  for (const [login, i] of scores.sort((a, b) => b[2] - a[2] || a[1] - b[1])) {
    if (out[login] != null || taken.has(i)) continue;
    out[login] = i;
    taken.add(i);
  }
  return out;
}

/**
 * The personality of each of the `logins` (from their human `commits`): { login: { name, icon, line, reasons: [text],
 * standouts: [text] (other traits in their top quarter, best first), second: name of their next best personality } }.
 */
export function personalities(commits, logins) {
  const traits = teamTraits(commits, logins);
  const scores = logins.flatMap((l) => PERSONALITIES.map(([, , , refs], i) => [l, i, score(traits, l, refs)]))
    .filter(([, , s]) => s != null);
  const dealt = deal([...scores]);
  return Object.fromEntries(logins.filter((l) => dealt[l] != null).map((l) => {
    const [name, icon, line, refs] = PERSONALITIES[dealt[l]];
    const own = new Set(refs.map((ref) => parse(ref)[0]));
    const standouts = Object.entries(traits).filter(([key, t]) => !own.has(key) && t.p[l] >= STANDOUT)
      .sort((a, b) => b[1].p[l] - a[1].p[l]).slice(0, MAX_STANDOUTS).map(([key]) => reason(traits, l, key, logins));
    const next = scores.filter(([o, i]) => o === l && i !== dealt[l]).sort((a, b) => b[2] - a[2])[0];
    return [l, { name, icon, line, reasons: refs.map((ref) => reason(traits, l, ref, logins)), standouts,
      second: next ? PERSONALITIES[next[1]][0] : null }];
  }));
}
