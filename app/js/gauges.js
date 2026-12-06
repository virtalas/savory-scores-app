// Score gauges, after the app's AnimatableGauge, FlagGauge and the rating views.
import { h } from './dom.js';
import { t } from './i18n.js';
import { clean, preciseClean, ratingLevel, sizeLevel } from './search.js';

const RING = 34; // ring diameter (the stroke is centered on it, like SwiftUI's stroke())
const STROKE = 5;
const FLAG = RING - STROKE + 1; // 30
const R = RING / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
const DURATION = 1000;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Animate a gauge the first time it scrolls into view, like the app's lazy list.
const pending = new WeakMap();
const observer = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const run = pending.get(entry.target);
      observer.unobserve(entry.target);
      pending.delete(entry.target);
      run?.();
    }
  })
  : null;

function onFirstAppearance(el, run, animate) {
  if (!animate || reducedMotion.matches || !observer) {
    run(false);
    return;
  }
  pending.set(el, () => requestAnimationFrame(() => requestAnimationFrame(() => run(true))));
  observer.observe(el);
}

const easeOut = (x) => 1 - Math.pow(1 - x, 3);

function tween(update, animated) {
  if (!animated) {
    update(1);
    return;
  }
  const start = performance.now();
  const frame = (now) => {
    const progress = Math.min(1, (now - start) / DURATION);
    update(easeOut(progress));
    if (progress < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Path of a pie sector from `fromAngle` to 360°, clockwise from 12 o'clock. */
function sectorPath(fromDegrees, radius) {
  const sweep = 360 - fromDegrees;
  if (sweep <= 0.01) return '';
  if (sweep >= 359.99) return `M ${radius} 0 A ${radius} ${radius} 0 1 1 ${radius - 0.01} 0 Z`;
  const point = (deg) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [radius + radius * Math.cos(rad), radius + radius * Math.sin(rad)];
  };
  const [x1, y1] = point(fromDegrees);
  const large = sweep > 180 ? 1 : 0;
  return `M ${radius} ${radius} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${radius} 0 Z`;
}

// ---------------------------------------------------------------- Flags

/** A round flag. Japan, Finland and Estonia are drawn; other countries use their emoji. */
export function flag(country, size = FLAG) {
  const id = country?.id;
  const style = { width: `${size}px`, height: `${size}px`, '--d': `${size}px` };
  if (id === 'JP') return h('span', { class: 'flag flag-jp', style }, h('span', { class: 'flag-jp-sun' }));
  if (id === 'FI') return h('span', { class: 'flag flag-fi', style });
  if (id === 'EE') return h('span', { class: 'flag flag-ee', style });
  return h('span', { class: 'flag flag-emoji', style }, country?.flag_emoji || '🏳️');
}

function flagGauge(country, value, size, animate) {
  const wrapper = h('span', { class: 'flag-gauge', style: { width: `${size}px`, height: `${size}px` } });
  const radius = size / 2;
  const cover = h('path', { class: 'flag-gauge-cover', d: sectorPath(0, radius) });
  wrapper.append(
    flag(country, size),
    h('svg', { class: 'flag-gauge-svg', width: size, height: size, viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' }, cover),
  );
  const target = Math.max(0, Math.min(1, value));
  onFirstAppearance(wrapper, (animated) => {
    tween((p) => cover.setAttribute('d', sectorPath(360 * target * p, radius)), animated);
  }, animate);
  return wrapper;
}

// ---------------------------------------------------------------- Ring

function ring({ value, level, country, text, animate }) {
  const known = value !== null && value !== undefined;
  const normalized = known ? Math.max(0, Math.min(1, value / 10)) : 0;
  const fg = h('circle', {
    class: 'ring-fg',
    cx: R,
    cy: R,
    r: R,
    'stroke-width': STROKE,
    'stroke-dasharray': CIRCUMFERENCE,
    'stroke-dashoffset': CIRCUMFERENCE,
    'stroke-linecap': country ? 'butt' : 'round',
    transform: `rotate(-90 ${R} ${R})`,
  });
  const svg = h('svg', { class: 'ring-svg', width: RING, height: RING, viewBox: `0 0 ${RING} ${RING}`, 'aria-hidden': 'true' },
    h('circle', { class: 'ring-bg', cx: R, cy: R, r: R, 'stroke-width': STROKE }),
    known ? fg : null,
  );
  const center = text
    ? h('span', { class: ['ring-text', text.length > 3 && 'ring-text-long'] }, text)
    : !known ? h('span', { class: 'ring-text ring-unknown' }, '?') : null;
  const el = h('span', { class: ['ring', `lvl-${known ? level : 'unknown'}`], style: { width: `${RING}px`, height: `${RING}px` } },
    svg,
    known && country ? flagGauge(country, normalized, FLAG, animate) : null,
    center,
  );
  if (known) {
    onFirstAppearance(el, (animated) => {
      if (animated) el.classList.add('ring-animating');
      fg.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - normalized));
      el.classList.add('ring-shown');
    }, animate);
  } else {
    el.classList.add('ring-shown');
  }
  return el;
}

// ---------------------------------------------------------------- Public views

/**
 * Score gauge. `layout` is 'vertical' (result rows: gauge over the label)
 * or 'horizontal' (item view and reviews: label to the right).
 */
export function mainRating(value, { label = t('average'), precise = true, layout = 'vertical', animate = true } = {}) {
  const level = ratingLevel(value);
  const text = precise ? preciseClean(value) : clean(value);
  const gauge = ring({ value, level, text, animate });
  if (layout === 'horizontal') {
    return h('span', { class: ['rating rating-h', `lvl-${level}`] }, gauge, h('span', { class: 'rating-label' }, label));
  }
  return h('span', { class: ['rating rating-v', `lvl-${level}`, label.length <= 3 && 'rating-centered'] },
    gauge, h('span', { class: 'rating-label' }, label));
}

/** Authenticity gauge: the origin country's flag inside the ring, the value beside or under it. */
export function authenticityRating(value, country, { label = t('average'), precise = true, layout = 'vertical', animate = true } = {}) {
  const level = ratingLevel(value);
  const text = precise ? preciseClean(value) : clean(value);
  const gauge = ring({ value, level, country, animate });
  const valueText = h('span', { class: 'rating-value' }, text);
  const labelText = label ? h('span', { class: 'rating-label' }, label) : null;
  if (layout === 'horizontal') {
    return h('span', { class: ['rating rating-h', `lvl-${level}`] }, gauge, h('span', { class: 'rating-texts' }, valueText, labelText));
  }
  return h('span', { class: ['rating rating-v rating-auth', `lvl-${level}`, label && label.length <= 3 && 'rating-centered'] },
    gauge, valueText, labelText);
}

export function unknownRating() {
  return h('span', { class: 'rating rating-v rating-centered' }, ring({ value: null }));
}

/** Shown when sorting by authenticity and the category comes from the app country itself. */
export function originCountryIndicator(country) {
  return h('span', { class: 'rating rating-v rating-origin' },
    h('span', { class: 'flag-gauge', style: { width: `${RING}px`, height: `${RING}px` } }, flag(country, RING)),
    h('span', { class: 'rating-label' }, t('originCountry')));
}

/** Portion size: one to three dots and the size name. */
export function sizeRating(value, name) {
  const level = sizeLevel(value);
  const dots = { small: 1, medium: 2, big: 3 }[level];
  const label = { small: t('sizeSmall'), medium: t('sizeMedium'), big: t('sizeBig') }[level];
  return h('span', { class: 'rating rating-h rating-size', title: name || null },
    h('span', { class: 'size-dots', 'aria-hidden': 'true' }, Array.from({ length: dots }, () => h('span', { class: 'size-dot' }))),
    h('span', { class: 'rating-texts' },
      h('span', { class: 'rating-value' }, label),
      name ? h('span', { class: 'rating-label' }, name) : null));
}
