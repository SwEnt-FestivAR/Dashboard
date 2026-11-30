// Graph of every Kotlin file of app/src and of which file uses which (data.files), shown as the file graph and list of the Code tab,
// and how the number of Kotlin files grew (data.kt, for the Trends tab).

import path from 'node:path';
import { git } from './env.mjs';
import { countLines, readFile } from './repo.mjs';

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
 * [[unix, production files added, test files added]]: how each commit of the first-parent chain of the branch
 * (i.e. each PR merge, or direct push) changed the number of Kotlin files of app/src, oldest first; deletions
 * count negative and a rename counts when it moves a file in or out of the tests. Diffing each step against its
 * first parent counts every file once, even when two branches added the same file. Summed up, the counts give
 * today's file graph.
 */
export function kotlinChanges(branch) {
  const log = git('log', branch, '--first-parent', '--diff-merges=first-parent', '-M', '--diff-filter=ADR', '--name-status',
    '--format=%x1e%ct', '--', 'app/src');
  const changes = [];
  for (const chunk of log.split('\x1e').slice(1)) {
    const [at, ...lines] = chunk.split('\n');
    const delta = { main: 0, test: 0 };
    for (const line of lines) {
      const [status, a, b] = line.split('\t');
      if (!status) continue;
      const [gone, added] = { A: [null, a], D: [a, null] }[status] || [a, b]; // R<score>: a renamed to b
      if (kind(gone)) delta[kind(gone)]--;
      if (kind(added)) delta[kind(added)]++;
    }
    if (delta.main || delta.test) changes.push([Number(at), delta.main, delta.test]);
  }
  return changes.reverse();
}
