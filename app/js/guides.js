// Links from the app to the website around it: the home pages and the guides in ../guides, ../fi/guides, ../ja/guides.
import { lang, LANGUAGES } from './i18n.js';

const SITE = new URL('../../', import.meta.url); // the site root, one level above app/

// Guide names as the site shows them. Keep in step with the guide pages and i18n/<lang>/strings.py.
const GUIDE_NAMES = {
  'best-ramen-helsinki': ['Best ramen in Helsinki', 'Paras ramen Helsingissä', 'ヘルシンキのラーメン'],
  'best-sushi-helsinki': ['Best sushi in Helsinki', 'Paras sushi Helsingissä', 'ヘルシンキの寿司'],
  'donburi-helsinki': ['Katsudon, gyudon & donburi in Helsinki', 'Katsudon, gyudon ja donburi Helsingissä', 'ヘルシンキのカツ丼・牛丼・丼もの'],
  'izakaya-helsinki': ['Izakaya in Helsinki', 'Izakaya Helsingissä', 'ヘルシンキの居酒屋'],
  'japanese-restaurants-helsinki': ['Japanese restaurants in Helsinki', 'Japanilaiset ravintolat Helsingissä', 'ヘルシンキの日本食レストラン'],
  'japanese-grocery-helsinki': ['Japanese grocery stores in Helsinki', 'Japanilaiset ruokakaupat Helsingissä', 'ヘルシンキの日本食材店'],
};

// Category id → guide. A subcategory uses its nearest listed ancestor, so katsudon gets the donburi guide.
const CATEGORY_GUIDES = {
  '00c874e3-d3d5-4511-9169-42a89bc0fc77': 'best-ramen-helsinki', // Ramen
  '26095fbd-4fc4-4fd6-8909-8b81bc7be5bc': 'best-sushi-helsinki', // Sushi
  'dd69ce11-a971-4505-b59e-c44efa4c2ad3': 'donburi-helsinki', // Donburi
  '5102e9bb-ee20-4ff0-beca-d29761fbeaf2': 'izakaya-helsinki', // Karaage
  '8f493b09-7a12-4de0-bde3-17a22f9f74c8': 'izakaya-helsinki', // Yakitori
  '48cf9c23-df7d-4b95-af46-a705f2849437': 'izakaya-helsinki', // Takoyaki
  '14719b1c-fe3a-4980-b432-5c57d321be7d': 'izakaya-helsinki', // Okonomiyaki
};

/** A page of the website in the current language; '' is the home page. */
export function siteUrl(path = '') {
  return new URL((lang() === 'en' ? '' : `${lang()}/`) + path, SITE).href;
}

function guide(slug) {
  const names = GUIDE_NAMES[slug];
  return { name: names[LANGUAGES.indexOf(lang())] ?? names[0], href: siteUrl(`guides/${slug}.html`) };
}

/** The guide about a category or its nearest parent that has one, or null. */
export function guideForCategory(index, categoryId) {
  for (let c = index?.byId.get(categoryId); c; c = c.parent_id ? index.byId.get(c.parent_id) : null) {
    if (CATEGORY_GUIDES[c.id]) return guide(CATEGORY_GUIDES[c.id]);
  }
  return null;
}

/** The guide that fits a search: its category's guide, or for Japanese food in general the restaurant or grocery guide. */
export function guideForSearch(index, { tab, category, country }) {
  if (category) return guideForCategory(index, category);
  if (country === 'JP') return guide(tab === 'retail' ? 'japanese-grocery-helsinki' : 'japanese-restaurants-helsinki');
  return null;
}
