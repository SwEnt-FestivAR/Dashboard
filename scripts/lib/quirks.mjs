// Per-person quirks for the absurd badges of the Activity tab, read from the FestivAR clone with git: repeated commit
// messages, letters, runs and blank lines typed in Kotlin code, and branches left behind. Only counts, so data.json stays small.

import { git } from './env.mjs';
import { resolve } from './people.mjs';

/** [[login, text after the header]] per non-merge commit of the branch, for a git log `format` body and `options`. */
function perCommit(branch, body, options = []) {
  const log = git('log', branch, '--no-merges', `--format=%x1e%H%x1f%an%x1f%ae%n${body}`, ...options); // options may end with paths
  return log.split('\x1e').slice(1).map((chunk) => {
    const [head, ...rest] = chunk.split('\n');
    const [sha, name, email] = head.split('\x1f');
    return [resolve(name, email, sha), rest.join('\n')];
  });
}

/** { login: commits whose subject (case and spaces ignored) they had already used for an earlier commit }. */
function parrots(branch) {
  const seen = {}; // login -> Set of subjects
  const out = {};
  for (const [login, subject] of perCommit(branch, '%s').reverse()) {
    const key = subject.trim().toLowerCase().replace(/\s+/g, ' ');
    const mine = (seen[login] ||= new Set());
    if (mine.has(key)) out[login] = (out[login] || 0) + 1;
    mine.add(key);
  }
  return out;
}

/** Length of the longest match of `re` (a global regex) in the text, 0 if none. */
const longest = (text, re) => Math.max(0, ...(text.match(re) || []).map((m) => m.length));

/**
 * { aaa, sss, blank, bana: { login: value } } over the lines they added to Kotlin files (.kt, .kts): letters "a" or
 * "A" in total, longest run of "s" in one line, blank lines added in total, and the longest run of "ba"/"na"
 * syllables in one line (banana = 3).
 */
function kotlinLines(branch) {
  const out = { aaa: {}, sss: {}, blank: {}, bana: {} };
  const add = (field, login, n) => { if (n) out[field][login] = (out[field][login] || 0) + n; };
  const max = (field, login, n) => { if (n > (out[field][login] || 0)) out[field][login] = n; };
  for (const [login, diff] of perCommit(branch, '', ['-p', '--unified=0', '--', '*.kt', '*.kts'])) {
    for (const line of diff.split('\n')) {
      if (!line.startsWith('+') || line.startsWith('+++')) continue;
      const code = line.slice(1);
      add('aaa', login, (code.match(/a/gi) || []).length);
      add('blank', login, code.trim() ? 0 : 1);
      max('sss', login, longest(code, /s+/gi));
      max('bana', login, longest(code, /(?:[bn]a)+/gi) / 2);
    }
  }
  return out;
}

/**
 * { login: branches of the clone whose last commit is theirs and that never made it into the default branch: not
 * merged into it, and not the head of a merged or open PR (a squash merge leaves its branch "not merged") }.
 * prBranches: head branch names of the merged and open PRs.
 */
function lostSocks(branch, prBranches) {
  const out = {};
  const format = '--format=%(refname:short)%1f%(authorname)%1f%(authoremail)%1f%(objectname)';
  const refs = git('for-each-ref', '--no-merged', `origin/${branch}`, format, 'refs/remotes/origin').split('\n').filter(Boolean);
  for (const ref of refs) {
    const [name, author, email, sha] = ref.split('\x1f');
    if (name === 'origin/HEAD' || name === 'origin' || prBranches.has(name.slice('origin/'.length))) continue;
    const login = resolve(author, email.replace(/^<|>$/g, ''), sha);
    out[login] = (out[login] || 0) + 1;
  }
  return out;
}

/** { field: { login: value } } for fileHabits(): par (parrots()), aaa, sss, blank, bana (kotlinLines()), sock (lostSocks()). */
export function quirks(branch, prBranches) {
  return { par: parrots(branch), ...kotlinLines(branch), sock: lostSocks(branch, prBranches) };
}
