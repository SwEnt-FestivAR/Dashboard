// Records when each badge of the Activity tab first appeared, in a file kept on the `data` branch next to
// history.json, so the site can mark the badges that are new (just added to the code, or just won for the first
// time, like a new jubilee). Usage: node scripts/badge-dates.mjs <badges.json> [data.json] [status.json]
//
// Badges are computed with the site's own modules (site/js/activity/badges.js), so they are exactly the ones
// the Activity tab shows. Those modules only touch the DOM inside functions, so they can be imported by Node.
//
// badges.json = { "<badge title>": unix of the build that first showed it }. A title keeps its first date forever,
// even if the badge disappears for a while. The very first run has nothing to compare with, so it dates every
// badge 0 (seen before tracking started) instead of marking them all as new.

import fs from 'node:fs';
import { D, P, initStore } from '../site/js/core/store.js';
import { ts } from '../site/js/core/utils.js';
import { badges } from '../site/js/activity/badges.js';

const [datesFile, dataFile = 'site/data.json', statusFile = 'status.json'] = process.argv.slice(2);
if (!datesFile) throw new Error('Usage: node scripts/badge-dates.mjs <badges.json> [data.json] [status.json]');

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
initStore(readJson(dataFile), readJson(statusFile));

const firstRun = !fs.existsSync(datesFile);
const dates = firstRun ? {} : readJson(datesFile);
const { live, fixed } = badges(D.commits.filter((c) => !P(c.a).bot)); // the human commits, as the Activity tab does
const added = [...live, ...fixed].map((b) => b.title).filter((title) => !(title in dates));
for (const title of added) dates[title] = firstRun ? 0 : ts(D.generatedAt);
fs.writeFileSync(datesFile, `${JSON.stringify(dates, null, 1)}\n`);
console.log(`${added.length} new badges written to ${datesFile} (${Object.keys(dates).length} in all)`);
