// The landing day reminder, as a calendar file the phone's own calendar app opens.
//
// GET /api/landing?d=YYYY-MM-DD&i=kauai|oahu|maui|hawaii[&l=en|ja|hi]
//
// A real URL instead of a file made in the page, because iPhone Safari opens a
// text/calendar response straight in Calendar and often refuses a blob. Stateless:
// the date and island only shape the reply. Nothing is stored or logged here.

const ISLANDS = { kauai: 'Kauaʻi', oahu: 'Oʻahu', maui: 'Maui', hawaii: 'Hawaiʻi Island' };
const TEXT = {
  en: ['Check the ocean before you go in', 'Today\'s surf, wind and hazards, beach by beach:'],
  ja: ['海に入る前に今日の海況をチェック', '今日の波、風、危険情報をビーチごとに確認：'],
  hi: ['पानी में जाने से पहले समुद्र की स्थिति देखें', 'हर बीच की आज की लहरें, हवा और खतरे:'],
};
const DAY = 86400000;

const esc = (s) => String(s).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
// RFC 5545 lines are at most 75 bytes; a longer one continues on a line that starts with a space.
function fold(line) {
  const out = [];
  let cur = '', size = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (size + b > 74) { out.push(cur); cur = ' '; size = 1; }
    cur += ch; size += b;
  }
  return out.concat(cur).join('\r\n');
}
const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');

export function calendar(d, i, l, now = Date.now()) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? Date.parse(d + 'T00:00:00Z') : NaN;
  if (!Object.hasOwn(ISLANDS, i || '') || Number.isNaN(day) || new Date(day).toISOString().slice(0, 10) !== d) return null;
  if (day < now - 2 * DAY || day > now + 400 * DAY) return null;
  const [title, intro] = TEXT[Object.hasOwn(TEXT, l || '') ? l : 'en'];
  const lang = l === 'ja' || l === 'hi' ? '&lang=' + l : '';
  const link = `https://oceansafety.app/?island=${i}${lang}&from=landing&ld=${d}`;
  const start = day + 26 * 3600000;   // 4 PM in Hawaii, which is UTC minus 10 all year
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OceanSafe//Landing reminder//EN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:landing-${d}-${i}@oceansafety.app`, `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + 900000)}`, `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(intro + '\n' + link)}`, `LOCATION:${esc(ISLANDS[i])}`, `URL:${link}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

export default async (req) => {
  const q = new URL(req.url).searchParams;
  const body = calendar(q.get('d'), q.get('i'), q.get('l'));
  if (!body) return new Response('That date or island is not valid.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return new Response(body, { headers: {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="oceansafe-landing.ics"',
    'Cache-Control': 'private, no-store',
  } });
};
