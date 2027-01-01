// Machines that open our pages in a full browser, so PostHog takes them for people. Every counter behind /sales and
// the widget report leave them out with this one line. A phone is never left out here, nor a desktop whose city is known.
//
// Boardman, Oregon: Amazon's data centre, about one in seven "visitors" in the 90 days to 2026-12-01.
// Singapore: a network without a city, desktop Windows, a new visitor for every page, any hour of the night. 235 "people"
// in the 30 days to 2026-12-31, most of them on the last two: a third of everybody we counted on Dec 30.
//
// Every property stands in coalesce: without it an event with no place at all would drop out too.
export const NO_ROBOTS = `coalesce(properties.$geoip_city_name, '') != 'Boardman'
  AND NOT (coalesce(properties.$geoip_country_code, '') = 'SG' AND coalesce(properties.$geoip_city_name, '') = ''
    AND coalesce(properties.$device_type, '') = 'Desktop')`;
