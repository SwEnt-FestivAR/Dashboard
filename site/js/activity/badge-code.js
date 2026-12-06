// Code badges of the Activity tab: who wrote what is in the code today (git blame of every Kotlin file,
// D.hotspots), who created the screens (initial author of the files on main, D.units) and how people move through
// the files (D.fx).
// Returns badge definitions for badges() in ./badges.js.

import { fmtDate, fmtNum, plural } from '../core/utils.js';
import { D } from '../core/store.js';
import { OWNER_WARNING, isTest } from '../code/files.js';

const HOT_FILES = 10; // the top of the hotspot ranking
const MIN_CHANGES = 50; // below this, shares of file changes say nothing
const OLD_DAYS = 30; // same as OLD_DAYS in scripts/lib/habits.mjs

/** { login: lines they wrote (git blame) in the files kept by `keep(path)` }. */
function blameLines(keep) {
  const lines = {};
  for (const f of D.hotspots.filter((h) => keep(h.f))) for (const { login, n } of f.authors) lines[login] = (lines[login] || 0) + n;
  return lines;
}

/** { login: number of files of `kind` (screen, viewModel) on main they created }. */
function created(kind) {
  const out = {};
  for (const u of D.units) {
    const file = u[kind];
    if (file && !file.inPR && !file.inBranch) out[file.author] = (out[file.author] || 0) + 1;
  }
  return out;
}

/** { login: number of screens (units) whose Screen or ViewModel file they committed to }. */
function screensTouched() {
  const out = {};
  for (const u of D.units) {
    const logins = new Set([u.screen, u.viewModel].flatMap((f) => f?.contributors || []).map((c) => c.login));
    for (const login of logins) out[login] = (out[login] || 0) + 1;
  }
  return out;
}

/** { login: number of files where they wrote at least OWNER_WARNING of the lines }. */
function ownedFiles() {
  const out = {};
  for (const f of D.hotspots) {
    const total = f.authors.reduce((s, a) => s + a.n, 0);
    const top = f.authors[0];
    if (top && total && top.n / total >= OWNER_WARNING) out[top.login] = (out[top.login] || 0) + 1;
  }
  return out;
}

/** { login: most other production files using one production file of which they wrote the most lines (git blame) }. */
function gravity() {
  const out = {};
  for (const f of D.hotspots.filter((h) => !isTest(h.f) && h.authors.length)) {
    const login = f.authors[0].login;
    out[login] = Math.max(out[login] || 0, f.uses);
  }
  return out;
}

/** { login: value(their file habits, D.fx) } for the people with at least `min` file changes; value may return null. */
const habits = (value, min = 1) => Object.fromEntries(Object.entries(D.fx || {}).map(([login, h]) => [login, h.n < min ? null : value(h)]));

/** Share of tests among a person's changes to app/src (prod + test). */
const testShare = (h) => h.test / (h.prod + h.test);

/** Badge definitions: [icon, title, rule, { login: value }, format, lowest wins?]. */
export function codeBadges() {
  const linesText = (n) => `${fmtNum(n)} lines`;
  const hot = new Set(D.hotspots.slice(0, HOT_FILES).map((h) => h.f));
  return [
    ['🧪', 'Mad tester', 'most lines in today\'s test files (git blame)', blameLines(isTest), linesText],
    ['🏗️', 'Screen architect', 'created the most Screen files on main', created('screen'), (n) => plural(n, 'screen')],
    ['🧠', 'ViewModel architect', 'created the most ViewModel files on main', created('viewModel'), (n) => plural(n, 'ViewModel')],
    ['🧱', 'Model architect', 'most lines in today\'s model/ layer of the app (git blame)',
      blameLines((f) => !isTest(f) && f.includes('/model/')), linesText],
    ['👑', 'Landlord', `most files where they wrote ${OWNER_WARNING * 100}%+ of the lines (bus factor 1)`, ownedFiles(),
      (n) => plural(n, 'file')],
    ['🧨', 'Pyromaniac', `most lines in the top ${HOT_FILES} hotspots of the Code tab`, blameLines((f) => hot.has(f)), linesText],
    ['🧟', 'Necromancer', `most changes to files nobody had touched for ${OLD_DAYS}+ days`, habits((h) => h.old),
      (n) => plural(n, 'file') + ' revived'],
    ['🗺️', 'Explorer', 'most different folders touched', habits((h) => h.dirs), (n) => plural(n, 'folder')],
    ['🏠', 'Homebody', `biggest share of their file changes in a single folder (${MIN_CHANGES}+ changes)`,
      habits((h) => h.top / h.n, MIN_CHANGES), (v) => `${Math.round(v * 100)}% in one folder`],
    ['🎭', 'Double life', `closest to half production code, half tests (${MIN_CHANGES}+ changes)`,
      habits((h) => (h.prod + h.test < MIN_CHANGES ? null : Math.abs(testShare(h) - 0.5))),
      (v, login) => `${Math.round(testShare(D.fx[login]) * 100)}% tests`, true],
    ['📦', 'Mover', 'most files renamed or moved', habits((h) => h.mv), (n) => plural(n, 'file')],
    ['🪵', 'Lumberjack', 'most files deleted', habits((h) => h.rm), (n) => plural(n, 'file')],
    ['🎨', 'Designer', 'most lines in today\'s ui/theme and ui/components (git blame)',
      blameLines((f) => /\/ui\/(theme|components)\//.test(f)), linesText],
    ['☁️', 'Firebase fan', 'most lines in today\'s *Firebase* files (git blame)', blameLines((f) => /Firebase[^/]*$/.test(f)), linesText],
    ['🧩', 'Composable addict', 'most @Composable functions in today\'s code (git blame)', habits((h) => h.cmp),
      (n) => plural(n, 'composable')],
    ['🪃', 'Boomerang', 'most lines they deleted within 7 days of adding them to the same file', habits((h) => h.boom), linesText],
    ['🧯', 'Firefighter', 'most commits changing a file less than an hour after a teammate changed it', habits((h) => h.ff),
      (n) => plural(n, 'commit')],
    ['🌪️', 'Tornado', 'most different folders touched in a single day', habits((h) => h.tor), (n) => plural(n, 'folder')],
    ['🪐', 'Gravity', 'wrote most of the production file used by the most other files', gravity(),
      (n) => `used by ${plural(n, 'file')}`],
    ['🦖', 'Dinosaur', 'wrote the oldest line still in today\'s Kotlin code (git blame)', habits((h) => h.dino), fmtDate, true],
    ['🦎', 'Chameleon', 'most different parts of the app touched (ui/map, model/event…, tests)', habits((h) => h.lay),
      (n) => plural(n, 'part')],
    ['🧭', 'Pathfinder', 'most navigate() and popBackStack() calls in today\'s navigation code (git blame)',
      habits((h) => h.nav), (n) => plural(n, 'link')],
    ['🐈', 'Copycat', 'most files created in a folder someone else created', habits((h) => h.cc), (n) => plural(n, 'file')],
    ['🧳', 'Nomad', 'contributed to the most different screens (Screens tab)', screensTouched(), (n) => plural(n, 'screen')],
  ];
}
