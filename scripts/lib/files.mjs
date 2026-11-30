// Graph of every Kotlin file of app/src and of which file uses which (data.files), shown as the file graph and list of the Code tab,
// and how the Kotlin files grew in number and lines (data.kt, for the Trends tab).

import path from 'node:path';
import { git } from './env.mjs';
import { countLines, readFile, renamedPath } from './repo.mjs';

/**
 * { p: [paths], l: [lines], e: [[i, j]] }: the Kotlin files of app/src (production and tests), and an edge
 * i → j when file i mentions the class of file j, i.e. its file name without ".kt" as a whole word. It is
 * the same signal as the hotspot usages: Kotlin names a file after its main class and needs no import within
 * a package. When several files share a name, a mention links to all of them.
 */
export function fileGraph(allFiles) {
  const p = allFiles.filter((f) => f.startsWith('app/src/') && f.endsWith('.kt'));
  const texts = p.map(readFile);
  const byName = new Map();
  p.forEach((f, i) => byName.set(path.basename(f, '.kt'), [...(byName.get(path.basename(f, '.kt')) || []), i]));
  const e = [];
  texts.forEach((text, i) => {
    for (const word of new Set(text.match(/\b[A-Za-z_]\w*/g))) {
      for (const j of byName.get(word) || []) if (j !== i) e.push([i, j]);
    }
  });
  return { p, l: texts.map(countLines), e };
}

/** "main" or "test" for a Kotlin file of app/src (test/ = unit tests, androidTest/ = UI tests), otherwise null. */
function kind(file) {
  if (!file?.endsWith('.kt')) return null;
  if (file.startsWith('app/src/main/')) return 'main';
  return /^app\/src\/(test|androidTest)\//.test(file) ? 'test' : null;
}

/**
 * [[unix, production files added, test files added, production lines added, test lines added]]: how each commit
 * of the first-parent chain of the branch (i.e. each PR merge, or direct push) changed the Kotlin files of
 * app/src, oldest first; deletions count negative. Diffing each step against its first parent counts every
 * change once, even when two branches made the same one. A rename counts as a file only when it moves a file in
 * or out of the tests (its lines then stay on their old side: rare enough to ignore). Summed up, the counts give
 * today's file graph.
 */
export function kotlinChanges(branch) {
  const log = git('log', branch, '--first-parent', '--diff-merges=first-parent', '-M', '--raw', '--numstat',
    '--format=%x1e%ct', '--', 'app/src');
  const changes = [];
  for (const chunk of log.split('\x1e').slice(1)) {
    const [at, ...lines] = chunk.split('\n');
    const files = { main: 0, test: 0 }, added = { main: 0, test: 0 };
    for (const line of lines) {
      const [head, a, b] = line.split('\t');
      if (!head) continue;
      if (head.startsWith(':')) { // --raw: ":<modes> <blobs> <status>\t<path>[\t<new path>]"
        const status = head.split(' ').pop()[0];
        const [gone, created] = { A: [null, a], D: [a, null], R: [a, b] }[status] || [];
        if (kind(gone)) files[kind(gone)]--;
        if (kind(created)) files[kind(created)]++;
      } else if (/^\d+$/.test(head)) { // --numstat: "<added>\t<deleted>\t<path>" ("-" for binary files)
        const file = kind(renamedPath(b)[1]);
        if (file) added[file] += Number(head) - Number(a);
      }
    }
    const row = [files.main, files.test, added.main, added.test];
    if (row.some(Boolean)) changes.push([Number(at), ...row]);
  }
  return changes.reverse();
}
