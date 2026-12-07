// Savory Scores web: state, URL/history, search orchestration and rendering.
import { h, replaceChildren } from './dom.js';
import { icon, clearIcon } from './icons.js';
import { t, detectLanguage, setLanguage as applyLanguage, lang, LANGUAGES } from './i18n.js';
import * as api from './api.js';
import * as S from './search.js';
import * as V from './views.js';
import { siteUrl, guideForSearch } from './guides.js';

const DEBOUNCE_MS = 700;
const DESKTOP = window.matchMedia('(min-width: 860px)');
const SORTS = { restaurant: ['main_rating', 'authenticity', 'distance'], retail: ['main_rating', 'authenticity'] };

// ---------------------------------------------------------------- State

const emptySearch = (tab) => ({ tab, category: null, country: null, query: '', sort: 'main_rating' });
const emptyResults = () => ({ key: null, items: [], page: 0, pageCount: 0, venue: null, status: 'idle', error: null, tooMany: false, params: null });

const app = {
  index: null,
  allRatings: [],
  countries: [],
  dataError: null,
  tab: 'restaurant',
  search: { restaurant: emptySearch('restaurant'), retail: emptySearch('retail') },
  results: { restaurant: emptyResults(), retail: emptyResults() },
  stack: [],
  showAppPanel: false,
  langExplicit: false,
  location: null,
  locationState: 'unknown', // unknown | pending | granted | denied
};

const itemCache = new Map();
const resultCache = new Map();
const venueCache = new Map();
const venueStates = new Map();
const reviewsCache = new Map();
const availabilityCache = new Map();
const wikiCache = new Map();

const cur = () => app.search[app.tab];
const hasConditions = (s) => !!(s.query.trim() || s.category || s.country);

function readList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeList(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* ignore */ }
}

const picks = {
  categories: readList('ss.picks.categories'),
  countries: readList('ss.picks.countries'),
};

function rememberPick(kind, id) {
  picks[kind] = S.pushHistory(picks[kind], id);
  writeList(`ss.picks.${kind}`, picks[kind]);
}

function cacheItems(items) {
  for (const item of items) itemCache.set(item.id, item);
}

function lruSet(map, key, value, cap = 40) {
  map.delete(key);
  map.set(key, value);
  if (map.size > cap) map.delete(map.keys().next().value);
}

// ---------------------------------------------------------------- URL and history

function searchToParams(s) {
  const p = new URLSearchParams();
  if (s.tab === 'retail') p.set('t', 'retail');
  if (s.category) p.set('c', s.category);
  if (s.country) p.set('o', s.country);
  if (s.query) p.set('q', s.query);
  if (s.sort !== 'main_rating') p.set('s', s.sort);
  return p;
}

function entryToParams(entry, p) {
  if (!entry) return;
  if (entry.type === 'item' || entry.type === 'reviews' || entry.type === 'avail') {
    p.set(entry.type, entry.id);
    if (entry.v) p.set('v', entry.v);
    if (entry.n) p.set('n', entry.n);
  } else if (entry.type === 'venue') {
    p.set('venue', entry.id);
  } else if (entry.type === 'cat') {
    p.set('cat', entry.id);
  }
}

function buildUrl(search, stack) {
  const p = searchToParams(search);
  entryToParams(stack[stack.length - 1], p);
  if (app.langExplicit) p.set('lang', lang());
  const qs = p.toString();
  return location.pathname + (qs ? `?${qs}` : '');
}

function parseUrl() {
  const p = new URLSearchParams(location.search);
  const tab = p.get('t') === 'retail' ? 'retail' : 'restaurant';
  const search = {
    tab,
    category: p.get('c') || null,
    country: p.get('o') || null,
    query: p.get('q') || '',
    sort: SORTS[tab].includes(p.get('s')) ? p.get('s') : 'main_rating',
  };
  let entry = null;
  for (const type of ['item', 'reviews', 'avail']) {
    if (p.get(type)) entry = { type, id: p.get(type), v: p.get('v') || null, n: p.get('n') || null };
  }
  if (!entry && p.get('venue')) entry = { type: 'venue', id: p.get('venue') };
  if (!entry && p.get('cat')) entry = { type: 'cat', id: p.get('cat') };
  return { search, entry };
}

function commit(mode) {
  const url = buildUrl(cur(), app.stack);
  const state = { stack: app.stack };
  const sameUrl = url === location.pathname + location.search;
  if (mode === 'push' && !sameUrl) history.pushState(state, '', url);
  else history.replaceState(state, '', url);
  updateDocumentTitle();
}

function sameEntry(a, b) {
  return !!a && !!b && a.type === b.type && a.id === b.id;
}

/** A search change. On desktop an open detail stays, trimmed to its top entry. */
function searchChanged() {
  if (app.stack.length) app.stack = DESKTOP.matches ? [app.stack[app.stack.length - 1]] : [];
  commit('push');
  renderDetail();
}

window.addEventListener('popstate', (event) => {
  const { search, entry } = parseUrl();
  app.tab = search.tab;
  app.search[search.tab] = search;
  app.stack = Array.isArray(event.state?.stack) ? event.state.stack : (entry ? [entry] : []);
  app.showAppPanel = false;
  renderSearchChrome();
  runSearch();
  renderResults();
  renderDetail();
  updateDocumentTitle();
});

// ---------------------------------------------------------------- Context for views

const ctx = {
  app,
  hrefFor: (entry) => buildUrl(cur(), [entry]),
  itemEntry: (item) => ({ type: 'item', id: item.id, v: item.venue_info?.venue_id || null, n: item.name }),
  act: {
    openDetail(entry) {
      if (sameEntry(app.stack[app.stack.length - 1], entry)) return;
      app.stack = [...app.stack, entry];
      commit('push');
      renderDetail();
    },
    back() {
      history.back();
    },
    closeDetail() {
      if (!app.stack.length) return;
      app.stack = [];
      commit('push');
      renderDetail();
    },
    searchForCategory(id) {
      app.showAppPanel = false;
      const s = cur();
      s.category = id;
      s.country = null;
      s.query = '';
      rememberPick('categories', id);
      app.stack = [];
      commit('push');
      renderAll();
      scrollSearchToTop();
      runSearch();
    },
    setLanguage(code) {
      if (!LANGUAGES.includes(code)) return;
      app.langExplicit = true;
      try { localStorage.setItem('ss.lang', code); } catch { /* ignore */ }
      applyLanguage(code);
      // Place names in items and venues come localized from the API.
      for (const cache of [itemCache, resultCache, venueCache, venueStates]) cache.clear();
      commit('replace');
      buildShell();
      loadReferenceData();
      for (const tab of ['restaurant', 'retail']) app.results[tab].key = null;
      renderAll();
      runSearch();
    },
    setVenueSort(sort) {
      const top = app.stack[app.stack.length - 1];
      if (top?.type !== 'venue') return;
      loadVenueItems(top.id, { sort });
    },
    loadMoreVenueItems() {
      const top = app.stack[app.stack.length - 1];
      if (top?.type === 'venue') loadVenueItems(top.id, { more: true });
    },
    reloadVenueItems() {
      const top = app.stack[app.stack.length - 1];
      if (top?.type === 'venue') loadVenueItems(top.id, { reload: true });
    },
  },
};

// ---------------------------------------------------------------- Search actions

let debounceTimer = null;

function selectCategory(id) {
  const s = cur();
  s.category = id;
  s.query = '';
  rememberPick('categories', id);
  searchChanged();
  renderSearchChrome();
  runSearch();
}

function selectCountry(id) {
  const s = cur();
  s.country = id;
  s.query = '';
  rememberPick('countries', id);
  searchChanged();
  renderSearchChrome();
  runSearch();
}

function removeLastFilter() {
  const s = cur();
  if (s.country) s.country = null;
  else if (s.category) s.category = null;
  else return;
  searchChanged();
  renderSearchChrome();
  runSearch();
}

function removeFilter(kind) {
  const s = cur();
  s[kind] = null;
  searchChanged();
  renderSearchChrome();
  runSearch();
  refs.input.focus();
}

function clearSearch() {
  const s = cur();
  if (!hasConditions(s)) return;
  s.query = '';
  s.category = null;
  s.country = null;
  searchChanged();
  renderSearchChrome();
  runSearch();
  refs.input.focus();
}

function setQuery(text) {
  const s = cur();
  s.query = text;
  commit('replace');
  renderSearchChrome();
  clearTimeout(debounceTimer);
  if (!hasConditions(s)) runSearch();
  else debounceTimer = setTimeout(() => runSearch(), DEBOUNCE_MS);
}

function setSort(sort) {
  const s = cur();
  if (!SORTS[app.tab].includes(sort) || s.sort === sort) return;
  s.sort = sort;
  searchChanged();
  renderSearchChrome();
  runSearch();
}

function setTab(tab) {
  if (tab === 'app') {
    app.showAppPanel = true;
    renderSearchChrome();
    window.scrollTo(0, 0);
    return;
  }
  const wasAppPanel = app.showAppPanel;
  app.showAppPanel = false;
  if (tab === app.tab) {
    if (!wasAppPanel) scrollSearchToTop();
    renderSearchChrome();
    return;
  }
  app.tab = tab;
  searchChanged();
  renderSearchChrome();
  renderResults();
  runSearch();
}

function scrollSearchToTop() {
  refs.searchScroll?.scrollTo?.({ top: 0 });
  if (DESKTOP.matches) return;
  if (!EMBEDDED) window.scrollTo({ top: 0 });
  else if (root.getBoundingClientRect().top < 0) root.scrollIntoView();
}

// ---------------------------------------------------------------- Location (distance sort)

function requestLocation() {
  if (app.locationState === 'pending' || app.locationState === 'granted') return;
  if (!navigator.geolocation) {
    app.locationState = 'denied';
    return;
  }
  app.locationState = 'pending';
  navigator.geolocation.getCurrentPosition(
    (position) => {
      app.location = { lat: position.coords.latitude, lon: position.coords.longitude };
      app.locationState = 'granted';
      renderSearchChrome();
      runSearch();
    },
    () => {
      app.locationState = 'denied';
      renderSearchChrome();
      runSearch();
    },
    { maximumAge: 5 * 60 * 1000, timeout: 15000 },
  );
}

// ---------------------------------------------------------------- Running searches

const controllers = { restaurant: null, retail: null };

function abort(tab) {
  controllers[tab]?.abort();
  controllers[tab] = null;
}

function runSearch({ force = false } = {}) {
  clearTimeout(debounceTimer);
  const tab = app.tab;
  const s = cur();
  const previous = app.results[tab];

  if (!hasConditions(s)) {
    abort(tab);
    app.results[tab] = emptyResults();
    renderResults();
    return;
  }
  // Filters need the category tree; the search runs again when it arrives.
  if ((s.category || s.country) && !app.index) {
    app.results[tab] = { ...previous, status: app.dataError ? 'error' : 'loading', error: app.dataError?.message ?? null };
    renderResults();
    return;
  }
  if (tab === 'restaurant' && s.sort === 'distance' && app.locationState !== 'granted' && app.locationState !== 'denied') {
    requestLocation();
    if (app.locationState === 'pending') {
      app.results[tab] = { ...previous, status: 'loading' };
      renderResults();
      return;
    }
  }

  if (tab === 'restaurant' && s.sort === 'distance' && !app.location) {
    // The API can't sort by distance without coordinates.
    abort(tab);
    app.results[tab] = { ...emptyResults(), key: 'no-location', status: 'done', noLocation: true };
    renderResults();
    return;
  }

  const categoryIds = app.index ? S.makeSearchCategoryIds(app.index, s) : [];
  const useLocation = tab === 'restaurant' && s.sort === 'distance' && app.location;
  const params = {
    itemType: tab,
    categoryIds: categoryIds || [],
    query: s.query.trim().slice(0, S.QUERY_LIMIT),
    sort: s.sort,
    lat: useLocation ? app.location.lat : null,
    lon: useLocation ? app.location.lon : null,
    page: 0,
  };
  const key = JSON.stringify([lang(), params]);
  if (!force && previous.key === key && (previous.status === 'done' || previous.status === 'loading')) return;
  abort(tab);

  if (categoryIds === null) {
    app.results[tab] = { ...emptyResults(), key, status: 'done', params };
    renderResults();
    return;
  }
  const cached = !force && resultCache.get(key);
  if (cached) {
    app.results[tab] = { ...cached };
    renderResults();
    return;
  }

  const controller = new AbortController();
  controllers[tab] = controller;
  app.results[tab] = { ...previous, key, status: 'loading', error: null };
  renderResults();

  const wantVenue = params.query && !s.category && !s.country;
  const options = { lang: lang(), signal: controller.signal };
  Promise.all([
    api.searchItems(params, options),
    wantVenue ? api.searchTopVenue({ itemType: tab, query: params.query, sort: s.sort === 'distance' ? 'distance' : 'main_rating', lat: params.lat, lon: params.lon }, options).catch((e) => {
      if (e.name === 'AbortError') throw e;
      return null;
    }) : null,
  ]).then(([response, venue]) => {
    if (controllers[tab] !== controller) return;
    controllers[tab] = null;
    cacheItems(response.items || []);
    const result = {
      key,
      items: response.items || [],
      page: 0,
      pageCount: response.page_count || 0,
      venue,
      status: 'done',
      error: null,
      tooMany: (categoryIds?.length || 0) >= S.CATEGORY_LIMIT,
      params,
    };
    app.results[tab] = result;
    lruSet(resultCache, key, result);
    if (tab === app.tab) renderResults();
  }).catch((error) => {
    if (error.name === 'AbortError' || controllers[tab] !== controller) return;
    controllers[tab] = null;
    app.results[tab] = { ...app.results[tab], status: 'error', error: error.message };
    if (tab === app.tab) renderResults();
  });
}

function loadMore() {
  const tab = app.tab;
  const r = app.results[tab];
  if (r.status !== 'done' || r.page + 1 >= r.pageCount) return;
  const controller = new AbortController();
  controllers[tab] = controller;
  app.results[tab] = { ...r, status: 'loading-more' };
  renderResults();
  const params = { ...r.params, page: r.page + 1 };
  api.searchItems(params, { lang: lang(), signal: controller.signal }).then((response) => {
    if (controllers[tab] !== controller) return;
    controllers[tab] = null;
    cacheItems(response.items || []);
    const seen = new Set(r.items.map((i) => i.id));
    const result = {
      ...r,
      items: [...r.items, ...(response.items || []).filter((i) => !seen.has(i.id))],
      page: params.page,
      pageCount: response.page_count || r.pageCount,
      status: 'done',
    };
    app.results[tab] = result;
    lruSet(resultCache, r.key, result);
    if (tab === app.tab) renderResults();
  }).catch((error) => {
    if (error.name === 'AbortError' || controllers[tab] !== controller) return;
    controllers[tab] = null;
    app.results[tab] = { ...r, status: 'done' };
    if (tab === app.tab) renderResults();
  });
}

// ---------------------------------------------------------------- Reference data

function loadReferenceData() {
  const requested = lang();
  app.index = null;
  app.countries = [];
  app.dataError = null;
  api.loadCategories(requested, (data) => {
    if (lang() !== requested) return;
    app.allRatings = data.all_ratings || [];
    app.index = S.buildCategoryIndex(data.categories || [], requested);
    onReferenceData();
  }).catch((error) => {
    if (lang() !== requested) return;
    app.dataError = error;
    renderSearchChrome();
    runSearch({ force: true });
  });
  api.loadCountries(requested, (data) => {
    if (lang() !== requested) return;
    app.countries = data.countries || [];
    onReferenceData();
  }).catch(() => { /* country pills and flags just stay hidden */ });
}

function onReferenceData() {
  renderSearchChrome();
  rowsSignature = null;
  renderResults();
  runSearch();
  renderDetail({ force: true });
}

// ---------------------------------------------------------------- Shell

const root = document.getElementById('app');
const refs = {};
// On the website's home pages the app sits under the guides (<div id="app" data-embedded data-lang="fi">):
// the page supplies the header, the language and the scrolling, so there is no top bar, tab bar or app panel.
const EMBEDDED = root.hasAttribute('data-embedded');
const BASE_TITLE = document.title;
root.classList.add('ss-app');
if (EMBEDDED) root.classList.add('embedded');

function buildShell() {
  const tabButton = (tab, label, iconName) => h('button', {
    type: 'button',
    class: 'tab-button',
    dataset: { tab },
    onClick: () => setTab(tab),
  }, icon(iconName, { size: 24, strokeWidth: 1.8 }), h('span', null, label));

  refs.segments = ['restaurant', 'retail'].map((tab) => h('button', {
    type: 'button',
    role: 'tab',
    class: 'segment',
    dataset: { tab },
    onClick: () => setTab(tab),
  }, tab === 'restaurant' ? t('restaurants') : t('stores')));

  refs.input = h('input', {
    type: 'search',
    class: 'search-input',
    enterKeyHint: 'search',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    spellcheck: false,
    maxLength: S.QUERY_LIMIT,
    'aria-label': t('search'),
    onInput: (e) => setQuery(e.target.value),
    onKeydown: (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runSearch();
        if (!DESKTOP.matches) refs.input.blur();
      } else if (e.key === 'Backspace' && refs.input.value === '' && refs.input.selectionStart === 0) {
        removeLastFilter();
      } else if (e.key === 'Escape' && refs.input.value) {
        e.preventDefault();
        setQuery('');
      }
    },
  });
  refs.magnifier = icon('search', { size: 18, className: 'search-magnifier' });
  refs.fieldPills = h('span', { class: 'field-pills' });
  refs.clearButton = h('button', { type: 'button', class: 'clear-button', 'aria-label': t('clear'), title: t('clear'), onClick: clearSearch }, clearIcon(18));
  refs.field = h('div', { class: 'search-field', onClick: (e) => { if (e.target === refs.field) refs.input.focus(); } },
    refs.magnifier, refs.fieldPills, refs.input, refs.clearButton);

  refs.suggestions = h('div', { class: 'suggestions' });
  refs.conditions = h('div', { class: 'conditions' });
  refs.resultsTop = h('div', { class: 'results-top' });
  refs.rows = h('div', { class: 'results-rows' });
  refs.resultsBottom = h('div', { class: 'results-bottom' });
  refs.searchScroll = h('div', { class: 'search-scroll' },
    refs.suggestions, refs.conditions, refs.resultsTop, refs.rows, refs.resultsBottom);

  refs.detailScroll = h('div', { class: 'detail-scroll', tabindex: '-1' });
  refs.appPanel = h('div', { class: 'app-panel' });
  refs.tabButtons = [
    tabButton('restaurant', t('restaurants'), 'forkKnife'),
    tabButton('retail', t('stores'), 'basket'),
    tabButton('app', t('appTab'), 'phone'),
  ];

  replaceChildren(root,
    EMBEDDED ? null : h('header', { class: 'topbar' },
      h('a', { class: 'topbar-logo', href: siteUrl(), 'aria-label': 'Savory Scores' },
        h('img', { src: new URL('img/title.png', new URL('..', import.meta.url)).href, alt: 'Savory Scores', width: 96, height: 63 })),
      h('div', { class: 'topbar-actions' },
        h('a', { class: 'topbar-link', href: siteUrl('#guides') }, t('guides')),
        V.languageSwitcher(ctx, 'on-blue'),
        V.appStoreBadge('topbar-badge'))),
    h('div', { class: 'layout' },
      h(EMBEDDED ? 'div' : 'main', { class: 'search-pane' },
        h('div', { class: 'search-header' },
          h('div', { class: 'segmented', role: 'tablist' }, refs.segments),
          refs.field),
        refs.searchScroll),
      h('aside', { class: 'detail-pane', 'aria-live': 'polite' }, refs.detailScroll)),
    EMBEDDED ? null : refs.appPanel,
    EMBEDDED ? null : h('nav', { class: 'tabbar' }, h('div', { class: 'tabbar-capsule' }, refs.tabButtons)));
}

// ---------------------------------------------------------------- Search pane rendering

function filterPill(label, kind) {
  return h('button', {
    type: 'button',
    class: 'pill field-pill',
    title: t('clear'),
    onClick: (e) => {
      e.stopPropagation();
      removeFilter(kind);
    },
  }, h('span', null, label), h('span', { class: 'field-pill-x', 'aria-hidden': 'true' }, '×'));
}

function pillSection(title, items, onPick) {
  if (!items.length) return null;
  return h('section', { class: 'pill-section' },
    h('h2', { class: 'pill-section-title' }, title),
    h('div', { class: 'pill-row', onWheel: wheelToHorizontal }, items.map((item) => V.pill(item.label, { onClick: () => onPick(item.id) }))));
}

/** Lets a mouse wheel scroll a pill row sideways, handing over to the page at either end. */
function wheelToHorizontal(event) {
  const row = event.currentTarget;
  if (Math.abs(event.deltaX) >= Math.abs(event.deltaY) || row.scrollWidth <= row.clientWidth) return;
  const atStart = row.scrollLeft <= 0 && event.deltaY < 0;
  const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1 && event.deltaY > 0;
  if (atStart || atEnd) return;
  event.preventDefault();
  row.scrollLeft += event.deltaY;
}

function renderSearchChrome() {
  const s = cur();
  root.classList.toggle('show-app-panel', app.showAppPanel);
  for (const b of refs.segments) {
    const active = b.dataset.tab === app.tab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  }
  for (const b of refs.tabButtons) {
    const active = app.showAppPanel ? b.dataset.tab === 'app' : b.dataset.tab === app.tab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-current', active ? 'page' : 'false');
  }

  // Search field
  const fieldPills = [];
  const categoryName = s.category && app.index ? app.index.name(s.category) : null;
  const country = s.country ? app.countries.find((c) => c.id === s.country) : null;
  if (s.category) fieldPills.push(filterPill(categoryName || '…', 'category'));
  if (s.country) fieldPills.push(filterPill(country?.adjective || s.country, 'country'));
  replaceChildren(refs.fieldPills, fieldPills);
  refs.magnifier.style.display = fieldPills.length ? 'none' : '';
  refs.input.placeholder = hasConditions(s) ? t('search') : (app.tab === 'retail' ? t('placeholderRetail') : t('placeholderRestaurant'));
  if (refs.input.value !== s.query) refs.input.value = s.query;
  refs.clearButton.hidden = !hasConditions(s);

  // Suggestions
  if (!app.index) {
    replaceChildren(refs.suggestions, app.dataError
      ? null
      : h('div', { class: 'pill-section' }, h('div', { class: 'pill-row skeleton' }, Array.from({ length: 6 }, (_, i) => h('span', { class: 'pill pill-skeleton', style: { width: `${60 + (i % 3) * 22}px` } })))));
  } else {
    const categories = S.suggestedCategories(app.index, s, picks.categories);
    const countries = S.suggestedCountries(app.index, app.countries, s, picks.countries);
    replaceChildren(refs.suggestions,
      pillSection(s.category ? t('subcategories') : t('categories'), categories, selectCategory),
      pillSection(t('countryOfOrigin'), countries, selectCountry));
  }

  // Condition row
  if (hasConditions(s)) {
    replaceChildren(refs.conditions, h('div', { class: 'condition-row' },
      h('span'),
      V.sortMenu(SORTS[app.tab].map((value) => V.SORT_OPTIONS[app.tab]().find((o) => o.value === value)), s.sort, setSort,
        { noLocation: app.locationState === 'denied' })));
  } else {
    replaceChildren(refs.conditions);
  }

  if (app.showAppPanel) replaceChildren(refs.appPanel, V.welcomeCard(ctx, { withNote: true, withLinks: true }));
}

let rowsSignature = null;

function renderResults() {
  const s = cur();
  const r = app.results[app.tab];
  const top = [];
  const bottom = [];
  let items = [];

  if (!hasConditions(s)) {
    top.push(h('div', { class: 'empty-state', 'aria-hidden': 'true' }, icon('forkKnife', { size: 50, strokeWidth: 1.6 })));
  } else {
    const category = s.category && app.index?.byId.get(s.category);
    const guide = guideForSearch(app.index, s);
    if (category || guide) {
      top.push(h('div', { class: 'read-about' },
        category
          ? V.linkButton(t('readAbout', app.index.name(category.id)), {
            href: ctx.hrefFor({ type: 'cat', id: category.id }),
            onClick: () => ctx.act.openDetail({ type: 'cat', id: category.id }),
            iconName: 'book',
          })
          : null,
        V.guideLink(guide)));
    }
    if (app.tab === 'restaurant' && s.sort === 'distance' && app.locationState === 'denied') {
      top.push(h('p', { class: 'status-text' }, t('noLocation')));
    }
    if (r.status === 'error') {
      top.push(V.errorBox(t('searchFailed', r.error || ''), () => runSearch({ force: true })));
    } else if (r.status === 'loading' && !r.items.length) {
      top.push(V.spinner());
    } else {
      items = r.items;
      if (r.tooMany) top.push(h('p', { class: 'status-text' }, t('tooMany')));
      if (r.status === 'done' && !r.items.length && !r.venue && !r.noLocation) {
        const text = s.query.trim();
        const filterName = s.category && app.index ? app.index.name(s.category)
          : (s.country ? app.countries.find((c) => c.id === s.country)?.adjective || s.country : null);
        let message;
        if (text && filterName) message = t('noResultsBoth', text, filterName);
        else if (text) message = t('noResultsText', text);
        else message = t('noResultsCategory', filterName || '');
        top.push(h('p', { class: 'status-text' }, message));
      }
      if (r.venue) {
        const venueEntry = { type: 'venue', id: r.venue.venue_id };
        top.push(
          V.sectionTitle(app.tab === 'retail' ? t('stores') : t('restaurants'), 'storefront'),
          h('div', { class: 'venue-match' },
            V.linkButton(r.venue.franchise_name || r.venue.name, {
              href: ctx.hrefFor(venueEntry),
              onClick: () => ctx.act.openDetail(venueEntry),
              trailingArrow: true,
              className: 'bold',
            })),
        );
        if (r.items.length) top.push(V.sectionTitle(app.tab === 'retail' ? t('items') : t('foodAndDrink'), app.tab === 'retail' ? 'basket' : 'forkKnife'));
      }
      if (r.page + 1 < r.pageCount) {
        bottom.push(h('div', { class: 'load-more' },
          h('button', { type: 'button', class: 'button-secondary', disabled: r.status === 'loading-more', onClick: loadMore },
            r.status === 'loading-more' ? h('span', { class: 'spinner spinner-small' }) : t('loadMore'))));
      }
    }
  }

  replaceChildren(refs.resultsTop, top);
  replaceChildren(refs.resultsBottom, bottom);
  refs.rows.classList.toggle('is-loading', r.status === 'loading' && items.length > 0);

  // Rebuild rows only when they change, so gauges don't replay their animation.
  const signature = { items, sort: s.sort, category: s.category, index: app.index, countries: app.countries };
  const old = rowsSignature;
  if (old && old.items === items && old.sort === signature.sort && old.category === signature.category && old.index === signature.index && old.countries === signature.countries) {
    return;
  }
  const appendOnly = old && old.sort === signature.sort && old.category === signature.category && old.index === signature.index
    && old.countries === signature.countries && old.items.length && items.length > old.items.length && items[0] === old.items[0]
    && items[old.items.length - 1] === old.items[old.items.length - 1];
  rowsSignature = signature;
  const options = { sort: s.sort, selectedCategoryId: s.category };
  if (appendOnly) {
    const anyPhoto = items.some((i) => i.photo);
    for (const item of items.slice(old.items.length)) refs.rows.firstChild?.append(V.resultRow(ctx, item, { ...options, showPlaceholder: anyPhoto }));
  } else {
    replaceChildren(refs.rows, items.length ? V.resultList(ctx, items, options) : null);
  }
  markSelectedRows();
}

// ---------------------------------------------------------------- Detail pane

let detailToken = 0;
let renderedDetail = null;

function updateDocumentTitle() {
  const top = app.stack[app.stack.length - 1];
  let name = null;
  if (top?.type === 'item' || top?.type === 'reviews' || top?.type === 'avail') name = itemCache.get(top.id)?.name || top.n;
  else if (top?.type === 'venue') name = venueCache.get(top.id) ? V.venueTitle(venueCache.get(top.id)) : null;
  else if (top?.type === 'cat') name = app.index?.name(top.id);
  else if (cur().category && app.index) name = app.index.name(cur().category);
  else if (cur().query) name = cur().query;
  document.title = name ? `${name} – Savory Scores` : BASE_TITLE;
}

function markSelectedRows() {
  const top = app.stack[app.stack.length - 1];
  const selectedId = top && (top.type === 'item' || top.type === 'reviews' || top.type === 'avail') ? top.id : null;
  for (const row of root.querySelectorAll('.search-pane .row.selected')) row.classList.remove('selected');
  if (selectedId) {
    for (const row of root.querySelectorAll('.search-pane .row')) {
      if (row.dataset.itemId === selectedId) row.classList.add('selected');
    }
  }
}

function renderDetail({ force = false } = {}) {
  markSelectedRows();
  const top = app.stack[app.stack.length - 1];
  const canGoBack = app.stack.length > 1;
  root.classList.toggle('has-detail', !!top);
  document.documentElement.classList.toggle('detail-open', !!top);
  updateDocumentTitle();

  const signature = top ? `${top.type}:${top.id}:${canGoBack}:${lang()}` : `welcome:${lang()}`;
  if (!force && renderedDetail === signature) return;
  // On phones, keep the old content while the panel slides away.
  if (!top && !DESKTOP.matches) {
    renderedDetail = null;
    return;
  }
  const isNewEntry = renderedDetail?.split(':').slice(0, 2).join(':') !== signature.split(':').slice(0, 2).join(':');
  renderedDetail = signature;
  const token = ++detailToken;

  if (!top) {
    replaceChildren(refs.detailScroll, V.welcomeCard(ctx));
    return;
  }

  const show = (content) => {
    if (token !== detailToken) return;
    const scrollTop = refs.detailScroll.scrollTop;
    replaceChildren(refs.detailScroll, V.detailToolbar(ctx, { canGoBack }), content);
    refs.detailScroll.scrollTop = isNewEntry ? 0 : scrollTop;
    updateDocumentTitle();
  };
  const failed = (retry) => show(V.errorBox(t('somethingWrong'), retry));
  const loading = () => show(h('div', { class: 'detail-body' }, V.spinner()));

  if (isNewEntry) {
    refs.detailScroll.scrollTop = 0;
    refs.detailScroll.focus({ preventScroll: true });
  }

  const retry = () => renderDetail({ force: true });

  switch (top.type) {
    case 'item':
    case 'reviews':
    case 'avail': {
      const cachedItem = itemCache.get(top.id);
      if (!cachedItem) loading();
      resolveItem(top).then((item) => {
        if (token !== detailToken) return;
        if (!item) return show(V.notFoundView());
        if (top.type === 'item') return show(V.itemView(ctx, item));
        if (top.type === 'reviews') {
          const cached = reviewsCache.get(item.id);
          if (cached) return show(V.reviewsView(ctx, item, cached));
          loading();
          return api.getReviews(item.id).then((data) => {
            lruSet(reviewsCache, item.id, data, 30);
            show(V.reviewsView(ctx, item, data));
          }).catch(() => failed(retry));
        }
        const cached = availabilityCache.get(item.id);
        if (cached) return show(V.availabilityView(ctx, item, cached));
        loading();
        return api.getAvailability(item.id).then((data) => {
          lruSet(availabilityCache, item.id, data, 30);
          show(V.availabilityView(ctx, item, data));
        }).catch(() => failed(retry));
      }).catch(() => failed(retry));
      break;
    }
    case 'venue': {
      const venue = venueCache.get(top.id);
      const draw = () => {
        if (token !== detailToken) return;
        const v = venueCache.get(top.id);
        const state = venueStates.get(top.id);
        show(V.venueView(ctx, v, state, state.sort));
      };
      venueRedraw = { id: top.id, draw };
      if (venue) {
        if (!venueStates.has(top.id)) loadVenueItems(top.id, {});
        draw();
      } else {
        loading();
        api.getVenue(top.id, { lang: lang() }).then((data) => {
          lruSet(venueCache, top.id, data, 30);
          if (!venueStates.has(top.id)) loadVenueItems(top.id, {});
          draw();
        }).catch((error) => {
          if (error.status === 404 || error.status === 422) show(V.notFoundView());
          else failed(retry);
        });
      }
      break;
    }
    case 'cat': {
      if (!app.index) {
        loading();
        break;
      }
      const category = app.index.byId.get(top.id);
      if (!category) {
        show(V.notFoundView());
        break;
      }
      const wikiKey = `${category.id}:${lang()}`;
      let wiki = wikiCache.get(wikiKey);
      const wikipediaUrl = V.wikipediaUrl(category.wikipedia_url);
      if (!wiki && wikipediaUrl) {
        wiki = { loading: true };
        wikiCache.set(wikiKey, wiki);
        loadWikipedia(wikipediaUrl, lang()).then((result) => {
          wikiCache.set(wikiKey, result);
        }).catch(() => {
          wikiCache.set(wikiKey, { error: true });
        }).finally(() => {
          const now = app.stack[app.stack.length - 1];
          if (now?.type === 'cat' && now.id === category.id) renderDetail({ force: true });
        });
      }
      show(V.categoryView(ctx, category, wiki));
      break;
    }
    default:
      show(V.notFoundView());
  }
}

let venueRedraw = null;

function redrawVenue(id) {
  const top = app.stack[app.stack.length - 1];
  if (top?.type === 'venue' && top.id === id && venueRedraw?.id === id && venueCache.has(id)) venueRedraw.draw();
}

function loadVenueItems(id, { sort, more = false, reload = false }) {
  let state = venueStates.get(id);
  if (!state) {
    state = { sort: 'main_rating', items: [], page: 0, pageCount: 0, loading: false, error: null, menuCountries: null, token: 0 };
    venueStates.set(id, state);
  }
  if (sort && sort !== state.sort) {
    state.sort = sort;
    state.items = [];
    state.page = 0;
    state.pageCount = 0;
  }
  const page = more ? state.page + 1 : 0;
  if (!more && !reload && state.items.length && !sort) return;
  state.loading = true;
  state.error = null;
  const token = ++state.token;
  redrawVenue(id);
  const venue = venueCache.get(id);
  const itemType = venue?.type === 'retail' ? 'retail' : 'restaurant';
  api.searchItems({ itemType, categoryIds: [], query: '', sort: state.sort, page, venueId: id }, { lang: lang() })
    .then((response) => {
      if (token !== state.token) return;
      const items = response.items || [];
      cacheItems(items);
      state.items = more ? [...state.items, ...items] : items;
      state.page = page;
      state.pageCount = response.page_count || 0;
      state.loading = false;
      if (!state.menuCountries) state.menuCountries = menuCountriesFor(state.items);
      redrawVenue(id);
    })
    .catch(() => {
      if (token !== state.token) return;
      state.loading = false;
      state.error = true;
      redrawVenue(id);
    });
}

function menuCountriesFor(items) {
  if (!app.index || !app.countries.length) return null;
  const byId = new Map();
  for (const item of items) {
    const category = app.index.byId.get(item.category_id);
    const country = category ? S.categoryCountry(category, app.countries) : null;
    if (country) byId.set(country.id, country);
  }
  const collator = new Intl.Collator(lang());
  return [...byId.values()].sort((a, b) => collator.compare(a.name, b.name));
}

/** Finds an item for a deep link: cache, then the venue's items, then a name search. */
async function resolveItem(entry) {
  if (itemCache.has(entry.id)) return itemCache.get(entry.id);
  const find = (response) => (response.items || []).find((i) => i.id === entry.id) || null;
  const types = app.tab === 'retail' ? ['retail', 'restaurant'] : ['restaurant', 'retail'];
  if (entry.v) {
    for (const itemType of types) {
      for (let page = 0; page < 5; page++) {
        const response = await api.searchItems({ itemType, categoryIds: [], query: '', sort: 'alphabetical', page, venueId: entry.v }, { lang: lang() });
        cacheItems(response.items || []);
        const hit = find(response);
        if (hit) return hit;
        if (page + 1 >= (response.page_count || 0)) break;
      }
    }
  }
  if (entry.n) {
    for (const itemType of types) {
      const response = await api.searchItems({ itemType, categoryIds: [], query: entry.n, sort: 'main_rating', page: 0 }, { lang: lang() });
      cacheItems(response.items || []);
      const hit = find(response);
      if (hit) return hit;
    }
  }
  return null;
}

// ---------------------------------------------------------------- Wikipedia

async function loadWikipedia(wikipediaUrl, language) {
  const url = new URL(wikipediaUrl);
  const sourceLang = url.hostname.split('.')[0];
  const sourceTitle = decodeURIComponent(url.pathname.replace(/^\/wiki\//, '')).replace(/_/g, ' ');
  const api = (host, params) => fetch(`https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));

  let targetLang = sourceLang;
  let targetTitle = sourceTitle;
  if (language !== sourceLang) {
    try {
      const links = await api(url.hostname, { action: 'query', prop: 'langlinks', titles: sourceTitle, lllang: language, redirects: '1' });
      const link = links.query?.pages?.[0]?.langlinks?.[0];
      if (link?.title) {
        targetLang = language;
        targetTitle = link.title;
      }
    } catch { /* fall back to the original page */ }
  }
  const host = `${targetLang}.wikipedia.org`;
  const data = await api(host, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', titles: targetTitle, redirects: '1' });
  const extract = data.query?.pages?.[0]?.extract || '';
  const paragraphs = extract.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  return {
    paragraphs,
    lang: targetLang,
    url: `https://${host}/wiki/${encodeURIComponent(targetTitle.replace(/ /g, '_'))}`,
  };
}

// ---------------------------------------------------------------- Startup

function renderAll() {
  renderSearchChrome();
  rowsSignature = null;
  renderResults();
  renderDetail({ force: true });
}

function start() {
  if (EMBEDDED) {
    // The page's language, not the visitor's last choice: /fi/ is always Finnish.
    applyLanguage(LANGUAGES.includes(root.dataset.lang) ? root.dataset.lang : 'en');
    app.langExplicit = false;
  } else {
    applyLanguage(detectLanguage());
    app.langExplicit = new URLSearchParams(location.search).has('lang') || (() => {
      try { return !!localStorage.getItem('ss.lang'); } catch { return false; }
    })();
  }

  const { search, entry } = parseUrl();
  app.tab = search.tab;
  app.search[search.tab] = search;
  app.stack = Array.isArray(history.state?.stack) ? history.state.stack : (entry ? [entry] : []);
  // Embedded, keep the URL as it is: a home page may have been opened at #guides or #faq.
  if (EMBEDDED) history.replaceState({ stack: app.stack }, '', location.href);
  else commit('replace');

  buildShell();
  renderAll();
  loadReferenceData();
  runSearch();
  // A shared home-page link such as /?c=… or /?item=… is about the app, so start there.
  if (EMBEDDED && (entry || hasConditions(search)) && !location.hash) root.scrollIntoView({ behavior: 'instant' });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && app.stack.length && document.activeElement !== refs.input) ctx.act.closeDetail();
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      refs.input.focus();
    }
  });
  DESKTOP.addEventListener('change', () => renderDetail({ force: true }));
}

start();
