// Savory Scores API client. Every call here works without a token.

const IS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
// Locally, a dev proxy forwards /api/* to production (production CORS only allows GitHub Pages).
export const API_BASE = IS_LOCAL ? '/api' : 'https://savory-scores-api.lm.r.appspot.com';
export const APP_COUNTRY = 'FI';

const CACHE_VERSION = 1;
const CACHE_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, lang, signal } = {}) {
  const headers = {};
  if (lang) headers['Accept-Language'] = lang;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(navigator.onLine === false ? 'Offline' : 'Network error', 0);
  }
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const json = await response.json();
      if (typeof json?.detail === 'string') detail = json.detail;
    } catch { /* not JSON */ }
    throw new ApiError(detail, response.status);
  }
  return response.json();
}

function readCache(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed.v === CACHE_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ v: CACHE_VERSION, at: Date.now(), data }));
  } catch { /* quota or private mode: fine, just no cache */ }
}

/**
 * Stale-while-revalidate for reference data (/categories, /countries).
 * Calls onData with the cached copy at once (if any), and again with fresh data
 * when the cache is old or missing. Resolves once some data has been delivered.
 */
function cachedReference(path, lang, onData) {
  const key = `ss.cache.${path}.${lang}`;
  const cached = readCache(key);
  const refresh = request(path, { lang }).then((data) => {
    writeCache(key, data);
    return data;
  });
  if (cached) {
    if (Date.now() - cached.at > CACHE_MAX_AGE_MS) {
      refresh.then((data) => onData(data, true)).catch(() => {});
    } else {
      refresh.catch(() => {});
    }
    onData(cached.data, false);
    return Promise.resolve(cached.data);
  }
  return refresh.then((data) => {
    onData(data, false);
    return data;
  });
}

export function loadCategories(lang, onData) {
  return cachedReference('/categories', lang, onData);
}

export function loadCountries(lang, onData) {
  return cachedReference('/countries', lang, onData);
}

export function searchItems(params, { lang, signal }) {
  return request('/items/search', {
    method: 'POST',
    lang,
    signal,
    body: {
      category_ids: params.categoryIds ?? [],
      country_id: APP_COUNTRY,
      item_type: params.itemType,
      lat: params.lat ?? null,
      lon: params.lon ?? null,
      query: params.query ?? '',
      page: params.page ?? 0,
      review_type: 'all',
      sort_type: params.sort,
      venue_id: params.venueId ?? null,
    },
  });
}

export function searchTopVenue(params, { lang, signal }) {
  return request('/venues/search', {
    method: 'POST',
    lang,
    signal,
    body: {
      category_ids: [],
      country_id: APP_COUNTRY,
      include_address: false,
      item_type: params.itemType,
      lat: params.lat ?? null,
      limit: 1,
      lon: params.lon ?? null,
      query: params.query,
      review_type: 'all',
      sort_type: params.sort,
    },
  }).then((json) => json.venues?.[0] ?? null);
}

export function getReviews(itemId, { signal } = {}) {
  return request(`/items/${encodeURIComponent(itemId)}/reviews`, { signal });
}

export function getAvailability(itemId, { signal } = {}) {
  return request(`/items/${encodeURIComponent(itemId)}/availability?country_id=${APP_COUNTRY}`, { signal });
}

export function getVenue(venueId, { lang, signal }) {
  return request(`/venues/id/${encodeURIComponent(venueId)}`, { lang, signal });
}
