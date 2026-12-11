// Tab registry: the nav shows the tabs in this order, and the first one is the default.
//
// A tab is a module whose default export is:
//   { id, label, html, setup(), render() }
//     id      used in the URL hash (#id) and the section id (tab-id)
//     label   text of the nav link
//     hidden  optional; true = not in the nav, only reachable by its route (e.g. the profile, #person/<login>)
//     html    static markup of the section (toolbars, empty containers, canvases)
//     setup() called once at boot, after the data is loaded and the html is in the page: bind controls,
//             fill dropdowns
//     render(arg) called each time the tab is shown or the theme changes; rebuilds the dynamic parts.
//             `arg` is the optional route argument: "#screens/TaskDetails" -> render('TaskDetails')
// To add a tab, create js/tabs/<name>.js with that shape and add it to this list.

import contributors from './contributors.js';
import week from './week.js';
import screens from './screens.js';
import prs from './prs.js';
import reviews from './reviews.js';
import milestones from './milestones.js';
import code from './code.js';
import trends from './trends.js';
import activity from './activity.js';
import wrapped from './wrapped.js';
import person from './person.js';

// Registered tabs, in nav order.
export const TABS = [contributors, week, screens, prs, reviews, milestones, code, trends, activity, wrapped, person];
