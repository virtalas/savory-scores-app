// UI strings in en, fi and ja. Most come from the iOS app's Localizable.xcstrings.

export const LANGUAGES = ['en', 'fi', 'ja'];
export const LANGUAGE_NAMES = { en: 'English', fi: 'Suomi', ja: '日本語' };

const STRINGS = {
  placeholderRestaurant: ['Search food, drinks, and restaurants', 'Etsi ruokia, juomia ja ravintoloita', '食べ物・飲み物・お店を検索'],
  placeholderRetail: ['Search items and stores', 'Etsi tuotteita ja kauppoja', '商品・お店を検索'],
  search: ['Search', 'Etsi', '検索'],
  clear: ['Clear', 'Tyhjennä', 'クリア'],
  categories: ['Categories', 'Kategoriat', 'カテゴリー'],
  subcategories: ['Subcategories', 'Alakategoriat', 'サブカテゴリー'],
  countryOfOrigin: ['Country of origin', 'Alkuperämaa', '発祥国'],
  sortBy: ['Sort by', 'Järjestys', '並べ替え'],
  sort_main_rating: ['Score', 'Pisteet', 'スコア'],
  sort_authenticity: ['Authenticity', 'Autenttisuus', '本格的さ'],
  sort_distance: ['Distance', 'Etäisyys', '距離'],
  sort_alphabetical: ['Name', 'Nimi', '名前'],
  average: ['Average', 'Keskiarvo', '平均'],
  readAbout: ['Read about %@', 'Lue kategoriasta %@', '%@について読む'],
  loadMore: ['Load more', 'Lataa lisää', 'さらに読み込む'],
  noLocation: ['No location', 'Ei sijaintia', '位置情報がありません'],
  foodAndDrink: ['Food and drink', 'Ruoka ja juoma', '食べ物・飲み物'],
  items: ['Items', 'Tuotteet', '商品'],
  restaurants: ['Restaurants', 'Ravintolat', 'レストラン'],
  stores: ['Stores', 'Kaupat', 'お買い物'],
  averageAuthenticity: ['Average authenticity', 'Keskiarvoautenttisuus', '平均本格的スコア'],
  averageScore: ['Average score', 'Keskiarvopisteet', '平均スコア'],
  averageScores: ['Average scores', 'Keskiarvopisteet', '平均スコア'],
  photoPermission: ["Photos are used with the reviewers' permission.", 'Kuvat julkaistaan arvioijien luvalla.', '写真は投稿者の許可を得て掲載しています。'],
  showAllReviews: ['Show all scores & reviews', 'Näytä kaikki pisteet ja arvostelut', '全てのスコアと評価を見る'],
  allReviews: ['All reviews', 'Kaikki arvostelut', '全ての評価'],
  noReviews: ['No reviews', 'Ei arvosteluja', '評価がありません'],
  reviewOn: ['A review on %@', 'Arvostelu %@', '評価（%@）'],
  score: ['Score', 'Pisteet', 'スコア'],
  sizeSmall: ['Small', 'Pieni', '小盛り'],
  sizeMedium: ['Medium', 'Keskikokoinen', '並盛り'],
  sizeBig: ['Big', 'Iso', '大盛り'],
  originCountry: ['Origin country', 'Alkuperämaa', '発祥国'],
  close: ['Close', 'Sulje', '閉じる'],
  back: ['Back', 'Takaisin', '戻る'],
  searchFailed: ['Search failed.\n\nReason:\n%@', 'Haku epäonnistui.\n\nSyy:\n%@', '検索に失敗しました。\n\n原因：\n%@'],
  noResultsText: ["No results for '%@' in Finland", 'Ei tuloksia haulle "%@" Suomessa', 'フィンランドでは「%@」の検索結果がありません'],
  noResultsCategory: ['No results in category %@ in Finland', 'Ei tuloksia kategoriassa %@ Suomessa', 'フィンランドの「%@」カテゴリーでは検索結果がありません'],
  noResultsBoth: ["No results for '%1$@' in category %2$@ in Finland", 'Ei tuloksia haulle "%1$@" kategoriassa %2$@ Suomessa', 'フィンランドの「%2$@」カテゴリーでは「%1$@」の検索結果がありません'],
  tooMany: ['There were too many results, so only some are shown.', 'Hakutuloksia oli liikaa, eikä kaikkia voida näyttää.', '該当する品目が多すぎたため、全てを表示することができません。'],
  checkStoreInfo: ['Check store information', 'Tarkista myymälätiedot', '店舗情報を確認する'],
  storeInfoFor: ['Store information for %@', 'Myymälätiedot tuotteelle %@', '%@の店舗情報'],
  availabilityNote: [
    'This item has been purchased from the stores listed below in the past. Please check the current availability with the retailer.',
    'Tätä tuotetta on aiemmin ostettu alla luetelluista kaupoista. Tarkista tämänhetkinen saatavuus jälleenmyyjältä.',
    'この商品は過去に以下の店舗で購入されています。現在の在庫状況については店舗に確認してください。',
  ],
  noStoreInfo: ['No store information', 'Myymälätietoja ei ole saatavilla', '店舗情報がありません'],
  venueRestaurantSingular: ["This restaurant's menu includes food from %@.", 'Tämän ravintolan menuun sisältyy ruokia maasta %@.', '%@などの料理のお店です。'],
  venueRestaurantPlural: ["This restaurant's menu includes food from %@.", 'Tämän ravintolan menuun sisältyy ruokia maista %@.', '%@などの料理のお店です。'],
  venueRetailSingular: ["This place's selection includes food items from %@.", 'Tämän paikan valikoimaan sisältyy ruokia maasta %@.', '%@などの料理を扱っているお店です。'],
  venueRetailPlural: ["This place's selection includes food items from %@.", 'Tämän paikan valikoimaan sisältyy ruokia maista %@.', '%@などの料理を扱っているお店です。'],
  address: ['Address', 'Osoite', '住所'],
  website: ['Website', 'Verkkosivu', 'ウェブサイト'],
  openInMaps: ['Open in Maps', 'Avaa kartalla', 'マップで見る'],
  countryOfOriginColon: ['Country of origin:', 'Alkuperämaa:', '発祥国：'],
  wikipedia: ['Wikipedia', 'Wikipedia', 'ウィキペディア'],
  goToParent: ['Go to parent category', 'Siirry yläkategoriaan', '上のカテゴリーを見る'],
  searchFor: ['Search for %@', 'Etsi %@', '%@を検索する'],
  somethingWrong: ['Something went wrong', 'Jotain meni pieleen', '問題が発生しました'],
  retry: ['Retry', 'Kokeile uudelleen', 'リトライ'],
  // Web-only strings (no counterpart in the app).
  appTab: ['App', 'Sovellus', 'アプリ'],
  getTheApp: ['Get the app', 'Lataa sovellus', 'アプリを入手'],
  appStoreBadgeAlt: ['Download on the App Store', 'Lataa App Storesta', 'App Storeでダウンロード'],
  pitch: [
    "Let's create a catalog for authentic Japanese food in Helsinki!",
    'Kootaan yhdessä katalogi Helsingin aidosta japanilaisesta ruoasta!',
    'ヘルシンキの本格的な日本食のカタログを、みんなで作りましょう！',
  ],
  appNote: [
    'Scores and reviews are given in the Savory Scores app for iPhone. Here you can search them and read them.',
    'Pisteet ja arvostelut annetaan Savory Scores -sovelluksessa iPhonella. Täällä voit hakea ja lukea niitä.',
    'スコアと評価の投稿は iPhone の Savory Scores アプリで行います。ここでは検索と閲覧ができます。',
  ],
  welcomeHint: [
    'Pick a category or search for a dish to see its scores.',
    'Valitse kategoria tai hae ruokaa nähdäksesi sen pisteet.',
    'カテゴリーを選ぶか料理を検索して、スコアを見てみましょう。',
  ],
  notFound: ['Not found', 'Ei löytynyt', '見つかりませんでした'],
  language: ['Language', 'Kieli', '言語'],
  aboutSite: ['About Savory Scores', 'Tietoa Savory Scoresista', 'Savory Scoresについて'],
  privacyPolicy: ['Privacy Policy', 'Tietosuojaseloste', 'プライバシーポリシー'],
  locations: ['Locations', 'Toimipisteet', '店舗'],
  guides: ['Guides', 'Oppaat', 'ガイド'],
  guideLink: ['Guide: %@', 'Opas: %@', 'ガイド：%@'],
};

let currentLanguage = 'en';

export function detectLanguage() {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (LANGUAGES.includes(fromUrl)) return fromUrl;
  try {
    const stored = localStorage.getItem('ss.lang');
    if (LANGUAGES.includes(stored)) return stored;
  } catch { /* storage unavailable */ }
  for (const candidate of navigator.languages || [navigator.language || 'en']) {
    const code = candidate.toLowerCase().split('-')[0];
    if (LANGUAGES.includes(code)) return code;
  }
  return 'en';
}

export function setLanguage(lang) {
  currentLanguage = LANGUAGES.includes(lang) ? lang : 'en';
  document.documentElement.lang = currentLanguage;
}

export function lang() {
  return currentLanguage;
}

/** Looks up a string and fills %@, %1$@, %2$@ … placeholders. */
export function t(key, ...args) {
  const entry = STRINGS[key];
  let text = entry ? entry[LANGUAGES.indexOf(currentLanguage)] ?? entry[0] : key;
  let next = 0;
  text = text.replace(/%(?:(\d)\$)?@/g, (_, position) => {
    const index = position ? Number(position) - 1 : next++;
    return args[index] ?? '';
  });
  return text;
}

export function formatList(names) {
  try {
    return new Intl.ListFormat(currentLanguage, { style: 'long', type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

export function formatDate(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(currentLanguage, { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

export const APP_STORE_URL = 'https://apps.apple.com/app/savory-scores/id6499091159';
