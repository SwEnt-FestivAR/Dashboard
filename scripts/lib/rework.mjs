// Per-person rework habits for the badges of the Activity tab, from the file changes of readCommits() in
// lib/repo.mjs: lines someone deletes soon after adding them, quick fixes after a teammate, and the widest day.
// A commit is identified by its time and author, which is enough to tell commits apart here.

const BOOMERANG_DAYS = 7; // lines deleted within this many days of being added came back like a boomerang
const FIREFIGHTER_SECONDS = 3600; // a change this soon after a teammate's change of the same file "puts out a fire"
const folderOf = (f) => f.slice(0, f.lastIndexOf('/') + 1) || '/';

/**
 * { login: { boom: lines they deleted within BOOMERANG_DAYS of adding them to the same file themselves (per file,
 *   deleted lines are matched with their own earlier added lines, oldest first: numstat gives no line identity),
 *   ff: commits changing a file less than an hour after a teammate changed it,
 *   tor: most distinct folders touched in one UTC day } }.
 * changes: [[unix, login, path, moved, added, deleted]], oldest first.
 */
export function reworkHabits(changes) {
  const out = {};
  const get = (login) => (out[login] ||= { boom: 0, ff: 0, tor: 0 });
  const added = {}; // "login path" -> [[unix, lines still unmatched]], oldest first
  const last = {}; // path -> [unix, login] of its previous change
  const fires = {}; // login -> Set of "unix" of their commits that followed a teammate's
  const folders = {}; // "login day" -> Set of folders
  for (const [t, login, file, , add, del] of changes) {
    const h = get(login);
    const key = `${login} ${file}`;
    const queue = (added[key] = (added[key] || []).filter(([at]) => t - at <= BOOMERANG_DAYS * 86400));
    for (let left = del; left && queue.length;) {
      const used = Math.min(left, queue[0][1]);
      h.boom += used;
      left -= used;
      if ((queue[0][1] -= used) === 0) queue.shift();
    }
    if (add) queue.push([t, add]);
    const [before, by] = last[file] || [];
    if (by && by !== login && t > before && t - before < FIREFIGHTER_SECONDS) (fires[login] ||= new Set()).add(t);
    last[file] = [t, login];
    const day = `${login} ${Math.floor(t / 86400)}`;
    (folders[day] ||= new Set()).add(folderOf(file));
    h.tor = Math.max(h.tor, folders[day].size);
  }
  for (const [login, times] of Object.entries(fires)) out[login].ff = times.size;
  return out;
}
