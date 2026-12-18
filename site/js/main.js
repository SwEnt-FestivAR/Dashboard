// Entry point: loads the data, builds the nav and one section per tab, then routes on location.hash.
// Architecture overview: AGENTS.md. Tabs: js/tabs/index.js. data.json schema: scripts/fetch-data.mjs.

import { $, $$, esc } from './core/utils.js';
import { D, initStore, repoUrl } from './core/store.js';
import { TABS } from './tabs/index.js';
import { initSearch } from './search.js';
import { initSounds } from './core/sound.js';
import { initParty } from './party.js';

async function loadJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

/** Theme preference: <html data-theme="light|dark"> overrides the system setting; saved per browser. */
function initTheme() {
  const root = document.documentElement;
  try {
    const saved = localStorage.getItem('theme');
    if (saved) root.dataset.theme = saved;
  } catch { /* storage blocked: follow the system theme */ }
  $('#themeBtn').addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* not persisted */ }
    showTab(); // charts read their colors from the theme
  });
}

/** Route from the hash "#<tab id>/<argument>": the argument is optional and passed to render(). */
function route() {
  const [id, ...rest] = location.hash.slice(1).split('/');
  return { tab: TABS.find((t) => t.id === id) || TABS[0], arg: decodeURIComponent(rest.join('/')) };
}

/** Shows the section of the tab in the URL hash and renders it. */
function showTab() {
  const { tab, arg } = route();
  for (const s of $$('.tab')) s.hidden = s.id !== `tab-${tab.id}`;
  for (const a of $$('#tabs a')) a.classList.toggle('on', a.dataset.tab === tab.id);
  tab.render(arg);
}

async function boot() {
  initTheme();
  initSounds($('#soundBtn'));
  let data, status = {};
  try {
    data = await loadJson('data.json');
  } catch {
    $('#loading').textContent = 'Could not load data.json. Run scripts/fetch-data.mjs first.';
    return;
  }
  try { status = await loadJson('status.json'); } catch { /* no manual statuses yet */ }
  initStore(data, status);

  $('#repoLink').textContent = D.repo;
  $('#repoLink').href = repoUrl();
  $('#updated').textContent = `Updated ${new Date(D.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;
  $('#tabs').innerHTML = TABS.filter((t) => !t.hidden).map((t) => `<a href="#${t.id}" data-tab="${t.id}">${esc(t.label)}</a>`).join('');
  $('#main').innerHTML = TABS.map((t) => `<section id="tab-${t.id}" class="tab" hidden>${t.html}</section>`).join('');

  Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
  for (const t of TABS) t.setup();
  initSearch(); // after setup(): the Screens tab adds the planned screens to D.units
  window.addEventListener('hashchange', () => { scrollTo(0, 0); showTab(); });
  showTab();
  initParty($('#partyBtn'));
}

boot();
