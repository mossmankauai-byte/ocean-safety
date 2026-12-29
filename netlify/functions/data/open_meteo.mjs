// The two Open-Meteo feeds, forecast and marine. With a key in OPEN_METEO_KEY (this site's Netlify settings) their
// paid hosts answer, whose terms allow business use. Without one the free hosts answer, as before.
// The key is added here and nowhere else: never in a page, a script a browser runs, an answer or a log line.
const PATH = { forecast: 'api.open-meteo.com/v1/forecast', marine: 'marine-api.open-meteo.com/v1/marine' };
const envKey = () => (process.env.OPEN_METEO_KEY || '').trim();
export const meteo = (feed, query, key = envKey()) =>
  `https://${key ? 'customer-' : ''}${PATH[feed]}?${query}${key ? `&apikey=${encodeURIComponent(key)}` : ''}`;
// 'paid' or 'free', sent as a header so anyone can check from outside which feed the site is on.
export const meteoPlan = () => (envKey() ? 'paid' : 'free');
