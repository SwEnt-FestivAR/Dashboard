// Identities. Everyone is identified by GitHub login; git only knows names and emails, so resolve() maps
// them onto logins. `people` is written to data.json as is. The site shows people by their GitHub login (`name`),
// never by the name they set in git, which differs from machine to machine.

import fs from 'node:fs';

/** Everyone met so far: login -> { login, name, avatar, bot }. Written to data.json as is. */
export const people = {};

const emailToLogin = {}, nameToLogin = {}, shaToLogin = {};
/** login -> git author name seen on their commits, only to match first names in resolve(). */
const gitNames = {};
// Manual identity fixes: { "git name or email": "github-login" }
const ALIASES = fs.existsSync('aliases.json') ? JSON.parse(fs.readFileSync('aliases.json', 'utf8')) : {};

/** Registers (or enriches) a person and returns their login. The display name is the login (see the module comment). */
export function person(login, avatar, bot) {
  if (!login) return null;
  const p = (people[login] ||= { login, name: login, avatar: avatar || `https://github.com/${login}.png?size=96`, bot: !!bot });
  if (bot || /\[bot\]$/i.test(login)) p.bot = true;
  return login;
}

/** Login of a REST API user object (registers them), or null. */
export const fromApiUser = (u) => (u ? person(u.login, u.avatar_url, u.type === 'Bot') : null);

/** Learns sha/email/name -> login from the REST commit list of the default branch. Call before resolve(). */
export function learnFromApiCommits(apiCommits) {
  for (const c of apiCommits) {
    const login = fromApiUser(c.author);
    if (!login) continue;
    shaToLogin[c.sha] = login;
    const { email, name } = c.commit?.author || {};
    if (email) emailToLogin[email.toLowerCase()] = login;
    if (name) {
      nameToLogin[name.toLowerCase()] ||= login;
      gitNames[login] ||= name;
    }
  }
}

/**
 * Maps a git author (name, email, commit sha) to a GitHub login, trying in order:
 *  1. the login GitHub attached to that commit (learnFromApiCommits, default branch only)
 *  2. a GitHub noreply email (12345+login@users.noreply.github.com)
 *  3. an email or name already seen on a resolved commit
 *  4. aliases.json (email or name)
 *  5. a unique known person whose first name equals this git name ("Florian" -> "Florian Chatelain")
 *  6. otherwise a new pseudo-person named after the git name
 * If a contributor shows up twice on the site, add their email to aliases.json.
 */
export function resolve(name, email, sha) {
  if (shaToLogin[sha]) return shaToLogin[sha];
  const noreply = /^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/i.exec(email || '');
  if (noreply) {
    if (name) gitNames[noreply[1]] ||= name;
    return person(noreply[1]);
  }
  const lowerEmail = email?.toLowerCase(), lowerName = (name || '').toLowerCase();
  if (emailToLogin[lowerEmail]) return emailToLogin[lowerEmail];
  if (nameToLogin[lowerName]) return nameToLogin[lowerName];
  const alias = ALIASES[lowerEmail] || ALIASES[name];
  if (alias) return person(alias);
  const sameFirstName = Object.entries(gitNames)
    .filter(([login, gitName]) => !people[login].bot && gitName.toLowerCase().split(/\s+/)[0] === lowerName);
  if (sameFirstName.length === 1) return (nameToLogin[lowerName] = sameFirstName[0][0]);
  return person(name, `https://github.com/identicons/${encodeURIComponent(name)}.png`, /bot/i.test(name));
}
