// Line icons drawn on a 24×24 grid, standing in for the app's SF Symbols.
import { h } from './dom.js';

const PATHS = {
  search: ['M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z', 'M15.5 15.5L21 21'],
  xmark: ['M6 6l12 12', 'M18 6L6 18'],
  chevronDown: ['M6 9l6 6 6-6'],
  chevronLeft: ['M15 5l-7 7 7 7'],
  chevronRight: ['M9 5l7 7-7 7'],
  trophy: ['M7 4h10v5a5 5 0 0 1-10 0V4z', 'M17 6h3v1.5A3.5 3.5 0 0 1 16.5 11', 'M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11', 'M12 14v4', 'M8 21h8', 'M9 18h6v3H9z'],
  globe: ['M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', 'M3 12h18', 'M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z'],
  location: ['M20.5 3.5L3.5 11l7.2 2.3L13 20.5z'],
  locationSlash: ['M20.5 3.5L3.5 11l7.2 2.3L13 20.5z', 'M3 3l18 18'],
  textSort: ['M4 7h10', 'M4 12h7', 'M4 17h4', 'M17 5v14', 'M14 16l3 3 3-3'],
  forkKnife: ['M6 3v7', 'M4 3v4.5a2 2 0 0 0 4 0V3', 'M6 10v11', 'M17 21V3c-2 1.2-3.5 4-3.5 8.5V13H17'],
  basket: ['M3 10h18', 'M5 10l1.6 9.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L19 10', 'M8 10l3-6', 'M16 10l-3-6', 'M9.5 13.5v3.5', 'M14.5 13.5v3.5'],
  phone: ['M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5z', 'M10.5 18.5h3'],
  guide: ['M6 3h8.5L19 7.5V21H6z', 'M14 3v5h5', 'M9 12.5h7', 'M9 16.5h7'],
  book: ['M3 5.5C5.5 4.5 8.5 4.5 12 6.5v13c-3.5-2-6.5-2-9-1z', 'M21 5.5c-2.5-1-5.5-1-9 1v13c3.5-2 6.5-2 9-1z'],
  photo: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M8.5 8.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z', 'M21 15l-5-5L5 19'],
  map: ['M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z', 'M12 7.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z'],
  external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
  bubble: ['M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.3A8 8 0 1 1 20.5 11.5z'],
  checkmark: ['M5 12.5l4.5 4.5L19 7.5'],
  storefront: ['M4 10v10h16V10', 'M3 4h18l-1.5 6h-15z', 'M9.5 20v-5h5v5'],
  arrowUp: ['M12 19V5', 'M6 11l6-6 6 6'],
  warning: ['M12 3.5l9.5 16.5h-19z', 'M12 10v4.5', 'M12 17.2v.3'],
};

export function icon(name, { size = 20, className, strokeWidth = 2, title } = {}) {
  const paths = PATHS[name] || [];
  return h('svg', {
    class: ['icon', className],
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': strokeWidth,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': title ? null : 'true',
    role: title ? 'img' : null,
    'aria-label': title || null,
  }, paths.map((d) => h('path', { d })));
}

/** A filled gray circle with an ×, like SF Symbols' xmark.circle.fill. */
export function clearIcon(size = 18) {
  return h('svg', { class: 'icon clear-icon', width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    h('circle', { cx: 12, cy: 12, r: 10, fill: 'currentColor' }),
    h('path', { d: 'M8.5 8.5l7 7M15.5 8.5l-7 7', stroke: 'var(--bg)', 'stroke-width': 2, 'stroke-linecap': 'round' }),
  );
}
