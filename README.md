# FestivAR Dashboard

A static dashboard for [SwEnt-FestivAR/FestivAR](https://github.com/SwEnt-FestivAR/FestivAR), deployed to GitHub Pages by GitHub Actions. It only **reads** FestivAR (git clone + public API) and never changes it.

**Tabs**
- **Contributors**: commits, merged PRs, open PRs, issues solved (closed as completed, not "not planned"), and lines added/deleted per person, plus weekly activity (commits, merged PRs, or lines added above zero and deleted below zero; commits and lines count in the week their PR was merged into main, not the week they were written). You can filter by period, hide bots, and click a person to focus the charts on them.
- **This week**: what happened in a week, i.e. **from Friday 12:00 to the next Friday 12:00** (the sprint boundary): merged PRs, closed issues, new screens, most active people, stale PRs. It also shows, **per person**, every open issue assigned to them right now and the issues they closed during the week, and the **unassigned open issues** split into user stories (label "user story" or "US-XX:" title) and tasks. Weekly charts and the profile calendar use the same weeks. Use ← → to change week and **Copy as Markdown** to paste a summary in a meeting or on Discord.
- **Screens**: Screen + ViewModel blocks grouped by feature (`ui/<feature>/`). A `XxxFragment.kt` (like Settings) is a screen on its own, with no ViewModel needed. Each block shows its initial author (the commit that created the file), dates, size, other contributors, tests, the open PRs and other branches (`⎇`) touching it, and a status. Click **N open issues** on a card to see the open issues about that screen and who is assigned (issues are matched by title; add more with `"issues": [123]` in `status.json`). The **With open issues** filter keeps only those screens. Switch to **Timeline** to see each screen as a Gantt bar split into status periods: from when to when it was planned, in development, developed or finalized (hover a segment for its dates). The periods are recomputed from the data with the same rules (file dates on `main`, issue open/close dates), so they cover the whole project, not just the days since the history started.
- **Open PRs**: a big **Who can review?** card at the top (who is free, i.e. not a reviewer, requested or already reviewing, of any PR in the "Needs review" or "Changes requested" columns, drafts not counted; and how many of those PRs the others review), a foldable **Reviewed and merged this week** card (per person, the lines added and deleted of the PRs they reviewed this week, and of their own PRs merged this week; needs the review data of the deployed site), then a kanban of open PRs (draft / needs review / changes requested), with CI status, stale PRs (> 3 days idle), and the screens each PR touches (click one to open its card in the Screens tab). The last row of each card shows **who reviews it**: ✓ approved, ✗ changes requested, 💬 commented, ⏳ review requested but not done yet (submitted reviews need the review data of the deployed site). Every card shows the lines added and deleted by the PR. Filter by author and/or by reviewer. The last column, **Approved this week**, lists the PRs approved during the current week (Friday 12:00 → Friday 12:00), merged ones included; a PR approved before that and still open goes back to "Needs review".
- **Reviews**: per person, reviews given, median wait before their PRs get a first review, and median time to answer a review request. Weekly charts of line comments (comments on a specific line of code) and of the mean and median time to close a PR. A per-person table (reviews, line comments total and per review, mean time to merge of their own PRs and of the PRs of others they reviewed, who they review most, mean / median time to answer a review request), a team averages table (mean and median wait for a first review, time to close, line comments and reviews per merged PR), PR sizes (S/M/L/XL) and a who-reviews-whom heatmap. Every chart and table says in a sentence what it shows. Times start when a PR is **ready for review** (opened, or taken out of draft): time spent as a draft is not counted, and PRs still in draft or closed as drafts are left out of the times. Review data comes from the GraphQL API, read with the `GITHUB_TOKEN` that GitHub Actions creates automatically for every run: **there is no token or secret to set up**. It appears on the deployed site; locally, only PR closing times are shown.
- **Milestones**: progress per milestone, open issues per person, unassigned issues, and the issue list for each milestone.
- **Code**: a file graph and a file list (every Kotlin file of `app/src` in its folders, colored by area: the graph is a radial tree with the root in the middle, folders on the inner rings, every file named around the circle and curves for "file A uses file B"; the list shows each file's lines and how many files use it; tests can be shown; click a file in either to see the files it uses in blue and the files that use it in orange, in both views and in a side panel), the app's navigation graph (screens by feature, arrows read from FestivAR's NavGraph files and `*Navigator` classes, border = status, plus where the bottom bar leads: a bar under the screens that show it, the tab name above the screen each tab opens, and dotted links; hover to highlight, click to open the screen), and hotspots, ranked by a score out of 100: **50%** how many other files use the file, **30%** its recent activity (changes halved every 14 days), **20%** its size in lines (each criterion as a percentile among production files). The top files are central, changing now and big: they deserve the most care. Every Kotlin file is listed (renames followed). Each one shows its main owner (who wrote most of its current lines, by `git blame`), unfolds on click to every author with their share of the lines, and a "bus factor 1" warning when one person wrote 80%+ of them.
- **Trends**: curves of open PRs, open and unassigned issues, and screens per status over the semester, plus curves from the git history of the whole semester (dated by PR merge): lines added and deleted per day by the whole team, the size of the code (lines added minus deleted), the number of Kotlin files, production vs tests, their average size in lines (are files growing, or being split?), commits per day, PRs opened and merged per day, how many PRs were open at the same time (area), and a heatmap of when the team commits (weekday × hour, at the time commits were written). Each workflow run saves a snapshot in `history.json` on the `data` branch of this repo, replacing the one of the same day, so each day keeps the values of its last build (days in Swiss time).
- **Activity**: what each contributor does, one color per person (bots left out). Unlike the rest of the site, commits and lines are dated by **when they were written**, not by when their PR was merged. Fun **badges** (about 70, one winner each, bots never win: when people commit, like night owl, vampire, early bird, lunch break, late riser, Monday blues, weekend shift, last-minute hero before the Friday deadline, first one in after Friday 12:00, sunset (last commit before it), Swiss clock, machine gun, longest streak or metronome; how they commit, like the cleaner, big bang, volcano, baby steps, yo-yo or tightrope walker; single commits of the repo: founder (the first one), one jubilee per milestone (#100, #500, #1,000, then every 1,000) and last word (the latest); what they own in today's code and how they move through it, like mad tester, designer, Firebase fan, composable addict, screen / ViewModel / model architect, landlord, pyromaniac, necromancer, explorer, nomad, homebody, double life, mover or lumberjack; their PR titles and commit messages, like novelist, laconic, CAPS LOCK, bug hunter, refactorer, feature machine, storyteller or oops; and their PRs, reviews and issues, like speedrun, snail, mammoth, feather, eternal draft, flawless, graveyard, review magnet, always volunteered, best buddies, savior, magnifier, chatterbox, narcissus, the warrior, ice cube, flash, exterminator, labeler or product owner; each card says its rule); stacked area charts per day of commits, PRs opened, PRs closed (merged or not), line comments written in reviews, and lines changed (added + deleted); **the race** (running totals of commits or lines, one line per person); who wrote the Kotlin code of today (doughnut, by `git blame`); and **favorite hours, minutes and days**, radar clocks of the share of each person's commits per hour of the day, minute of the hour and day of the week, everyone together and one per person. Click a name in a legend to hide that person. Line comments and review badges need the review data of the deployed site.

Each person has a **profile page** (the **Profile →** link on their card, or search for them) with an activity calendar, their open PRs, assigned issues and screens.

Press **Ctrl+K** (or **/**, or click **Search**) anywhere to search screens, people, PRs and issues.

## Screen statuses

| Status | Meaning | Source |
|---|---|---|
| Planned | not in the code yet, only named in an open issue ("Implement the My tasks Screen") | auto |
| In development | the Screen or the ViewModel (not needed for a Fragment) is not on `main` yet, **or** an open issue is about it | auto |
| Developed | Screen and ViewModel (or a Fragment alone) on `main`, no open issue about it (open PRs and branches touching it are shown on the card but do not change the status) | auto |
| Finalized | done and validated by the team | manual |

Hover the status badge of a card to see why a screen is still in development (e.g. "ViewModel not on main, 2 open issues").

**Finalized** is the only status set by hand, in [`status.json`](status.json). On the site, click a status badge to get the entry, then paste it into the file:

```json
{
  "screens": {
    "task/CreateTask": { "status": "finalized", "since": "2026-11-07", "note": "validated in demo" }
  }
}
```

`since` is the finalization date, shown on the timeline.

## Deployment

1. Push this repo to GitHub.
2. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. The workflow needs to push the daily snapshot to the `data` branch. It asks for `contents: write`; if the organization restricts that, allow it in **Settings → Actions → General → Workflow permissions** ("Read and write permissions").
4. The workflow `.github/workflows/deploy.yml` runs on every push to `main`, every 2 hours, and on demand (**Actions → Build & deploy dashboard → Run workflow**). There are no automatic builds at night (01:30–07:30) or from Thursday 00:00 to Friday 11:00, Swiss time (summer time included). The automatic runs are started by `.github/workflows/refresh.yml`, not by a cron: GitHub drops most scheduled runs. That workflow waits 2 hours, starts a build, then starts itself again. It stops completely during the Thursday pause, so it does not hold a runner that FestivAR's CI could use. It is (re)started by every push, by a few crons (including several on Friday after 11:00), or by hand (**Actions → Refresh every 2 hours → Run workflow**).

## Local preview

```bash
git clone https://github.com/SwEnt-FestivAR/FestivAR.git festivar
node scripts/fetch-data.mjs
node scripts/serve.mjs
```

Then open http://localhost:8080. Without a `GITHUB_TOKEN`, the GitHub API allows only 60 requests per hour, the PR tab skips reviews and CI status, and the Reviews tab only shows PR closing times. Set `CACHE_DIR=.cache` to cache API responses between runs. Locally, the Trends tab only shows the curves from the git history, because `history.json` only exists on the deployed site.

`aliases.json` maps git emails or names that are not linked to a GitHub account onto a login, for example `"florian.chatelain@gmail.com": "ShymYoshi"`.
