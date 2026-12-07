// Search logic ported from the iOS app (HomeHeaderViewModel and FilterProviding).
// Pure functions only, so they can be tested in Node.

export const CATEGORY_LIMIT = 100;
// The API rejects longer search text (422).
export const QUERY_LIMIT = 200;
const CATEGORY_SUGGESTION_LIMIT = 20;
const COUNTRY_SUGGESTION_LIMIT = 10;
const OTHER_LANGUAGE_MULTIPLIER = 0.8;
const DEFAULT_COUNTRY_ORDER = { JP: 1, FI: 2, KR: 3, CN: 4 };
const JAPAN = 'JP';

// ---------------------------------------------------------------- Text

export function normalized(text) {
  return (text || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

export function levenshtein(a, b) {
  const s = Array.from(a);
  const t = Array.from(b);
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let previous = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 0; i < s.length; i++) {
    const current = [i + 1];
    for (let j = 0; j < t.length; j++) {
      current[j + 1] = s[i] === t[j]
        ? previous[j]
        : Math.min(previous[j], previous[j + 1], current[j]) + 1;
    }
    previous = current;
  }
  return previous[t.length];
}

/** 1 for identical strings, 0 for completely different ones. */
export function distanceScore(a, b) {
  const longest = Math.max(Array.from(a).length, Array.from(b).length);
  if (longest === 0) return 1;
  return 1 - levenshtein(a, b) / longest;
}

const HIRAGANA = /[ぁ-ゟ]/u;

export function katakanaToHiragana(text) {
  return text.replace(/[ァ-ヶ]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

// ---------------------------------------------------------------- Categories

export function translatedName(category, language) {
  const names = category.translated_names || [];
  return (
    names.find((n) => n.language_id === language)?.text ??
    names.find((n) => n.language_id === 'en')?.text ??
    names[0]?.text ??
    ''
  );
}

/** Category country ids, with the API's ["None"] treated as no country. */
export function categoryCountryIds(category) {
  return (category?.country_ids || []).filter((id) => id && id !== 'None');
}

export function isJapanese(category) {
  return categoryCountryIds(category).includes(JAPAN);
}

/**
 * Builds lookups over the /categories payload for one UI language.
 * `ordered` is every category sorted by localized name, like the app's orderedCategories.
 */
export function buildCategoryIndex(categories, language) {
  const byId = new Map();
  const childrenByParent = new Map();
  const nameById = new Map();
  for (const category of categories) {
    byId.set(category.id, category);
    nameById.set(category.id, translatedName(category, language));
  }
  const collator = new Intl.Collator(language);
  const ordered = [...categories].sort((a, b) => collator.compare(nameById.get(a.id), nameById.get(b.id)));
  for (const category of ordered) {
    if (!category.parent_id) continue;
    if (!childrenByParent.has(category.parent_id)) childrenByParent.set(category.parent_id, []);
    childrenByParent.get(category.parent_id).push(category);
  }
  return {
    byId,
    ordered,
    language,
    name: (id) => nameById.get(id) ?? '',
    children: (id) => childrenByParent.get(id) || [],
  };
}

/** All descendants of a category, breadth-first, capped at `limit`. */
export function descendants(index, categoryId, limit = CATEGORY_LIMIT) {
  const result = [];
  const queue = [...index.children(categoryId)];
  const seen = new Set([categoryId]);
  while (queue.length && result.length < limit) {
    const next = queue.shift();
    if (seen.has(next.id)) continue;
    seen.add(next.id);
    result.push(next);
    queue.push(...index.children(next.id));
  }
  return result;
}

/** Descendants used for suggestions and search (restaurant tab: restaurant categories only). */
export function selectedCategoryChildren(index, state) {
  if (!state.category || !index.byId.has(state.category)) return null;
  const children = descendants(index, state.category);
  return state.tab === 'restaurant' ? children.filter((c) => c.type === 'restaurant') : children;
}

/**
 * Category ids to send with an item search.
 * Returns null when the search can't match anything (a country with no categories).
 */
export function makeSearchCategoryIds(index, state) {
  const children = selectedCategoryChildren(index, state) || [];
  let ids;
  if (state.category && !state.country) {
    ids = [state.category, ...children.map((c) => c.id)];
  } else if (!state.category && state.country) {
    ids = index.ordered.filter((c) => categoryCountryIds(c).includes(state.country)).map((c) => c.id);
    if (!ids.length) return null;
  } else if (state.category && state.country) {
    const selected = index.byId.get(state.category);
    ids = [selected, ...children]
      .filter((c) => c && categoryCountryIds(c).includes(state.country))
      .map((c) => c.id);
  } else {
    ids = [];
  }
  return [...new Set(ids)].slice(0, CATEGORY_LIMIT);
}

function rankCategoriesByText(categories, searchText, language) {
  const normalizedQuery = normalized(searchText);
  const hasHiragana = HIRAGANA.test(searchText);
  const scored = [];
  for (const category of categories) {
    const names = category.translated_names || [];
    let best = null;
    const japaneseName = hasHiragana ? names.find((n) => n.language_id === 'ja') : null;
    if (japaneseName) {
      const score = Math.max(
        distanceScore(normalized(japaneseName.text), normalizedQuery),
        distanceScore(normalized(katakanaToHiragana(japaneseName.text)), normalizedQuery),
      );
      best = { name: japaneseName.text, score };
    } else {
      for (const n of names) {
        let score = distanceScore(normalized(n.text), normalizedQuery);
        if (n.language_id !== language) score *= OTHER_LANGUAGE_MULTIPLIER;
        if (!best || score > best.score) best = { name: n.text, score };
      }
    }
    if (!best) continue;
    const localized = normalized(translatedName(category, language));
    scored.push({ category, label: best.name, score: best.score, contains: localized.includes(normalizedQuery) });
  }
  scored.sort((a, b) => (a.contains !== b.contains ? (a.contains ? -1 : 1) : b.score - a.score));
  return scored;
}

/** Stable sort by a numeric key. */
function sortBy(list, key) {
  return list
    .map((value, i) => ({ value, i, k: key(value) }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((x) => x.value);
}

function historyRank(history) {
  const rank = new Map();
  history.forEach((id, i) => { if (!rank.has(id)) rank.set(id, i); });
  return (id) => (rank.has(id) ? rank.get(id) : 999);
}

/**
 * Category pills to suggest. Returns [{id, label}], at most 20.
 * `history` is the list of past category picks, newest first.
 */
export function suggestedCategories(index, state, history = []) {
  const text = state.query.trim();
  const rank = historyRank(history);
  let list;
  const children = selectedCategoryChildren(index, state);
  if (state.category && children) {
    list = sortBy(children, (c) => (isJapanese(c) ? 0 : 1));
    list = sortBy(list, (c) => (c.parent_id === state.category ? 0 : 1));
  } else {
    list = index.ordered;
  }
  if (state.tab === 'restaurant') list = list.filter((c) => c.type === 'restaurant');
  list = sortBy(list, (c) => rank(c.id));

  const inCountry = (c) => categoryCountryIds(c).includes(state.country);
  if (state.category && !state.country) {
    // keep everything
  } else if (!state.category && state.country) {
    list = text ? sortBy(list, (c) => (inCountry(c) ? 0 : 1)) : list.filter(inCountry);
  } else if (state.category && state.country) {
    list = list.filter(inCountry);
  } else if (!text) {
    list = list.filter((c) => isJapanese(c) || rank(c.id) !== 999);
  }

  if (!text) {
    return list.slice(0, CATEGORY_SUGGESTION_LIMIT).map((c) => ({ id: c.id, label: index.name(c.id) }));
  }
  return rankCategoriesByText(list, text, index.language)
    .slice(0, CATEGORY_SUGGESTION_LIMIT)
    .map((r) => ({ id: r.category.id, label: r.label }));
}

/**
 * Country-of-origin pills to suggest. Returns [{id, label}], at most 10.
 * `countries` is the /countries list; `history` is past country picks, newest first.
 */
export function suggestedCountries(index, countries, state, history = []) {
  if (state.country) return [];
  const forCategories = countries.filter((c) => c.enabled_for_categories);
  if (forCategories.length < 2) return [];
  let list = forCategories;
  const children = selectedCategoryChildren(index, state);
  if (children) {
    const ids = new Set(children.flatMap(categoryCountryIds));
    list = ids.size > 1 ? list.filter((c) => ids.has(c.id)) : [];
  }
  list = sortBy(list, (c) => DEFAULT_COUNTRY_ORDER[c.id] ?? 999);
  const rank = historyRank(history);
  list = sortBy(list, (c) => rank(c.id));
  const text = state.query.trim().toLowerCase();
  if (text) list = list.filter((c) => c.name.toLowerCase().includes(text));
  return list.slice(0, COUNTRY_SUGGESTION_LIMIT).map((c) => ({ id: c.id, label: c.adjective }));
}

/** Origin country of a category: the first country in the country list that the category lists. */
export function categoryCountry(category, countries) {
  const ids = categoryCountryIds(category);
  if (!ids.length) return null;
  return countries.find((c) => ids.includes(c.id)) ?? null;
}

/** Records a pick: newest first, no duplicates, capped. */
export function pushHistory(history, id, cap = 20) {
  return [id, ...history.filter((x) => x !== id)].slice(0, cap);
}

// ---------------------------------------------------------------- Formatting

export function preciseClean(value) {
  return value.toFixed(1);
}

/** 8 → "8", 8.5 → "8.5" (like the app's Double.clean). */
export function clean(value) {
  return String(value);
}

export function formatDistance(meters) {
  if (meters === null || meters === undefined) return null;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${Math.round(meters / 1000)} km`;
}

/** Nope below 2, Maybe below 6, Yeah from 6 up. */
export function ratingLevel(value) {
  if (value === null || value === undefined) return 'unknown';
  if (value < 2) return 'nope';
  if (value < 6) return 'maybe';
  return 'yeah';
}

export function sizeLevel(value) {
  if (value < 5) return 'small';
  if (value === 5) return 'medium';
  return 'big';
}
