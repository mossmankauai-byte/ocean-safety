// Which island an analytics event belongs to, as one HogQL expression for every /sales panel.
//
// The address alone is not enough: the app remembers the island a person picked, so a return visit
// to a Maui map runs on plain "/", and every beach opened there used to be counted as Kauaʻi.
// In order: the island the app says it is showing, the island of the place that was opened (this also
// puts older events right), the address, then Kauaʻi, which is where the app opens.
import DATA from './beaches.json' with { type: 'json' };

const SLUGS = ['kauai', 'oahu', 'maui', 'hawaii'];
const list = (a) => a.map((v) => `'${v}'`).join(', ');
const SAID = `coalesce(toString(properties.app_island), '')`;
const KIND = `coalesce(toString(properties.kind), '')`;
const PLACE = `concat(${KIND}, ':', coalesce(toString(properties.id), ''))`;
// The app's name for each kind of place, and the list of them in beaches.json.
const LISTS = { beach: 'beaches', channel: 'channels', hike: 'trails', market: 'markets', act: 'activities' };
const keys = (keep) => Object.entries(LISTS).flatMap(([kind, k]) => DATA[k]
  .filter((p) => /^[a-z0-9_-]+$/i.test(p.id) && keep(p)).map((p) => `${kind}:${p.id}`));
const placeIn = (isl) => `${PLACE} IN (${list(keys((p) => p.island === isl))})`;
const CU = `coalesce(properties.$current_url, '')`;
const PATH = `coalesce(properties.$pathname, '')`;

export const ISLAND = `multiIf(
  ${SAID} IN (${list(SLUGS)}), ${SAID},
  ${SLUGS.map((s) => `${placeIn(s)}, '${s}'`).join(',\n  ')},
  ${CU} ILIKE '%island=oahu%' OR ${PATH} ILIKE '/oahu%' OR ${PATH} ILIKE '/go/oahu%', 'oahu',
  ${CU} ILIKE '%island=maui%' OR ${PATH} ILIKE '/maui%' OR ${PATH} ILIKE '/go/maui%', 'maui',
  ${CU} ILIKE '%island=hawaii%' OR ${PATH} ILIKE '/hawaii%' OR ${PATH} ILIKE '/go/hawaii%'
    OR ${PATH} ILIKE '/big-island%', 'hawaii', 'kauai')`;

// What kind of thing was opened. A beach OceanSafe lists only as a hazard is its own kind, and so is
// Today's Outlook, which is a sheet and not a place.
export const TYPE = `multiIf(event = 'outlook_open', 'outlook',
  ${PLACE} IN (${list(keys((p) => p.hazard_only === true))}), 'hazard', ${KIND})`;
