// Per-person habits for the badges of the Activity tab: file changes (from readCommits() in lib/repo.mjs,
// renames followed), deleted files and commit messages (from git log, merge commits excluded), and the
// counts the caller took from git blame (composables, oldest line, navigation links) and lib/quirks.mjs, plus the
// rework habits of lib/rework.mjs and the layers of the app they touched. Only counts, so data.json stays small.

import { NO_MERGES, git } from './env.mjs';
import { resolve } from './people.mjs';
import { reworkHabits } from './rework.mjs';

const OOPS = /\b(oops|oups|typo|wip)\b|\bfix fix\b/i; // commit messages that admit a slip
const PREFIX = /^([a-z]+)(\([^)]*\))?!?:/i; // "feat:", "fix(map):", "refactor!:" at the start of a commit message
const CO_AUTHOR = /^co-authored-by:/im; // a pair-programming trailer
const OLD_DAYS = 30; // a file untouched for this long is "old" when someone changes it again
const isTest = (f) => /^app\/src\/(test|androidTest)\//.test(f);
const isProd = (f) => f.startsWith('app/src/main/');
const folderOf = (f) => f.slice(0, f.lastIndexOf('/') + 1) || '/';

/**
 * (path) => part of the app: the first two folders under the package root (the deepest folder holding every
 * production Kotlin file), e.g. ui/map or model/event, "test" or "androidTest" for tests, null for other files.
 */
function layerOf(paths) {
  const kotlin = paths.filter((f) => isProd(f) && f.endsWith('.kt')).map((f) => f.split('/').slice(0, -1));
  let root = kotlin[0] || [];
  for (const dirs of kotlin) {
    const same = root.findIndex((d, i) => dirs[i] !== d);
    if (same >= 0) root = root.slice(0, same);
  }
  return (f) => {
    if (isTest(f)) return f.split('/')[2];
    if (!isProd(f) || !f.endsWith('.kt')) return null;
    const dirs = f.split('/').slice(0, -1);
    return dirs.slice(root.length, root.length + 2).join('/') || 'root';
  };
}

/**
 * { login: { n: file changes, old: changes to a file nobody touched for OLD_DAYS days, mv: files renamed or moved,
 *   prod / test: changes in app/src/main / app/src/test + androidTest, dirs: distinct folders touched,
 *   top: changes in their most touched folder, rm: files deleted, msg: mean commit message length (characters),
 *   oops: commit messages matching OOPS, pfx: distinct prefixes (PREFIX) of their commit messages,
 *   pair: commit messages with a Co-authored-by trailer, cc: files they created in a folder someone else created
 *   (first put a file in), lay: parts of the app touched (layerOf()),
 *   boom, ff, tor: see reworkHabits() in lib/rework.mjs, and one field per key of `blamed` } }.
 * changes: [[unix, login, path, moved, added, deleted]], newest first (as git log lists them).
 * blamed: { field: { login: value } }, counts the caller took from git blame and lib/quirks.mjs.
 */
export function fileHabits(branch, changes, blamed) {
  const habits = {};
  const get = (login) => (habits[login] ||= { n: 0, old: 0, mv: 0, prod: 0, test: 0, rm: 0, cc: 0 });
  const folders = {}; // login -> { folder: changes }
  const lastChange = {}; // path -> unix of its previous change, while walking forward in time
  const layer = layerOf(changes.map((c) => c[2]));
  const layers = {}; // login -> Set of layers
  const founders = {}; // folder -> login of whoever first put a file in it
  for (const [t, login, file, moved] of [...changes].reverse()) {
    const h = get(login);
    h.n++;
    const founder = (founders[folderOf(file)] ||= login);
    if (!lastChange[file] && !moved && founder !== login) h.cc++; // a new file, in someone else's folder
    if (lastChange[file] && t - lastChange[file] > OLD_DAYS * 86400) h.old++;
    if (moved) h.mv++;
    if (isProd(file)) h.prod++;
    if (isTest(file)) h.test++;
    const mine = (folders[login] ||= {});
    mine[folderOf(file)] = (mine[folderOf(file)] || 0) + 1;
    lastChange[file] = t;
    if (layer(file)) (layers[login] ||= new Set()).add(layer(file));
  }
  for (const [login, set] of Object.entries(layers)) habits[login].lay = set.size;
  for (const [login, counts] of Object.entries(folders)) {
    habits[login].dirs = Object.keys(counts).length;
    habits[login].top = Math.max(...Object.values(counts));
  }
  for (const [login, files] of commitLog(branch, ['--diff-filter=D', '--name-only'])) get(login).rm += files.length;
  const messages = {};
  for (const [login, lines] of commitLog(branch, [], '%B')) (messages[login] ||= []).push(lines.join('\n'));
  for (const [login, texts] of Object.entries(messages)) {
    get(login).msg = Math.round(texts.reduce((s, m) => s + m.length, 0) / texts.length);
    get(login).oops = texts.filter((m) => OOPS.test(m)).length;
    get(login).pfx = new Set(texts.map((m) => PREFIX.exec(m)?.[1].toLowerCase()).filter(Boolean)).size;
    get(login).pair = texts.filter((m) => CO_AUTHOR.test(m)).length;
  }
  for (const [field, values] of Object.entries(blamed)) for (const [login, v] of Object.entries(values)) get(login)[field] = v;
  for (const [login, rework] of Object.entries(reworkHabits([...changes].reverse()))) Object.assign(get(login), rework);
  return habits;
}

/**
 * [[login, lines]] per non-merge commit of the branch, where lines are the non-empty lines git log prints after
 * the header: the `body` format (e.g. %B, the message) and what the `options` add (e.g. --name-only). Renames
 * are detected (-M), so a moved file is not a deleted one.
 */
function commitLog(branch, options = [], body = '') {
  const log = git('log', branch, ...NO_MERGES, '-M', ...options, `--format=%x1e%H%x1f%an%x1f%ae%n${body}`);
  return log.split('\x1e').slice(1).map((chunk) => {
    const [head, ...lines] = chunk.split('\n');
    const [sha, name, email] = head.split('\x1f');
    return [resolve(name, email, sha), lines.filter((l) => l.trim())];
  });
}
