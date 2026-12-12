// View builders. Each function returns DOM; state lives in main.js and reaches here through `ctx`.
import { h } from './dom.js';
import { icon } from './icons.js';
import { t, lang, formatDate, formatList, APP_STORE_URL } from './i18n.js';
import { blurhashToDataURL } from './blurhash.js';
import { mainRating, authenticityRating, unknownRating, originCountryIndicator, sizeRating, flag } from './gauges.js';
import { categoryCountry, formatDistance } from './search.js';
import { APP_COUNTRY } from './api.js';
import { siteUrl, guideForCategory } from './guides.js';

const BASE = new URL('..', import.meta.url); // the app/ folder
const asset = (path) => new URL(path, BASE).href;

// ---------------------------------------------------------------- Small parts

export function photoBox(photo, { className, alt = '', full = false, eager = false } = {}) {
  const box = h('div', { class: ['photo', className] });
  const placeholder = blurhashToDataURL(photo?.blur_hash);
  if (placeholder) box.style.backgroundImage = `url("${placeholder}")`;
  const src = full ? photo?.url || photo?.thumbnail_a_url : photo?.thumbnail_a_url || photo?.url;
  if (src) {
    const img = h('img', { alt, decoding: 'async', loading: eager ? 'eager' : 'lazy' });
    img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
    img.addEventListener('error', () => img.remove(), { once: true });
    img.src = src;
    if (img.complete && img.naturalWidth) img.classList.add('loaded');
    box.append(img);
  }
  return box;
}

function placeholderBox(type) {
  return h('div', { class: 'photo photo-placeholder' }, icon(type === 'retail' ? 'basket' : 'forkKnife', { size: 28, strokeWidth: 1.6 }));
}

export function pill(label, { onClick, small = false, title, className } = {}) {
  return h('button', { type: 'button', class: ['pill', small && 'pill-small', className], title: title || null, onClick }, label);
}

export function linkButton(label, { href, onClick, iconName, trailingArrow = false, className } = {}) {
  return h('a', {
    class: ['link-button', className],
    href: href || '#',
    onClick: (event) => {
      if (!onClick || event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1) return;
      event.preventDefault();
      onClick(event);
    },
  }, iconName ? icon(iconName, { size: 18 }) : null, h('span', null, label), trailingArrow ? h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→') : null);
}

export function spinner(label = '') {
  return h('div', { class: 'spinner-wrap', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'spinner' }), label ? h('span', { class: 'visually-hidden' }, label) : null);
}

export function errorBox(message, onRetry) {
  return h('div', { class: 'error-box' },
    icon('warning', { size: 28 }),
    h('p', null, message),
    onRetry ? h('button', { type: 'button', class: 'button-secondary', onClick: onRetry }, t('retry')) : null);
}

/** A link to a guide on the website (from guides.js), or null. */
export function guideLink(guide) {
  return guide ? linkButton(t('guideLink', guide.name), { href: guide.href, iconName: 'guide' }) : null;
}

export function sectionTitle(text, iconName) {
  return h('div', { class: 'section-title' }, iconName ? icon(iconName, { size: 18 }) : null, h('span', null, text));
}

export function appStoreBadge(className) {
  return h('a', { class: ['badge-link', className], href: APP_STORE_URL, target: '_blank', rel: 'noopener' },
    h('img', { src: asset('../app_store_badge_en.svg'), alt: t('appStoreBadgeAlt'), width: 120, height: 40 }));
}

export function languageSwitcher(ctx, className) {
  const options = [['en', 'English'], ['fi', 'Suomi'], ['ja', '日本語']];
  return h('div', { class: ['language-switcher', className], role: 'group', 'aria-label': t('language') },
    options.map(([code, name]) => h('button', {
      type: 'button',
      lang: code,
      class: ['lang-option', code === lang() && 'active'],
      'aria-pressed': code === lang() ? 'true' : 'false',
      onClick: () => ctx.act.setLanguage(code),
    }, name)));
}

/** A blue-label menu button backed by a native <select>, so phones get their own picker. */
export function sortMenu(options, current, onChange, { noLocation = false } = {}) {
  const active = options.find((o) => o.value === current) || options[0];
  const iconName = noLocation && active.value === 'distance' ? 'locationSlash' : active.icon;
  const select = h('select', { class: 'menu-select', 'aria-label': t('sortBy'), onChange: (e) => onChange(e.target.value) },
    options.map((o) => h('option', { value: o.value, selected: o.value === active.value }, o.label)));
  return h('label', { class: 'menu-button' },
    icon(iconName, { size: 18 }),
    h('span', null, active.label),
    icon('chevronDown', { size: 16, className: 'menu-chevron' }),
    select);
}

export const SORT_OPTIONS = {
  restaurant: () => [
    { value: 'main_rating', label: t('sort_main_rating'), icon: 'trophy' },
    { value: 'authenticity', label: t('sort_authenticity'), icon: 'globe' },
    { value: 'distance', label: t('sort_distance'), icon: 'location' },
  ],
  retail: () => [
    { value: 'main_rating', label: t('sort_main_rating'), icon: 'trophy' },
    { value: 'authenticity', label: t('sort_authenticity'), icon: 'globe' },
  ],
  venue: () => [
    { value: 'main_rating', label: t('sort_main_rating'), icon: 'trophy' },
    { value: 'authenticity', label: t('sort_authenticity'), icon: 'globe' },
    { value: 'alphabetical', label: t('sort_alphabetical'), icon: 'textSort' },
  ],
};

// ---------------------------------------------------------------- Result row

function rowGauge(ctx, item, sort, country) {
  const scores = item.scores_info || {};
  if (sort === 'authenticity') {
    if (country && scores.avg_authenticity !== null && scores.avg_authenticity !== undefined) {
      return authenticityRating(scores.avg_authenticity, country);
    }
    if (country && country.id === APP_COUNTRY) return originCountryIndicator(country);
    return unknownRating();
  }
  if (scores.avg_main_rating !== null && scores.avg_main_rating !== undefined) return mainRating(scores.avg_main_rating);
  return unknownRating();
}

export function placeName(item) {
  const venue = item.venue_info;
  if (!venue) return null;
  return venue.franchise_name ?? venue.venue_location_name ?? null;
}

/**
 * One search result. options: sort, selectedCategoryId, showPlaceholder, showPlaceName.
 */
export function resultRow(ctx, item, { sort, selectedCategoryId = null, showPlaceholder = true, showPlaceName = true }) {
  const category = ctx.app.index?.byId.get(item.category_id);
  const country = category ? categoryCountry(category, ctx.app.countries) : null;
  const place = showPlaceName ? placeName(item) : null;
  const distance = sort === 'distance' ? formatDistance(item.distance) : null;
  const nameLonger = item.name.length > (place?.length ?? 0);
  const nameLines = distance ? (place ? 1 : 2) : (nameLonger ? 2 : 1);
  const placeLines = distance ? 1 : (nameLonger ? 1 : 2);
  const entry = ctx.itemEntry(item);
  const categoryName = category ? ctx.app.index.name(category.id) : null;

  let photo = null;
  if (item.photo) photo = photoBox(item.photo, { className: 'row-photo', alt: '' });
  else if (showPlaceholder) photo = placeholderBox(item.type);

  return h('div', { class: 'row', dataset: { itemId: item.id } },
    h('div', { class: 'row-main' },
      h('div', { class: 'row-top' },
        h('div', { class: 'row-texts' },
          h('a', {
            class: 'row-link',
            href: ctx.hrefFor(entry),
            onClick: (event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.button === 1) return;
              event.preventDefault();
              ctx.act.openDetail(entry);
            },
          }, h('span', { class: ['row-name', `clamp-${nameLines}`] }, item.name)),
          place ? h('span', { class: ['row-place', `clamp-${placeLines}`] }, place) : null,
          distance ? h('span', { class: 'row-distance' }, distance) : null),
        h('div', { class: 'row-gauge' }, rowGauge(ctx, item, sort, country))),
      h('div', { class: 'row-bottom' },
        categoryName && category.id !== selectedCategoryId
          ? pill(categoryName, { small: true, className: 'row-category', onClick: () => ctx.act.openDetail({ type: 'cat', id: category.id }) })
          : null)),
    photo);
}

export function resultList(ctx, items, options) {
  const anyPhoto = items.some((item) => item.photo);
  return h('div', { class: 'rows' }, items.map((item) => resultRow(ctx, item, { ...options, showPlaceholder: anyPhoto })));
}

// ---------------------------------------------------------------- Detail chrome

export function detailToolbar(ctx, { canGoBack }) {
  return h('div', { class: 'detail-toolbar' },
    canGoBack
      ? h('button', { type: 'button', class: 'round-button', 'aria-label': t('back'), title: t('back'), onClick: () => ctx.act.back() }, icon('chevronLeft', { size: 20 }))
      : h('span'),
    h('button', { type: 'button', class: 'round-button', 'aria-label': t('close'), title: t('close'), onClick: () => ctx.act.closeDetail() }, icon('xmark', { size: 18 })));
}

// ---------------------------------------------------------------- Item

export function itemView(ctx, item) {
  const category = ctx.app.index?.byId.get(item.category_id);
  const country = category ? categoryCountry(category, ctx.app.countries) : null;
  const scores = item.scores_info || {};
  const place = placeName(item);
  const itemEntry = ctx.itemEntry(item);

  const ratingRows = [];
  if (country && scores.avg_authenticity !== null && scores.avg_authenticity !== undefined) {
    ratingRows.push(authenticityRating(scores.avg_authenticity, country, { label: t('averageAuthenticity'), layout: 'horizontal' }));
  }
  if (scores.avg_main_rating !== null && scores.avg_main_rating !== undefined) {
    ratingRows.push(mainRating(scores.avg_main_rating, { label: t('averageScore'), layout: 'horizontal' }));
  }

  const venueEntry = item.venue_info?.venue_id ? { type: 'venue', id: item.venue_info.venue_id } : null;
  const availEntry = { ...itemEntry, type: 'avail' };
  const reviewsEntry = { ...itemEntry, type: 'reviews' };

  return h('article', { class: 'detail item-view' },
    h('div', { class: 'detail-body' },
      item.photo ? photoBox(item.photo, { className: 'item-photo', alt: item.name, full: true, eager: true }) : null,
      item.photo ? h('p', { class: 'photo-note' }, t('photoPermission')) : null,
      h('h1', { class: 'title' }, item.name),
      item.type === 'retail'
        ? linkButton(t('checkStoreInfo'), { href: ctx.hrefFor(availEntry), onClick: () => ctx.act.openDetail(availEntry), trailingArrow: true, className: 'place-link' })
        : (place && venueEntry
          ? linkButton(place, { href: ctx.hrefFor(venueEntry), onClick: () => ctx.act.openDetail(venueEntry), trailingArrow: true, className: 'place-link bold' })
          : null),
      category
        ? h('div', { class: 'flow' }, pill(ctx.app.index.name(category.id), { className: 'pill-caption', onClick: () => ctx.act.openDetail({ type: 'cat', id: category.id }) }))
        : null,
      ratingRows.length ? h('div', { class: 'rating-rows' }, ratingRows) : null,
      linkButton(`💬 ${t('showAllReviews')}`, { href: ctx.hrefFor(reviewsEntry), onClick: () => ctx.act.openDetail(reviewsEntry), className: 'reviews-link' })));
}

// ---------------------------------------------------------------- Reviews

function ratingDefinition(ctx, ratingId) {
  return ctx.app.allRatings.find((r) => r.id === ratingId) || null;
}

export function reviewsView(ctx, item, data) {
  const category = ctx.app.index?.byId.get(item.category_id);
  const country = category ? categoryCountry(category, ctx.app.countries) : null;
  const ratingByType = (type) => ctx.app.allRatings.find((r) => r.type === type);
  const authName = ratingByType('authenticity')?.name || t('sort_authenticity');
  const sizeName = ratingByType('size')?.name || '';

  const averages = (data.scores_info || [])
    .map((info) => ({ info, def: ratingDefinition(ctx, info.rating_id) }))
    .filter(({ info, def }) => def && info.avg !== null && info.avg !== undefined)
    .sort((a, b) => ['main', 'authenticity', 'size'].indexOf(a.def.type) - ['main', 'authenticity', 'size'].indexOf(b.def.type))
    .map(({ info, def }) => {
      if (def.type === 'main') return mainRating(info.avg, { label: def.name, layout: 'horizontal' });
      if (def.type === 'authenticity' && country) return authenticityRating(info.avg, country, { label: def.name, layout: 'horizontal' });
      if (def.type === 'size') return sizeRating(info.avg, def.name);
      return null;
    })
    .filter(Boolean);

  const reviews = data.reviews || [];
  const cards = reviews.map((review) => {
    const s = review.scores_info || {};
    const date = formatDate(review.date?.datetime_in_utc_with_z_suffix);
    const scoreViews = [];
    if (s.main_rating_value !== null && s.main_rating_value !== undefined) {
      scoreViews.push(mainRating(s.main_rating_value, { label: t('score'), precise: false, layout: 'horizontal' }));
    }
    if (country && s.authenticity_value !== null && s.authenticity_value !== undefined) {
      scoreViews.push(authenticityRating(s.authenticity_value, country, { label: authName, precise: false, layout: 'horizontal' }));
    }
    if (s.size_value !== null && s.size_value !== undefined) scoreViews.push(sizeRating(s.size_value, sizeName));
    const firstPhoto = review.photos?.[0];
    return h('section', { class: 'review-card' },
      firstPhoto ? photoBox(firstPhoto, { className: 'review-photo', alt: '', full: true }) : null,
      h('h3', { class: 'review-title' }, t('reviewOn', date)),
      review.comment ? h('p', { class: 'review-comment' }, review.comment) : null,
      scoreViews.length ? h('div', { class: 'review-scores' }, scoreViews) : null);
  });

  return h('article', { class: 'detail reviews-view' },
    h('div', { class: 'detail-body' },
      h('h1', { class: 'title' }, t('allReviews')),
      h('p', { class: 'subtitle' }, item.name),
      averages.length ? h('div', { class: 'averages' }, h('h2', { class: 'headline' }, t('averageScores')), h('div', { class: 'rating-rows' }, averages)) : null,
      cards.length ? h('div', { class: 'review-cards' }, cards) : (averages.length ? null : h('p', { class: 'empty-note' }, t('noReviews'))),
      reviews.some((r) => r.photos?.length) ? h('p', { class: 'photo-note' }, t('photoPermission')) : null));
}

// ---------------------------------------------------------------- Venue

function localized(list, language) {
  return list?.find((x) => x.language_id === language)?.text ?? list?.find((x) => x.language_id === 'en')?.text ?? list?.[0]?.text ?? '';
}

export function venueTitle(venue) {
  return venue.franchise_name || localized(venue.locations?.[0]?.localized_names, lang());
}

function mapsUrl(name, address, lat, lon) {
  const isApple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  if (isApple) {
    const params = new URLSearchParams();
    if (name) params.set('q', name);
    if (address) params.set('address', address);
    if (lat !== null && lat !== undefined && lon !== null && lon !== undefined) params.set('ll', `${lat},${lon}`);
    return `https://maps.apple.com/?${params}`;
  }
  const query = [name, address].filter(Boolean).join(', ') || `${lat},${lon}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function locationDetails(location, { showName = false } = {}) {
  const name = localized(location.localized_names, lang());
  const address = localized(location.localized_addresses, lang());
  return h('div', { class: 'location' },
    showName ? h('h3', { class: 'location-name' }, name) : null,
    address ? h('div', { class: 'location-line' }, h('span', { class: 'location-label' }, t('address')), h('span', null, address)) : null,
    h('div', { class: 'location-links' },
      location.website_url && /^https?:\/\//i.test(location.website_url)
        ? h('a', { class: 'link-button', href: location.website_url, target: '_blank', rel: 'noopener nofollow' }, icon('globe', { size: 18 }), h('span', null, t('website')))
        : null,
      h('a', { class: 'link-button', href: mapsUrl(name, address, location.lat, location.lon), target: '_blank', rel: 'noopener' }, icon('map', { size: 18 }), h('span', null, t('openInMaps')))));
}

/**
 * Venue page. `items` is the loaded result state: {items, pageCount, page, loading, error, menuCountries}.
 */
export function venueView(ctx, venue, results, sort) {
  const title = venueTitle(venue);
  let subtitle = null;
  if (!venue.franchise_name) {
    const appCountryLanguage = ctx.app.countries.find((c) => c.id === (venue.country_id || APP_COUNTRY))?.language_code || 'fi';
    const local = venue.locations?.[0]?.localized_names?.find((n) => n.language_id === appCountryLanguage)?.text;
    if (local && local !== title) subtitle = local;
  }

  const menuCountries = results.menuCountries || [];
  let description = null;
  if (menuCountries.length) {
    const names = formatList(menuCountries.map((c) => c.name));
    const plural = menuCountries.length > 1;
    const key = venue.type === 'restaurant'
      ? (plural ? 'venueRestaurantPlural' : 'venueRestaurantSingular')
      : (plural ? 'venueRetailPlural' : 'venueRetailSingular');
    description = t(key, names);
  }

  const items = results.items || [];
  const summary = [];
  if (sort === 'main_rating') {
    const scores = items.map((i) => i.scores_info?.avg_main_rating).filter((v) => v !== null && v !== undefined);
    if (scores.length) summary.push(mainRating(scores.reduce((a, b) => a + b, 0) / scores.length, { label: t('averageScore'), layout: 'horizontal' }));
  } else if (sort === 'authenticity') {
    for (const country of menuCountries) {
      const scores = items
        .filter((i) => {
          const category = ctx.app.index?.byId.get(i.category_id);
          return category && (category.country_ids || []).includes(country.id);
        })
        .map((i) => i.scores_info?.avg_authenticity)
        .filter((v) => v !== null && v !== undefined);
      if (scores.length) summary.push(authenticityRating(scores.reduce((a, b) => a + b, 0) / scores.length, country, { label: t('averageAuthenticity'), layout: 'horizontal' }));
    }
  }

  const locations = venue.locations || [];
  const listPart = results.error
    ? errorBox(t('somethingWrong'), () => ctx.act.reloadVenueItems())
    : [
      results.loading && !items.length ? spinner() : null,
      items.length ? resultList(ctx, items, { sort, showPlaceName: false }) : null,
      results.page + 1 < results.pageCount
        ? h('div', { class: 'load-more' }, h('button', { type: 'button', class: 'button-secondary', disabled: results.loading, onClick: () => ctx.act.loadMoreVenueItems() }, t('loadMore')))
        : null,
    ];

  return h('article', { class: 'detail venue-view' },
    h('div', { class: 'detail-body' },
      h('h1', { class: 'title' }, title),
      subtitle ? h('p', { class: 'subtitle' }, subtitle) : null,
      description ? h('p', { class: 'description' }, description) : null,
      summary.length ? h('div', { class: 'rating-rows' }, summary) : null,
      h('div', { class: 'condition-row' },
        h('span'),
        sortMenu(SORT_OPTIONS.venue(), sort, (value) => ctx.act.setVenueSort(value))),
      h('div', { class: ['venue-items', results.loading && items.length && 'is-loading'] }, listPart),
      locations.length
        ? h('section', { class: 'locations' },
          locations.length > 1 ? h('h2', { class: 'headline' }, t('locations')) : null,
          locations.map((l) => locationDetails(l, { showName: locations.length > 1 })))
        : null));
}

// ---------------------------------------------------------------- Category details

/**
 * The category's Wikipedia link, or null unless it is an https link to an article on Wikipedia
 * (or Wiktionary), desktop or mobile host. Categories are user-submitted, so this keeps out other
 * sites and javascript: links, both from the link and from loadWikipedia's API requests.
 */
export function wikipediaUrl(url) {
  return typeof url === 'string' && /^https:\/\/[a-z-]+(\.m)?\.(wikipedia|wiktionary)\.org\/wiki\/\S+$/i.test(url) ? url : null;
}

export function categoryView(ctx, category, wiki) {
  const name = ctx.app.index.name(category.id);
  const country = categoryCountry(category, ctx.app.countries);
  const parent = category.parent_id ? ctx.app.index.byId.get(category.parent_id) : null;
  const wikiUrl = wikipediaUrl(category.wikipedia_url);
  let wikiPart;
  if (!wikiUrl) wikiPart = null;
  else if (!wiki || wiki.loading) wikiPart = spinner();
  else if (wiki.error || !wiki.paragraphs?.length) wikiPart = null;
  else {
    wikiPart = h('div', { class: 'wiki', lang: wiki.lang },
      wiki.paragraphs.map((p) => h('p', null, p)));
  }
  return h('article', { class: 'detail category-view' },
    h('div', { class: 'detail-body' },
      h('h1', { class: 'title' }, name),
      country
        ? h('p', { class: 'origin-line' }, `${t('countryOfOriginColon')} `, h('span', { class: 'origin-country' }, country.name, ' ', flag(country, 20)))
        : null,
      wikiPart,
      h('div', { class: 'category-actions' },
        wikiUrl
          // The article shown above (maybe in another language), or the category's own link if none loaded.
          ? h('a', { class: 'link-button', href: (wiki?.paragraphs?.length && wiki.url) || wikiUrl, target: '_blank', rel: 'noopener' }, icon('book', { size: 18 }), h('span', null, t('wikipedia')))
          : null,
        guideLink(guideForCategory(ctx.app.index, category.id)),
        parent
          ? linkButton(t('goToParent'), { href: ctx.hrefFor({ type: 'cat', id: parent.id }), onClick: () => ctx.act.openDetail({ type: 'cat', id: parent.id }), iconName: 'arrowUp' })
          : null,
        h('button', { type: 'button', class: 'button-primary', onClick: () => ctx.act.searchForCategory(category.id) },
          icon('search', { size: 18 }), h('span', null, t('searchFor', name))))));
}

// ---------------------------------------------------------------- Store availability

export function availabilityView(ctx, item, data) {
  const venues = data?.venues || [];
  return h('article', { class: 'detail availability-view' },
    h('div', { class: 'detail-body' },
      h('h1', { class: 'title title-small' }, t('storeInfoFor', item.name)),
      h('p', { class: 'note' }, t('availabilityNote')),
      venues.length
        ? h('div', { class: 'stores' }, venues.map((venue) => h('section', { class: 'store' },
          h('h2', { class: 'headline' },
            linkButton(venueTitle(venue), { href: ctx.hrefFor({ type: 'venue', id: venue.id }), onClick: () => ctx.act.openDetail({ type: 'venue', id: venue.id }), trailingArrow: true, className: 'bold' })),
          (venue.locations || []).map((l) => locationDetails(l, { showName: !!venue.franchise_name || venue.locations.length > 1 })))))
        : h('p', { class: 'empty-note' }, t('noStoreInfo'))));
}

// ---------------------------------------------------------------- Static panels

export function notFoundView() {
  return h('article', { class: 'detail' }, h('div', { class: 'detail-body centered' },
    icon('search', { size: 40, className: 'faded-icon' }),
    h('p', { class: 'empty-note' }, t('notFound'))));
}

export function welcomeCard(ctx, { withNote = false, withLinks = false } = {}) {
  return h('section', { class: 'welcome' },
    h('img', { class: 'welcome-title', src: asset('img/title.png'), alt: 'Savory Scores', width: 240, height: 158 }),
    h('p', { class: 'welcome-pitch' }, t('pitch')),
    withNote ? h('p', { class: 'welcome-note' }, t('appNote')) : h('p', { class: 'welcome-note' }, t('welcomeHint')),
    appStoreBadge('welcome-badge'),
    withLinks ? languageSwitcher(ctx, 'on-blue') : null,
    withLinks
      ? h('p', { class: 'welcome-links' },
        h('a', { href: siteUrl() }, t('aboutSite')), ' · ',
        h('a', { href: siteUrl('#guides') }, t('guides')), ' · ',
        h('a', { href: asset('../privacy-policy.html') }, t('privacyPolicy')))
      : null,
    h('img', { class: 'welcome-mascot', src: asset('img/mascot.png'), alt: '', width: 320, height: 251 }));
}
